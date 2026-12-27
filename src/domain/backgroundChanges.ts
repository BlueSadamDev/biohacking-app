// Changements de fond (lot 8 ; docs/PREUVES.md, fiche L24) : la moyenne des 3 dernières semaines comparée à celle des
// 8 semaines d'avant, signalée seulement si l'écart est net et présent chacune des 3 semaines. Calcul pur.

import { addDays } from './dates';
import type { NightValue } from './nightly';
import { nightsBetween } from './norms';
import { withoutTaggedNights, type Period } from './periods';
import { metricValue, type Metric } from './recap';
import { SETTINGS, type Settings } from './settings';
import { average } from './trends';

export type BackgroundChange = { metric: Metric; direction: 'up' | 'down'; recent: number; previous: number };

/** `ready` faux : aucune des mesures n'a encore assez de nuits pour être comparée. */
export type Background = { ready: boolean; changes: BackgroundChange[] };

const METRICS: readonly Metric[] = ['restingHr', 'hrv', 'sleep'];

export function backgroundChanges(nights: NightValue[], today: string, periods: readonly Period[] = [], settings: Settings = SETTINGS): Background {
  const b = settings.background;
  const clean = withoutTaggedNights(nights, periods);
  const recentFrom = addDays(today, -(7 * b.recentWeeks - 1));
  const previousTo = addDays(recentFrom, -1);
  const previousFrom = addDays(recentFrom, -7 * b.previousWeeks);
  const count = (metric: Metric, from: string, to: string) => nightsBetween(clean, from, to).filter((n) => metricValue(n, metric) !== null).length;

  let ready = false;
  const changes: BackgroundChange[] = [];
  for (const metric of METRICS) {
    if (count(metric, recentFrom, today) < b.minRecentNights || count(metric, previousFrom, previousTo) < b.minPreviousNights) continue;
    ready = true;
    const recent = average(clean, metric, recentFrom, today, 1)!;
    const previous = average(clean, metric, previousFrom, previousTo, 1)!;
    const needed = metric === 'restingHr' ? b.restingHrBpm : metric === 'hrv' ? previous * b.hrvShare : b.sleepMinutes;
    const diff = recent - previous;
    if (Math.abs(diff) < needed) continue;
    const sign = Math.sign(diff);
    const steady = Array.from({ length: b.recentWeeks }, (_, i) => {
      const from = addDays(recentFrom, 7 * i);
      const week = average(clean, metric, from, addDays(from, 6), b.minNightsPerWeek);
      return week !== null && sign * (week - previous) >= needed * b.weekShare;
    }).every(Boolean);
    if (steady) changes.push({ metric, direction: sign > 0 ? 'up' : 'down', recent, previous });
  }
  return { ready, changes };
}
