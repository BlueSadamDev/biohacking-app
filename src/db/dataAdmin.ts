// Sauvegarde (export CSV) et effacement des données, déclenchés par l'utilisateur.
// L'export écrit des fichiers dans un dossier choisi par l'utilisateur
// (sélecteur de dossier d'Android) : aucune donnée ne part sur Internet.

import { Directory } from 'expo-file-system';

import { RESTORE_FLOOR_KEY } from '@/domain/syncPlan';
import { toCsv, type Row } from '@/domain/csv';
import { dayKey } from '@/domain/dates';
import { plainText } from '@/domain/texts/markup';

import { BACKUP_KEY_PREFIX, saveBackupState } from './backupState';
import { getDb, writeTransaction } from './database';
import { invalidateNights } from './healthData';

/** Tables exportées, avec le nom du fichier CSV. */
export const EXPORT_TABLES: { table: string; file: string }[] = [
  { table: 'hc_sleep', file: 'sommeil' },
  { table: 'hc_hrv', file: 'hrv' },
  { table: 'hc_resting_hr', file: 'fc-repos' },
  { table: 'hc_heart_rate', file: 'fc-continue' },
  { table: 'hc_steps', file: 'pas' },
  { table: 'weight', file: 'poids' },
  { table: 'morning_entry', file: 'ressenti' },
  // Lot 11 : gênes notées au journal.
  { table: 'pain_entry', file: 'genes' },
  { table: 'behavior', file: 'comportements' },
  { table: 'behavior_entry', file: 'journal-comportements' },
  { table: 'period', file: 'periodes' },
  { table: 'hc_exercise', file: 'seances' },
  { table: 'hc_nutrition', file: 'repas' },
  { table: 'strength_set', file: 'musculation' },
  // Lot 5b : bilans avec leur type (semaine, à la demande) ; l'ancienne table reste exportée à part.
  { table: 'coach_review', file: 'bilans-coach' },
  { table: 'coach_weekly', file: 'bilans-coach-avant-lot-5b' },
  { table: 'coach_message', file: 'conversation-coach' },
  { table: 'alert', file: 'alertes' },
  // Lot 5b : analyses calculées en silence et historique des découvertes.
  { table: 'analysis_run', file: 'analyses' },
  { table: 'discovery', file: 'decouvertes' },
  // Lot 5d : note d'effort de chaque séance.
  { table: 'session_effort', file: 'effort-seances' },
  { table: 'screen_evening', file: 'ecran-soir' },
  // Lot 9 : zone travaillée des séances.
  { table: 'session_zone', file: 'zones-travaillees' },
  // Lot 5c : ajustements des seuils d'alerte (date, ancien et nouveau seuil).
  { table: 'alert_tuning', file: 'alertes-ajustees' },
  // Lot 5e : expériences (tirage, statut, résultat) et consigne de chaque jour.
  { table: 'experiment', file: 'experiences' },
  { table: 'experiment_day', file: 'experiences-jours' },
  // Lot 6b : propositions d'expérience écartées.
  { table: 'experiment_skip', file: 'experiences-ecartees' },
  // Heures de lever choisies.
  { table: 'wake_time', file: 'levers' },
  // Lot 7 : type corrigé des activités.
  { table: 'activity_correction', file: 'activites-corrigees' },
  { table: 'activity_rule', file: 'activites-regles' },
  { table: 'watch_session', file: 'seances-suunto' },
  { table: 'program', file: 'programmes' },
  { table: 'program_link', file: 'programme-rattachements' },
  { table: 'program_move', file: 'programme-deplacements' },
  { table: 'program_replacement', file: 'programme-remplacements' },
  // Lot 12 : séances ajoutées à la semaine.
  { table: 'program_extra', file: 'programme-ajouts' },
  { table: 'program_swap_answer', file: 'programme-propositions' },
  { table: 'program_adjustment', file: 'programme-ajustements' },
  // Lot 8 : bilans sportifs et actions suivies.
  { table: 'sport_review', file: 'bilans-sport' },
  { table: 'sport_action', file: 'bilans-sport-actions' },
  // Lot 6 : masse grasse et tour de taille saisis à la main.
  { table: 'body_measure', file: 'mesures-corps' },
  { table: 'app_setting', file: 'reglages' },
];

