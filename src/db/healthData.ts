// Lecture et écriture des données de santé dans la base locale.
// Convertit les lignes de la base vers les types de `src/domain/`.

import { correctSessions, type CorrectedSession } from '@/domain/activityCorrection';
import { markDaily } from '@/domain/dailyWalk';
import { effectiveHrMax } from '@/domain/profile';
import { joinWatchSessions } from '@/domain/watchSessions';
import { RESTORE_FLOOR_KEY, type LocalRow } from '@/domain/syncPlan';
import type { StepsRecord, WeightEntry } from '@/domain/daily';
import { dayKey } from '@/domain/dates';
import { SETTINGS } from '@/domain/settings';
import { computeNights, type NightValue, type Sample, type SleepSession } from '@/domain/nightly';
import { mergeOverlappingSessions, sessionsOnly, type ExerciseSession, type SessionMerge } from '@/domain/load';
import type { Meal } from '@/domain/nutrition';

import { loadActivityRules, loadCorrections } from './activityCorrection';
import { getUserSettings } from './appSettings';
import { loadWatchSessions } from './watchSessions';
import { getDb, writeTransaction, type WritePriority } from './database';
import { currentRecorder } from './syncRuns';

type Value = string | number | null;

/**
 * Insère (ou remplace, à identifiant égal) des lignes en une seule transaction.
 * Pendant une synchro, les lignes écrites sont comptées dans son relevé (lot 5b).
 */
export async function upsertRows(
  table: string,
  columns: string[],
  rows: Value[][],
  /** `background` : synchro, écrite en petits paquets pour laisser passer tes saisies entre deux. */
  priority: WritePriority = 'user',
): Promise<void> {
  if (rows.length === 0) return;
  currentRecorder()?.addWritten(rows.length);
  const sql = `INSERT OR REPLACE INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`;
  // Un paquet interrompu n'abîme rien : les lignes sont réécrites telles quelles à la synchro suivante.
  const size = priority === 'background' ? Math.max(1, SETTINGS.database.syncChunkRows) : rows.length;
  for (let i = 0; i < rows.length; i += size) {
    const chunk = rows.slice(i, i + size);
    await writeTransaction(async (tx) => {
      const statement = await tx.prepareAsync(sql);
      try {
        for (const row of chunk) await statement.executeAsync(row);
      } finally {
        await statement.finalizeAsync();
      }
    }, priority);
  }
  if (NIGHT_TABLES.has(table)) invalidateNights();
}

export async function getLastSync(recordType: string): Promise<number | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ last_sync_ms: number }>(
    'SELECT last_sync_ms FROM sync_state WHERE record_type = ?',
    recordType,
  );
  return row?.last_sync_ms ?? null;
}

export async function setLastSync(recordType: string, ms: number): Promise<void> {
  // Mise à jour de la seule date : le jeton de suivi des modifications (lot 5b) est gardé.
  await writeTransaction(async (tx) => {
    await tx.runAsync(
      `INSERT INTO sync_state (record_type, last_sync_ms) VALUES (?, ?)
       ON CONFLICT(record_type) DO UPDATE SET last_sync_ms = excluded.last_sync_ms`,
      recordType,
      ms,
    );
  });
}

/** Poids venus de Health Connect (jamais les saisies manuelles) : condition SQL pour la réconciliation. */
export const WEIGHT_FROM_HEALTH_CONNECT = "source = 'health_connect'";

/** Jeton de suivi des modifications Health Connect d'un type (lot 5b), ou null. */
export async function getChangesToken(recordType: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ changes_token: string | null }>(
    'SELECT changes_token FROM sync_state WHERE record_type = ?',
    recordType,
  );
  return row?.changes_token ?? null;
}

/** Fin réussie de la synchro d'un type : date et jeton enregistrés ensemble. */
export async function saveSyncState(recordType: string, ms: number, changesToken: string | null): Promise<void> {
  await writeTransaction(async (tx) => {
    await tx.runAsync(
      `INSERT INTO sync_state (record_type, last_sync_ms, changes_token) VALUES (?, ?, ?)
       ON CONFLICT(record_type) DO UPDATE SET last_sync_ms = excluded.last_sync_ms, changes_token = excluded.changes_token`,
      recordType,
      ms,
      changesToken,
    );
  });
}

