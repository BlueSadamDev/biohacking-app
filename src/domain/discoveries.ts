// Historique des découvertes (lot 5b, étape 4) : une ligne par lien (estimation d'une analyse) et par
// jour. Calcul pur. Visible seulement dans Contrôle des données jusqu'au lot 5c.
// - « observé » : calculé, certitude faible ;
// - « probable » : certitude moyenne, ou forte depuis moins de `confirmedAfterDays` jours ;
// - « confirmé » : certitude forte depuis au moins `confirmedAfterDays` jours d'affilée ;
// - « disparu » : était probable ou confirmé, et ne l'est plus (certitude faible, ou plus calculé).

import type { AnalysisResult, Certainty } from './analyses';
import { SETTINGS, type Settings } from './settings';

export type DiscoveryStatus = 'observed' | 'probable' | 'confirmed' | 'disappeared';

export type Discovery = {
  /** Analyse et estimation : « alcohol-caffeine:alcoholHrv ». */
  key: string;
  day: string;
  estimate: number | null;
  low: number | null;
  high: number | null;
  certainty: Certainty | null;
  status: DiscoveryStatus;
  /** Jours d'affilée avec une certitude forte (aujourd'hui compris). */
  strongStreak: number;
};

const solid = (s: DiscoveryStatus | undefined) => s === 'probable' || s === 'confirmed';

/**
 * Lignes du jour, à partir des analyses du jour et de la dernière ligne de chaque lien (`previous`).
 * Un lien plus calculé aujourd'hui n'apparaît que s'il « disparaît » (il était probable ou confirmé).
 */
export function discoveriesOfDay(
  results: readonly AnalysisResult[],
  previous: ReadonlyMap<string, Discovery>,
  day: string,
  settings: Settings = SETTINGS,
): Discovery[] {
  const rows: Discovery[] = [];
  const seen = new Set<string>();
  for (const r of results) {
    if (r.status !== 'computed') continue;
    for (const e of r.estimates) {
      // Lot 6b : un effet qu'on ne peut pas attribuer n'est pas une découverte.
      if (e.linkedWith) continue;
      const key = `${r.id}:${e.key}`;
      seen.add(key);
      const before = previous.get(key);
      const strongStreak = e.certainty === 'forte' ? (before?.certainty === 'forte' ? before.strongStreak : 0) + 1 : 0;
      const status: DiscoveryStatus =
        e.certainty === 'forte'
          ? strongStreak >= settings.analyses.confirmedAfterDays
            ? 'confirmed'
            : 'probable'
          : e.certainty === 'moyenne'
            ? 'probable'
            : solid(before?.status)
              ? 'disappeared'
              : 'observed';
      rows.push({ key, day, estimate: e.estimate, low: e.low, high: e.high, certainty: e.certainty, status, strongStreak });
    }
  }
  for (const [key, before] of previous) {
    if (seen.has(key) || !solid(before.status)) continue;
    rows.push({ key, day, estimate: null, low: null, high: null, certainty: null, status: 'disappeared', strongStreak: 0 });
  }
  return rows;
}
