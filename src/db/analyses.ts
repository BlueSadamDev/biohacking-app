// Analyses calculées en silence (lot 5b, étape 4) : résultat du jour (table `analysis_run`) et historique
// des découvertes (table `discovery`). Seulement sur le téléphone ; inclus dans l'export et l'effacement.

import type { AnalysisResult } from '@/domain/analyses';
import type { Discovery } from '@/domain/discoveries';

import { getDb, writeTransaction } from './database';

/** Analyses déjà calculées ce jour-là ? */
export async function hasAnalysisRun(day: string): Promise<boolean> {
  const db = await getDb();
  return (await db.getFirstAsync<{ day: string }>('SELECT day FROM analysis_run WHERE day = ?', day)) !== null;
}

/** Dernier calcul des analyses (jour, heure, résultats), ou null. */
export async function loadLatestAnalysisRun(): Promise<{ day: string; computedMs: number; results: AnalysisResult[] } | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ day: string; computed_ms: number; results_json: string }>(
    'SELECT * FROM analysis_run ORDER BY day DESC LIMIT 1',
  );
  if (!row) return null;
  try {
    return { day: row.day, computedMs: row.computed_ms, results: JSON.parse(row.results_json) };
  } catch {
    return null;
  }
}

/** Dernière ligne de chaque lien de l'historique des découvertes. */
export async function loadLatestDiscoveries(): Promise<Map<string, Discovery>> {
  const db = await getDb();
  const rows = await db.getAllAsync<DiscoveryRow>(
    `SELECT d.* FROM discovery d JOIN (SELECT key, MAX(day) AS day FROM discovery GROUP BY key) last
     ON d.key = last.key AND d.day = last.day`,
  );
  return new Map(rows.map((r) => [r.key, fromRow(r)]));
}

/** Tout l'historique des découvertes (écran Découvertes, lot 5c) : une ligne par lien et par jour. */
export async function loadDiscoveryHistory(): Promise<Discovery[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<DiscoveryRow>('SELECT * FROM discovery ORDER BY key, day');
  return rows.map(fromRow);
}

type DiscoveryRow = {
  key: string;
  day: string;
  estimate: number | null;
  low: number | null;
  high: number | null;
  certainty: Discovery['certainty'];
  status: Discovery['status'];
  strong_streak: number;
};

const fromRow = (r: DiscoveryRow): Discovery => ({
  key: r.key,
  day: r.day,
  estimate: r.estimate,
  low: r.low,
  high: r.high,
  certainty: r.certainty,
  status: r.status,
  strongStreak: r.strong_streak,
});

/** Enregistre le calcul du jour et ses lignes de découvertes, ensemble. */
export async function saveAnalysisRun(day: string, computedMs: number, results: AnalysisResult[], discoveries: Discovery[]): Promise<void> {
  await writeTransaction(async (tx) => {
    await tx.runAsync('INSERT OR REPLACE INTO analysis_run (day, computed_ms, results_json) VALUES (?, ?, ?)', day, computedMs, JSON.stringify(results));
    for (const d of discoveries) {
      await tx.runAsync(
        `INSERT OR REPLACE INTO discovery (key, day, estimate, low, high, certainty, status, strong_streak)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        d.key,
        d.day,
        d.estimate,
        d.low,
        d.high,
        d.certainty,
        d.status,
        d.strongStreak,
      );
    }
  });
}

/** Énergie ressentie du journal du matin depuis `since` (inclus), par date. */
export async function loadEnergyByDay(since: string): Promise<Map<string, number>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ date: string; energy: number }>(
    'SELECT date, energy FROM morning_entry WHERE date >= ? AND energy IS NOT NULL',
    since,
  );
  return new Map(rows.map((r) => [r.date, r.energy]));
}