/**
 * Lignes locales venues de Health Connect qui touchent la période [since, until] (réconciliation, lot 5b).
 * `where` : condition en plus (par exemple, le poids venu de Health Connect seulement, jamais la saisie).
 */
export async function loadLocalRows(
  table: string,
  idColumn: string,
  startColumn: string,
  endColumn: string,
  since: number,
  until: number,
  where = '1 = 1',
): Promise<LocalRow[]> {
  const db = await getDb();
  return db.getAllAsync(
    `SELECT ${idColumn} AS id, ${startColumn} AS start, ${endColumn} AS "end", origin FROM ${table}
     WHERE ${endColumn} >= ? AND ${startColumn} <= ? AND (${where})`,
    since,
    until,
  );
}

/** Supprime des lignes par identifiant (enregistrements supprimés ou réécrits dans Health Connect). */
export async function deleteRowsById(table: string, idColumn: string, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  await writeTransaction(async (tx) => {
    const statement = await tx.prepareAsync(`DELETE FROM ${table} WHERE ${idColumn} = ?`);
    try {
      for (const id of ids) await statement.executeAsync(id);
    } finally {
      await statement.finalizeAsync();
    }
  });
  if (NIGHT_TABLES.has(table)) invalidateNights();
}

/** Enregistrements de FC qui ont des mesures dans une plage, avec la période couverte par celles-ci. */
export async function heartRateRecords(start: number, end: number): Promise<LocalRow[]> {
  const db = await getDb();
  return db.getAllAsync<LocalRow>(
    `SELECT record_id AS id, MIN(time_ms) AS start, MAX(time_ms) AS "end", origin FROM hc_heart_rate
     WHERE time_ms BETWEEN ? AND ? GROUP BY record_id, origin`,
    start,
    end,
  );
}

/** Date de la dernière restauration d'une sauvegarde (ms), ou null si jamais restauré. */
export async function getRestoreFloor(): Promise<number | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_setting WHERE key = ?', RESTORE_FLOOR_KEY);
  const n = row ? Number(row.value) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** Supprime les mesures de FC d'enregistrements disparus, dans une plage seulement. */
export async function deleteHeartRateRecords(recordIds: readonly string[], start: number, end: number): Promise<void> {
  if (recordIds.length === 0) return;
  await writeTransaction(async (tx) => {
    const statement = await tx.prepareAsync('DELETE FROM hc_heart_rate WHERE record_id = ? AND time_ms BETWEEN ? AND ?');
    try {
      for (const id of recordIds) await statement.executeAsync(id, start, end);
    } finally {
      await statement.finalizeAsync();
    }
  });
  invalidateNights();
}

/** Plus ancien enregistrement local d'une table (rattrapage de l'historique), ou null si vide. */
export async function oldestLocalTime(table: string, timeColumn: string, where = '1 = 1'): Promise<number | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ t: number | null }>(`SELECT MIN(${timeColumn}) AS t FROM ${table} WHERE ${where}`);
  return row?.t ?? null;
}

/** Plus ancien enregistrement par app d'origine (affiché après le rattrapage de l'historique). */
export async function oldestByOrigin(table: string, timeColumn: string, where = '1 = 1'): Promise<{ origin: string; oldest: number }[]> {
  const db = await getDb();
  return db.getAllAsync(
    `SELECT origin, MIN(${timeColumn}) AS oldest FROM ${table} WHERE ${where} GROUP BY origin ORDER BY oldest`,
  );
}

export async function getAllLastSyncs(): Promise<Map<string, number>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ record_type: string; last_sync_ms: number }>(
    'SELECT record_type, last_sync_ms FROM sync_state',
  );
  return new Map(rows.map((r) => [r.record_type, r.last_sync_ms]));
}

