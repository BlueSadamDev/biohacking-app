// Temps d'écran du soir (table `screen_evening`, lot 5d). Seul le total de minutes par soir est gardé,
// jamais le détail par app. Seulement sur le téléphone ; inclus dans l'export et l'effacement.

import { getDb, writeSql } from './database';

export type ScreenEvening = { day: string; measuredMinutes: number | null; manualMinutes: number | null };

/** Soirs enregistrés parmi `days` (mesure et réponse du journal). */
export async function loadScreenEvenings(days: readonly string[]): Promise<Map<string, ScreenEvening>> {
  if (days.length === 0) return new Map();
  const db = await getDb();
  const rows = await db.getAllAsync<{ day: string; measured_minutes: number | null; manual_minutes: number | null }>(
    `SELECT day, measured_minutes, manual_minutes FROM screen_evening WHERE day IN (${days.map(() => '?').join(', ')})`,
    ...days,
  );
  return new Map(rows.map((r) => [r.day, { day: r.day, measuredMinutes: r.measured_minutes, manualMinutes: r.manual_minutes }]));
}

/** Enregistre la mesure d'un soir (la réponse du journal, s'il y en a une, est gardée). */
export async function saveMeasuredScreen(day: string, minutes: number, nowMs: number): Promise<void> {
  await writeSql('INSERT OR IGNORE INTO screen_evening (day) VALUES (?)', day);
  await writeSql('UPDATE screen_evening SET measured_minutes = ?, measured_ms = ? WHERE day = ?', minutes, nowMs, day);
}

/** Enregistre la réponse du journal (minutes, ou null pour l'effacer : la mesure reprend la main). */
export async function saveManualScreen(day: string, minutes: number | null, nowMs: number): Promise<void> {
  await writeSql('INSERT OR IGNORE INTO screen_evening (day) VALUES (?)', day);
  await writeSql('UPDATE screen_evening SET manual_minutes = ?, manual_ms = ? WHERE day = ?', minutes, minutes === null ? null : nowMs, day);
}
