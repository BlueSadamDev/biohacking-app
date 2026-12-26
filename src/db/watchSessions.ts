// Séances de la montre Suunto (table `watch_session`, lot 7). Totaux seulement, sur le téléphone.

import type { WatchSession } from '@/domain/watchSessions';

import { getDb, writeSql } from './database';

type Row = Omit<WatchSession, 'separate'> & { separate: number };

const COLUMNS = `id, start_ms AS start, end_ms AS "end", type, distance_m AS distanceM, elevation_m AS elevationM,
  avg_hr AS avgHr, pack_kg AS packKg, separate`;
const toSession = (r: Row): WatchSession => ({ ...r, separate: r.separate === 1 });

export async function loadWatchSessions(sinceMs: number): Promise<WatchSession[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(`SELECT ${COLUMNS} FROM watch_session WHERE end_ms >= ? ORDER BY start_ms`, sinceMs);
  return rows.map(toSession);
}

export async function loadLatestWatchSessions(count: number): Promise<WatchSession[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(`SELECT ${COLUMNS} FROM watch_session ORDER BY start_ms DESC LIMIT ?`, count);
  return rows.map(toSession);
}

export async function loadWatchSession(id: string): Promise<WatchSession | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<Row>(`SELECT ${COLUMNS} FROM watch_session WHERE id = ?`, id);
  return row ? toSession(row) : null;
}

/** Ajoute une séance ; false si elle était déjà importée (rien n'est alors modifié). */
export async function addWatchSession(s: WatchSession, nowMs: number): Promise<boolean> {
  if (await loadWatchSession(s.id)) return false;
  await writeSql(
    `INSERT OR IGNORE INTO watch_session (id, start_ms, end_ms, type, distance_m, elevation_m, avg_hr, saved_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    s.id,
    s.start,
    s.end,
    s.type,
    s.distanceM,
    s.elevationM,
    s.avgHr,
    nowMs,
  );
  return true;
}

export async function saveWatchPack(id: string, packKg: number | null): Promise<void> {
  await writeSql('UPDATE watch_session SET pack_kg = ? WHERE id = ?', packKg, id);
}

export async function setWatchSeparate(id: string, separate: boolean): Promise<void> {
  await writeSql('UPDATE watch_session SET separate = ? WHERE id = ?', separate ? 1 : 0, id);
}

export async function deleteWatchSession(id: string): Promise<void> {
  await writeSql('DELETE FROM watch_session WHERE id = ?', id);
}