export async function loadSleeps(sinceMs: number): Promise<SleepSession[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: string;
    start_ms: number;
    end_ms: number;
    stages_json: string;
    origin: string;
  }>('SELECT * FROM hc_sleep WHERE end_ms >= ? ORDER BY end_ms', sinceMs);
  return rows.map((r) => ({
    id: r.id,
    start: r.start_ms,
    end: r.end_ms,
    stages: JSON.parse(r.stages_json),
    origin: r.origin,
  }));
}

async function loadSamples(sql: string, sinceMs: number): Promise<Sample[]> {
  const db = await getDb();
  return db.getAllAsync<Sample>(sql, sinceMs);
}

/**
 * Mesures d'une table prises pendant un sommeil terminé après `sinceMs` (lot 5b). Seules ces mesures
 * servent au calcul des nuits : la HRV de la journée et la FC des séances ne sont plus lues ici.
 * Chaque mesure n'est lue qu'une fois, même si deux sommeils se chevauchent.
 */
export function samplesDuringSleep(table: string, valueColumn: string): string {
  return `SELECT time_ms AS time, ${valueColumn} AS value, origin FROM ${table}
    WHERE rowid IN (
      SELECT m.rowid FROM hc_sleep s JOIN ${table} m ON m.time_ms BETWEEN s.start_ms AND s.end_ms
      WHERE s.end_ms >= ?
    )
    ORDER BY time_ms`;
}

/** Tout ce qu'il faut pour calculer les valeurs par nuit depuis `sinceMs`. */
export async function loadNightInputs(sinceMs: number) {
  const [sleeps, hrv, restingHr, heartRate] = await Promise.all([
    loadSleeps(sinceMs),
    loadSamples(samplesDuringSleep('hc_hrv', 'rmssd_ms'), sinceMs),
    loadSamples(samplesDuringSleep('hc_resting_hr', 'bpm'), sinceMs),
    loadSamples(samplesDuringSleep('hc_heart_rate', 'bpm'), sinceMs),
  ]);
  return { sleeps, hrv, restingHr, heartRate };
}

export async function loadWeights(sinceMs: number): Promise<WeightEntry[]> {
  const db = await getDb();
  return db.getAllAsync<WeightEntry>(
    'SELECT time_ms AS time, kg, source, origin FROM weight WHERE time_ms >= ?',
    sinceMs,
  );
}

export async function loadSteps(sinceMs: number): Promise<StepsRecord[]> {
  const db = await getDb();
  return db.getAllAsync<StepsRecord>(
    'SELECT start_ms AS start, end_ms AS "end", count, origin FROM hc_steps WHERE start_ms >= ?',
    sinceMs,
  );
}

/**
 * Mesures de FC pendant les séances. `CROSS JOIN` oblige SQLite à partir des séances, puis à chercher leurs
 * mesures par l'heure : sans lui, il parcourait toutes les mesures de l'année (des secondes à chaque lecture).
 */
export const HEART_RATE_DURING_EXERCISE =
  'FROM hc_exercise e CROSS JOIN hc_heart_rate h ON h.time_ms BETWEEN e.start_ms AND e.end_ms';

/** Mesures de FC prises pendant une séance terminée après `sinceMs`. */
export async function loadExerciseHeartRate(sinceMs: number): Promise<Sample[]> {
  const db = await getDb();
  return db.getAllAsync<Sample>(
    `SELECT DISTINCT h.time_ms AS time, h.bpm AS value, h.origin AS origin
     ${HEART_RATE_DURING_EXERCISE}
     WHERE e.end_ms >= ? ORDER BY h.time_ms`,
    sinceMs,
  );
}

/** Activités telles qu'enregistrées (sans fusion) : synchro et rattrapage de la FC. */
export async function loadRawExercises(sinceMs: number): Promise<ExerciseSession[]> {
  const db = await getDb();
  return db.getAllAsync<ExerciseSession>(
    'SELECT id, start_ms AS start, end_ms AS "end", exercise_type AS exerciseType, origin FROM hc_exercise WHERE end_ms >= ? ORDER BY start_ms',
    sinceMs,
  );
}

