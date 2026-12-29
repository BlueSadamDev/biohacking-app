// Restauration d'une sauvegarde (décembre 2026), déclenchée par l'utilisateur : relit les fichiers CSV
// d'un export, choisis dans le sélecteur de fichiers d'Android (aucun accès réseau).
// Choix des fichiers et non du dossier : pour un dossier (pCloud, par exemple), Android ne donne que
// l'adresse interne de chaque fichier, sans son nom ; le sélecteur de fichiers, lui, donne le vrai nom.
//
// Deux temps : `prepareRestore` lit et contrôle tous les fichiers sans rien écrire ; après la
// confirmation de l'utilisateur, `applyRestore` remplace les données en une seule transaction
// (tout ou rien : en cas d'échec, la base reste exactement comme avant).

import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';

import { latestBackup, readTableCsv, type ColumnInfo, type RestoreProblem, type TableData } from '@/domain/backupRestore';
import { RESTORE_FLOOR_KEY } from '@/domain/syncPlan';

import { EXPORT_TABLES } from './dataAdmin';
import { getDb, writeTransaction } from './database';
import { invalidateNights } from './healthData';

/**
 * Tables techniques remises à zéro avec la restauration (absentes de l'export) : la synchro suivante
 * relit alors Health Connect comme après une installation, sans trou entre la sauvegarde et aujourd'hui.
 */
export const RESET_WITH_RESTORE = ['sync_state', 'sync_run', 'hr_backfill_attempt'] as const;

export type PreparedRestore = {
  /** Jour de l'export (« AAAA-MM-JJ »). */
  day: string;
  tables: { table: string; file: string; data: TableData }[];
  /** Catégories absentes de la sauvegarde (sauvegarde plus ancienne) : non touchées. */
  missing: string[];
};

export type PrepareResult =
  | { kind: 'cancelled' }
  | { kind: 'none' }
  | { kind: 'unreadable'; file: string }
  | { kind: 'invalid'; file: string; problem: RestoreProblem }
  | { kind: 'ready'; restore: PreparedRestore };

type PragmaColumn = { name: string; type: string; notnull: number; dflt_value: string | null };

/** Colonne de la base telle que la relecture l'attend. */
export function columnInfo(c: PragmaColumn): ColumnInfo {
  return { name: c.name, type: c.type, notNull: c.notnull === 1, defaultValue: c.dflt_value };
}

async function tableInfo(table: string): Promise<ColumnInfo[]> {
  const db = await getDb();
  const cols = await db.getAllAsync<PragmaColumn>(`PRAGMA table_info(${table})`);
  return cols.map(columnInfo);
}

/** Demande les fichiers, garde la sauvegarde la plus récente et contrôle tous ses fichiers. */
export async function prepareRestore(): Promise<PrepareResult> {
  let picked: DocumentPicker.DocumentPickerResult;
  try {
    picked = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: true, copyToCacheDirectory: true });
  } catch {
    return { kind: 'cancelled' };
  }
  if (picked.canceled || picked.assets.length === 0) return { kind: 'cancelled' };
  const entries = picked.assets.map((a) => ({ name: a.name, file: new File(a.uri), modifiedMs: a.lastModified ?? null }));
  const backup = latestBackup(
    entries.map((e) => ({ name: e.name, modifiedMs: e.modifiedMs })),
    EXPORT_TABLES.map((t) => t.file),
  );
  if (backup === null) return { kind: 'none' };

  const tables: PreparedRestore['tables'] = [];
  const missing: string[] = [];
  for (const { table, file } of EXPORT_TABLES) {
    const name = backup.files.get(file);
    const entry = name === undefined ? undefined : entries.find((f) => f.name === name);
    if (entry === undefined) {
      missing.push(file);
      continue;
    }
    let text: string;
    try {
      text = await entry.file.text();
    } catch {
      return { kind: 'unreadable', file: entry.name };
    }
    const read = readTableCsv(text, await tableInfo(table));
    if (!read.ok) return { kind: 'invalid', file: entry.name, problem: read.problem };
    tables.push({ table, file, data: read.data });
  }
  return { kind: 'ready', restore: { day: backup.day, tables, missing } };
}

/** Nombre total de lignes à restaurer. */
export function restoreRowCount(restore: PreparedRestore): number {
  return restore.tables.reduce((n, t) => n + t.data.rows.length, 0);
}

/**
 * Remplace les données par celles de la sauvegarde, en une seule transaction. La date de la restauration
 * est gardée : la synchro ne supprime pas les données plus anciennes que Health Connect n'a pas.
 */
export async function applyRestore(restore: PreparedRestore, now: number = Date.now()): Promise<void> {
  await writeTransaction(async (tx) => {
    // Lot 10 : l'état de la sauvegarde de ce téléphone survit à la restauration des réglages.
    const backupRows = await tx.getAllAsync<{ key: string; value: string }>(
      "SELECT key, value FROM app_setting WHERE key LIKE 'backup_%'",
    );
    for (const table of RESET_WITH_RESTORE) await tx.execAsync(`DELETE FROM ${table}`);
    for (const { table, data } of restore.tables) {
      await tx.execAsync(`DELETE FROM ${table}`);
      if (data.rows.length === 0 || data.columns.length === 0) continue;
      const statement = await tx.prepareAsync(
        `INSERT INTO ${table} (${data.columns.join(', ')}) VALUES (${data.columns.map(() => '?').join(', ')})`,
      );
      try {
        for (const row of data.rows) await statement.executeAsync(row);
      } finally {
        await statement.finalizeAsync();
      }
    }
    for (const { key, value } of backupRows) {
      await tx.runAsync('INSERT OR REPLACE INTO app_setting (key, value) VALUES (?, ?)', key, value);
    }
    await tx.runAsync('INSERT OR REPLACE INTO app_setting (key, value) VALUES (?, ?)', RESTORE_FLOOR_KEY, String(now));
  });
  invalidateNights();
}
