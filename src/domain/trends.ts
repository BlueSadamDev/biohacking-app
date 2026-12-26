// Tendance d'une mesure de la nuit pour l'onglet Tendances (refonte, étape 3). Calcul pur, jamais enregistré.
// Moyenne des 7 derniers jours comparée à celle des 30 derniers ; en dessous de la marge, « stable ». Un constat,
// pas un jugement : le mot n'est ni bon ni mauvais.

import type { WeightTrend } from './bodyComposition';
import { addDays } from './dates';
import type { NightValue } from './nightly';
import { mean, nightsBetween } from './norms';
import { taggedDaysBetween, withoutTaggedNights, type Period } from './periods';
import { metricValue, shortMean, type Metric } from './recap';
import { SETTINGS, type Settings } from './settings';

export type Direction = 'up' | 'stable' | 'down';

export type MeasureTrend = {
  /** Moyenne sur 7 jours, la même que dans l'écran de détail ; null sans mesure. */
  average: number | null;
  /** null : pas assez de nuits, ou une période (maladie, voyage…) dans les 7 derniers jours. */
  direction: Direction | null;
  /** Une valeur par jour sur 30 jours, du plus ancien à aujourd'hui (null : jour sans mesure). */
  points: (number | null)[];
};

/** Moyenne d'une mesure entre deux dates ; HRV : moyenne sur le logarithme, comme la norme. */
export function average(nights: NightValue[], metric: Metric, from: string, to: string, minNights: number): number | null {
  const values = nightsBetween(nights, from, to)
    .map((n) => metricValue(n, metric))
    .filter((v): v is number => v !== null);
  if (values.length < minNights) return null;
  if (metric !== 'hrv') return mean(values);
  const ln = mean(values.map(Math.log));
  return ln === null ? null : Math.exp(ln);
}

/** Écart en dessous duquel la mesure est « stable ». */
export function stableMargin(metric: Metric, long: number, settings: Settings): number {
  if (metric === 'hrv') return (long * settings.display.trends.hrvStablePct) / 100;
  return metric === 'sleep' ? settings.coach.context.sleepTrendMinutes : settings.coach.context.restingHrUsualBpm;
}

export function measureTrend(
  nights: NightValue[],
  metric: Metric,
  today: string,
  periods: readonly Period[] = [],
  settings: Settings = SETTINGS,
): MeasureTrend {
  const { shortDays, longDays, minNights } = settings.coach.context;
  const shortFrom = addDays(today, -(shortDays - 1));
  const longFrom = addDays(today, -(longDays - 1));

  const byDate = new Map(nights.map((n) => [n.date, n]));
  const points = Array.from({ length: longDays }, (_, i) => metricValue(byDate.get(addDays(longFrom, i)), metric));

  let direction: Direction | null = null;
  // Une période dans les 7 jours : la moyenne affichée la contient, le mot ne lui correspondrait pas.
  if (taggedDaysBetween(shortFrom, today, periods) === 0) {
    const clean = withoutTaggedNights(nights, periods);
    const short = average(clean, metric, shortFrom, today, minNights);
    const long = average(clean, metric, longFrom, today, settings.display.trends.minLongNights);
    if (short !== null && long !== null) {
      const diff = short - long;
      const margin = stableMargin(metric, long, settings);
      direction = diff > margin ? 'up' : diff < -margin ? 'down' : 'stable';
    }
  }
  return { average: shortMean(nights, metric, today, settings), direction, points };
}

/** Le poids garde sa règle (pente sur 28 jours) : ici, seulement le mot. */
export function weightDirection(trend: WeightTrend | null): Direction | null {
  if (trend === null) return null;
  return trend === 'loss' ? 'down' : trend === 'stable' ? 'stable' : 'up';
}
