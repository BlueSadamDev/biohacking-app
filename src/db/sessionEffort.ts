// Note d'effort de chaque séance (table `session_effort`, lot 5d). Seulement sur le téléphone ; incluse
// dans l'export CSV et dans l'effacement des données.

import { dayKey } from '@/domain/dates';
import type { ExerciseSession } from '@/domain/load';
import { perceivedLoad, sessionMinutes } from '@/domain/sessionEffort';

import { getDb, writeSql } from './database';

export type SessionEffort = { sessionId: string; rpe: number | null; notifiedMs: number | null };

/** Notes d'effort (et notifications envoyées) des séances finies depuis `sinceMs`, par séance. */
export async function loadSessionEfforts(sinceMs: number): Promise<Map<string, SessionEffort>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ session_id: string; rpe: number | null; notified_ms: number | null }>(
    'SELECT session_id, rpe, notified_ms FROM session_effort WHERE end_ms >= ?',
    sinceMs,
  );
  return new Map(rows.map((r) => [r.session_id, { sessionId: r.session_id, rpe: r.rpe, notifiedMs: r.notified_ms }]));
}

const INSERT_SESSION = `INSERT OR IGNORE INTO session_effort (session_id, day, start_ms, end_ms, exercise_type, minutes)
  VALUES (?, ?, ?, ?, ?, ?)`;

function sessionParams(s: ExerciseSession): (string | number)[] {
  return [s.id, dayKey(s.start), s.start, s.end, s.exerciseType, sessionMinutes(s)];
}

/** Note (ou corrige) l'effort d'une séance ; la charge perçue est recalculée. */
export async function saveSessionEffort(session: ExerciseSession, rpe: number, nowMs: number): Promise<void> {
  await writeSql(INSERT_SESSION, ...sessionParams(session));
  await writeSql(
    'UPDATE session_effort SET rpe = ?, perceived_load = ?, rated_ms = ? WHERE session_id = ?',
    rpe,
    perceivedLoad(rpe, sessionMinutes(session)),
    nowMs,
    session.id,
  );
}

/** Retient que la notification « Note ta séance » est programmée : jamais deux fois pour une séance. */
export async function markEffortNotified(session: ExerciseSession, nowMs: number): Promise<void> {
  await writeSql(INSERT_SESSION, ...sessionParams(session));
  await writeSql('UPDATE session_effort SET notified_ms = ? WHERE session_id = ?', nowMs, session.id);
}

/** Charges perçues (note × minutes) des séances notées finies depuis `sinceMs`, par séance (lot 5d, étape 4). */
export async function loadPerceivedLoads(sinceMs: number): Promise<Map<string, number>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ session_id: string; perceived_load: number }>(
    'SELECT session_id, perceived_load FROM session_effort WHERE end_ms >= ? AND rpe IS NOT NULL AND perceived_load IS NOT NULL',
    sinceMs,
  );
  return new Map(rows.map((r) => [r.session_id, r.perceived_load]));
}

const ACTIVE_SINCE_KEY = 'effort_load_active_since';

/** Jour où la règle charge cardiaque + note d'effort est devenue active (comparaison avant / après), ou null. */
export async function getEffortLoadActiveSince(): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_setting WHERE key = ?', ACTIVE_SINCE_KEY);
  return row?.value || null;
}

export async function setEffortLoadActiveSince(day: string): Promise<void> {
  await writeSql('INSERT OR REPLACE INTO app_setting (key, value) VALUES (?, ?)', ACTIVE_SINCE_KEY, day);
}
