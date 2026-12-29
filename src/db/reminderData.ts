// Lectures et mémoire des notifications du lot 10 (F17).

import { SETTINGS } from '@/domain/settings';

import { getDb } from './database';
import { upsertRows } from './healthData';

export type ReminderKind = 'bracelet' | 'protein' | 'sessions' | 'review';

/** Jour du dernier envoi (AAAA-MM-JJ), ou null. */
export async function getNotifiedDay(kind: ReminderKind): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_setting WHERE key = ?', `notified_${kind}`);
  return row?.value || null;
}

export async function setNotifiedDay(kind: ReminderKind, day: string): Promise<void> {
  await upsertRows('app_setting', ['key', 'value'], [[`notified_${kind}`, day]]);
}

/** Donnée la plus récente écrite par l'application du bracelet, et dernière synchro des pas. */
export async function loadBraceletFreshness(): Promise<{ latestDataMs: number | null; lastSyncMs: number | null }> {
  const db = await getDb();
  const origin = SETTINGS.reminders.braceletOrigin;
  const data = await db.getFirstAsync<{ ms: number | null }>(
    `SELECT MAX(ms) AS ms FROM (
       SELECT MAX(end_ms) AS ms FROM hc_sleep WHERE origin = ?
       UNION ALL SELECT MAX(end_ms) FROM hc_steps WHERE origin = ?
       UNION ALL SELECT MAX(time_ms) FROM hc_hrv WHERE origin = ?
       UNION ALL SELECT MAX(time_ms) FROM hc_resting_hr WHERE origin = ?
       UNION ALL SELECT MAX(time_ms) FROM hc_heart_rate WHERE origin = ?
       UNION ALL SELECT MAX(end_ms) FROM hc_exercise WHERE origin = ?
     )`,
    origin,
    origin,
    origin,
    origin,
    origin,
    origin,
  );
  const sync = await db.getFirstAsync<{ ms: number }>("SELECT last_sync_ms AS ms FROM sync_state WHERE record_type = 'Steps'");
  return { latestDataMs: data?.ms ?? null, lastSyncMs: sync?.ms ?? null };
}