/**
 * Activités terminées après `sinceMs`, celles qui se chevauchent fusionnées en une seule (lot 5b) :
 * c'est ce que voient tous les calculs (charge, zones, séances de la semaine, liens, suggestions).
 */
export async function loadExercises(sinceMs: number): Promise<CorrectedSession[]> {
  const [raw, watch, corrections, rules] = await Promise.all([
    loadRawExercises(sinceMs),
    loadWatchSessions(sinceMs),
    loadCorrections(),
    loadActivityRules(),
  ]);
  // Lot 7 : le type corrigé à la main (ou par une règle) remplace celui du bracelet dans tous les calculs.
  const sessions = correctSessions(joinWatchSessions(mergeOverlappingSessions(raw).sessions, watch), corrections, rules);
  const [samples, user] = await Promise.all([loadShortCalmHeartRate(sinceMs), getUserSettings()]);
  return markDaily(sessions, samples, effectiveHrMax(user, new Date())?.bpm ?? null);
}

/** FC des seules activités qui peuvent être une « marche du quotidien » (courtes, de ces types). */
async function loadShortCalmHeartRate(sinceMs: number): Promise<Sample[]> {
  const db = await getDb();
  const { types } = SETTINGS.dailyWalk;
  return db.getAllAsync<Sample>(
    `SELECT DISTINCT h.time_ms AS time, h.bpm AS value, h.origin AS origin
     ${HEART_RATE_DURING_EXERCISE}
     WHERE e.end_ms >= ? AND e.end_ms - e.start_ms < ? AND e.exercise_type IN (${types.map(() => '?').join(', ')})
     ORDER BY h.time_ms`,
    sinceMs,
    SETTINGS.load.sessionMinMinutes * 60_000,
    ...types,
  );
}

/** Fusions de séances qui se chevauchent depuis `sinceMs` (Contrôle des données). */
export async function loadExerciseMerges(sinceMs: number): Promise<SessionMerge[]> {
  return mergeOverlappingSessions(await loadRawExercises(sinceMs)).merges;
}

/** Nombre de mesures de FC enregistrées pendant chaque séance terminée après `sinceMs`. */
export async function countExerciseHeartRate(sinceMs: number): Promise<Map<string, number>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: string; n: number }>(
    `SELECT e.id AS id, COUNT(h.time_ms) AS n
     FROM hc_exercise e LEFT JOIN hc_heart_rate h ON h.time_ms BETWEEN e.start_ms AND e.end_ms
     WHERE e.end_ms >= ? GROUP BY e.id`,
    sinceMs,
  );
  return new Map(rows.map((r) => [r.id, r.n]));
}

/** Essais de rattrapage de la FC déjà faits, par séance (lot 5b). */
export async function loadBackfillAttempts(): Promise<Map<string, number>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ session_id: string; attempts: number }>(
    'SELECT session_id, attempts FROM hr_backfill_attempt',
  );
  return new Map(rows.map((r) => [r.session_id, r.attempts]));
}

/** Note un essai de rattrapage de la FC pour une séance. */
export async function recordBackfillAttempt(sessionId: string, now: number): Promise<void> {
  await writeTransaction(async (tx) => {
    await tx.runAsync(
      `INSERT INTO hr_backfill_attempt (session_id, attempts, last_ms) VALUES (?, 1, ?)
       ON CONFLICT(session_id) DO UPDATE SET attempts = attempts + 1, last_ms = excluded.last_ms`,
      sessionId,
      now,
    );
  });
}

/** Séances seulement (au moins 45 min, ou musculation), activités qui se chevauchent fusionnées. */
export async function loadSessionsOnly(sinceMs: number): Promise<ExerciseSession[]> {
  return sessionsOnly(await loadExercises(sinceMs));
}

/**
 * Repas depuis `sinceMs`, des seules apps retenues (lot 5b : Suivi macro, `nutrition.mealOrigins`) :
 * les repas écrits par d'autres apps (Zepp…) restent en base mais ne comptent pas.
 */
