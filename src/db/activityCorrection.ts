// Corrections du type des activités (tables `activity_correction` et `activity_rule`, lot 7). Rien n'est écrit
// dans Health Connect.

import type { ActivityCorrection, ActivityRule } from '@/domain/activityCorrection';

import { getDb, writeSql } from './database';

export async function loadCorrections(): Promise<Map<string, ActivityCorrection>> {
  const db = await getDb();
  const rows = await db.getAllAsync<ActivityCorrection>(
    `SELECT session_id AS sessionId, from_type AS fromType, type, elevation_m AS elevationM, pack_kg AS packKg
     FROM activity_correction`,
  );
  return new Map(rows.map((r) => [r.sessionId, r]));
}

export async function loadActivityRules(): Promise<ActivityRule[]> {
  const db = await getDb();
  return db.getAllAsync<ActivityRule>('SELECT from_type AS fromType, to_type AS toType, since_ms AS sinceMs FROM activity_rule');
}

/** `correction` null : la séance reprend son type d'origine et perd ses détails. */
export async function saveCorrection(sessionId: string, correction: ActivityCorrection | null, nowMs: number): Promise<void> {
  if (!correction) {
    await writeSql('DELETE FROM activity_correction WHERE session_id = ?', sessionId);
    return;
  }
  await writeSql(
    `INSERT OR REPLACE INTO activity_correction (session_id, from_type, type, elevation_m, pack_kg, saved_ms)
     VALUES (?, ?, ?, ?, ?, ?)`,
    sessionId,
    correction.fromType,
    correction.type,
    correction.elevationM,
    correction.packKg,
    nowMs,
  );
}

export async function saveActivityRule(rule: ActivityRule): Promise<void> {
  await writeSql('INSERT OR REPLACE INTO activity_rule (from_type, to_type, since_ms) VALUES (?, ?, ?)', rule.fromType, rule.toType, rule.sinceMs);
}

export async function deleteActivityRule(fromType: number): Promise<void> {
  await writeSql('DELETE FROM activity_rule WHERE from_type = ?', fromType);
}
