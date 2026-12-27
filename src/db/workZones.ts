// Zone travaillée de chaque séance (table `session_zone`, lot 9). Seulement sur le téléphone ; incluse dans
// l'export CSV, la restauration et l'effacement des données.

import { dayKey } from '@/domain/dates';
import type { ExerciseSession } from '@/domain/load';
import type { WorkZone, ZoneAnswer } from '@/domain/workZone';

import { getDb, writeSql } from './database';

export async function loadZoneAnswers(): Promise<ZoneAnswer[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ session_id: string; day: string; zone: WorkZone | null }>('SELECT session_id, day, zone FROM session_zone');
  return rows.map((r) => ({ sessionId: r.session_id, day: r.day, zone: r.zone }));
}

/** `zone` nulle : retenue aussi, pour ne pas reproposer une réponse que j'ai retirée. */
export async function saveWorkZone(session: ExerciseSession, zone: WorkZone | null, nowMs: number): Promise<void> {
  await writeSql(
    'INSERT OR REPLACE INTO session_zone (session_id, day, zone, saved_ms) VALUES (?, ?, ?, ?)',
    session.id,
    dayKey(session.start),
    zone,
    nowMs,
  );
}