/** Tables effacées : toutes les données, sauf les réglages. */
export const ERASE_TABLES = [
  'hc_sleep',
  'hc_hrv',
  'hc_resting_hr',
  'hc_heart_rate',
  'hc_steps',
  'weight',
  'morning_entry',
  'pain_entry',
  // Lot 5a : la liste des comportements est recréée (liste par défaut) au prochain usage.
  'behavior',
  'behavior_entry',
  'period',
  'hc_exercise',
  'hc_nutrition',
  'strength_set',
  'coach_weekly',
  'coach_review',
  'coach_message',
  'alert',
  'sync_state',
  // Lot 5b : mesure des synchros (comptages et durées, pas dans l'export).
  'sync_run',
  'hr_backfill_attempt',
  // Décembre 2026 : essais du coach (comparaison des modèles, pas dans l'export).
  'coach_run',
  'analysis_run',
  'discovery',
  'session_effort',
  'screen_evening',
  'session_zone',
  // Lot 5c : les seuils d'alerte reviennent à leur valeur d'origine.
  'alert_tuning',
  // Lot 5e : expériences.
  'experiment',
  'experiment_day',
  'experiment_skip',
  'wake_time',
  'activity_correction',
  'activity_rule',
  'watch_session',
  'program',
  'program_link',
  'program_move',
  'program_replacement',
  'program_extra',
  'program_swap_answer',
  'program_adjustment',
  'sport_review',
  'sport_action',
  // Lot 6 : masse grasse et tour de taille.
  'body_measure',
];

/** Texte nu (sans astérisques de relief) pour chaque colonne de texte d'une ligne. */
function withoutEmphasis(row: Row): Row {
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === 'string' ? plainText(v) : v])) as Row;
}

async function tableColumns(table: string): Promise<string[]> {
  const db = await getDb();
  const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
  return cols.map((c) => c.name);
}

/**
 * Demande un dossier à l'utilisateur et y écrit un fichier CSV par table.
 * Renvoie le nombre de fichiers écrits, ou null si l'utilisateur a annulé.
 */
export async function exportAllToCsv(now: Date = new Date()): Promise<number | null> {
  let dir: Directory;
  try {
    dir = await Directory.pickDirectoryAsync();
  } catch {
    return null; // sélection annulée
  }
  const count = await writeCsvFiles(dir, now);
  await saveBackupState({ manualDay: dayKey(now) });
  return count;
}

/** Un fichier CSV par table dans `dir` (export manuel et sauvegarde automatique). Renvoie leur nombre. */
export async function writeCsvFiles(dir: Directory, now: Date): Promise<number> {
  const db = await getDb();
  const stamp = dayKey(now);
  for (const { table, file } of EXPORT_TABLES) {
    const raw = await db.getAllAsync<Row>(`SELECT * FROM ${table}`);
    // Lot 5a.1 : le texte des alertes porte le balisage du relief (*…*) ; le fichier exporté n'en a pas.
    let rows = table === 'alert' ? raw.map(withoutEmphasis) : raw;
    // Lot 10 : l'état de la sauvegarde (dossier choisi, dates) reste propre à ce téléphone.
    if (table === 'app_setting') rows = raw.filter((r) => !String(r.key).startsWith(BACKUP_KEY_PREFIX));
    const csv = toCsv(rows, await tableColumns(table));
    const out = dir.createFile(`aube-${stamp}-${file}.csv`, 'text/csv');
    // BOM UTF-8 : Excel affiche alors correctement les accents.
    await out.write('﻿' + csv);
  }
  return EXPORT_TABLES.length;
}

/** Efface toutes les données (pas les réglages). Health Connect sera relu à la prochaine synchro. */
export async function eraseAllData(): Promise<void> {
  await writeTransaction(async (tx) => {
    for (const table of ERASE_TABLES) await tx.execAsync(`DELETE FROM ${table}`);
    // Les réglages sont gardés, sauf la date de restauration : il n'y a plus de données à protéger.
    await tx.runAsync('DELETE FROM app_setting WHERE key = ?', RESTORE_FLOOR_KEY);
    // Lot 10 : sinon les sauvegardes des données effacées remplaceraient peu à peu les complètes.
    await tx.runAsync("UPDATE app_setting SET value = '0' WHERE key = 'backup_enabled'");
  });
  invalidateNights();
}