export async function loadMeals(sinceMs: number): Promise<Meal[]> {
  const db = await getDb();
  const origins = SETTINGS.nutrition.mealOrigins;
  return db.getAllAsync<Meal>(
    `SELECT start_ms AS start, energy_kcal AS energyKcal, protein_g AS proteinG,
            carbs_g AS carbsG, fat_g AS fatG, origin
     FROM hc_nutrition WHERE start_ms >= ? AND origin IN (${origins.map(() => '?').join(', ')}) ORDER BY start_ms`,
    sinceMs,
    ...origins,
  );
}

/** Nombre de lignes par table (écran de diagnostic : des comptages, jamais de valeurs). */
export async function countRows(): Promise<Record<string, number>> {
  const db = await getDb();
  const tables = [
    'hc_sleep',
    'hc_hrv',
    'hc_resting_hr',
    'hc_heart_rate',
    'hc_steps',
    'weight',
    'hc_exercise',
    'hc_nutrition',
    'strength_set',
  ];
  const result: Record<string, number> = {};
  for (const table of tables) {
    const row = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`);
    result[table] = row?.n ?? 0;
  }
  return result;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Valeurs par nuit des `days` derniers jours.
 * 160 jours par défaut : 90 jours de graphique + 60 jours de norme + marge.
 */
export async function loadNights(days = 160): Promise<NightValue[]> {
  // Lot 5b : un seul calcul tant que la base n'a pas changé, partagé par l'accueil, les alertes, la
  // notification du matin et les autres écrans (auparavant : un calcul par usage, 6 par synchro).
  // La clé suit aussi l'heure de la dernière synchro enregistrée en base : une synchro faite par la tâche
  // de fond dans un autre moteur JavaScript (qui ne partage pas ce calcul) le renouvelle quand même.
  const key = `${days}|${dayKey(new Date())}|${nightsVersion}|${await lastSyncStamp()}`;
  if (nightsCache?.key !== key) {
    const version = nightsVersion;
    const promise = computeNightsFromDb(days);
    nightsCache = { key, promise };
    promise.catch(() => {
      if (nightsCache?.promise === promise && nightsVersion === version) nightsCache = null;
    });
  }
  return nightsCache.promise;
}

/** Heure de la dernière synchro enregistrée en base, tous types et tous moteurs confondus (0 sans synchro). */
async function lastSyncStamp(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ s: number | null }>('SELECT MAX(last_sync_ms) AS s FROM sync_state');
  return row?.s ?? 0;
}

async function computeNightsFromDb(days: number): Promise<NightValue[]> {
  const t0 = Date.now();
  const inputs = await loadNightInputs(t0 - days * DAY_MS);
  const t1 = Date.now();
  const nights = computeNights(inputs);
  // Mesure de la synchro (lot 5b) : chaque calcul réel des nuits pendant une synchro est compté.
  currentRecorder()?.addNights(t1 - t0, Date.now() - t1);
  return nights;
}

/** Tables dont dépendent les nuits : toute écriture dedans rend le calcul en mémoire périmé. */
const NIGHT_TABLES = new Set(['hc_sleep', 'hc_hrv', 'hc_resting_hr', 'hc_heart_rate']);
let nightsVersion = 0;
let nightsCache: { key: string; promise: Promise<NightValue[]> } | null = null;

/** À appeler après toute écriture ou suppression dans les tables des nuits (synchro, effacement). */
export function invalidateNights(): void {
  nightsVersion += 1;
  nightsCache = null;
}

export type SourcesStatus = {
  /** Dernière synchro réussie, tous types confondus. */
  lastSync: number | null;
  rows: Record<string, number>;
  lastWeight: { time: number; source: WeightEntry['source'] } | null;
};

/** État des sources pour l'écran « Sources de données ». */
export async function loadSourcesStatus(): Promise<SourcesStatus> {
  const db = await getDb();
  const syncs = await getAllLastSyncs();
  const lastWeight = await db.getFirstAsync<{ time: number; source: WeightEntry['source'] }>(
    'SELECT time_ms AS time, source FROM weight ORDER BY time_ms DESC LIMIT 1',
  );
  return {
    lastSync: syncs.size ? Math.max(...syncs.values()) : null,
    rows: await countRows(),
    lastWeight,
  };
}
