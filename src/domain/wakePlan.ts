// Heures de lever choisies (23 décembre 2026) : un semainier, et une exception pour un seul jour. Calculs
// purs. La date est toujours celle du réveil.

import { SETTINGS, type Settings } from './settings';

export type WakePlan = {
  /** Jour de la semaine du réveil (0 = dimanche) → minutes depuis minuit ; absent : automatique. */
  week: Readonly<Record<number, number>>;
  /** Date du réveil (« AAAA-MM-JJ ») → minutes depuis minuit : passe avant le semainier. */
  dates: Readonly<Record<string, number>>;
};

export const NO_WAKE_PLAN: WakePlan = { week: {}, dates: {} };

/** Ordre d'affichage du semainier : lundi d'abord. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

function weekdayOf(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

/** Lever choisi pour ce jour, ou null (automatique : d'après les habitudes). */
export function chosenWake(plan: WakePlan, wakeDate: string): number | null {
  return plan.dates[wakeDate] ?? plan.week[weekdayOf(wakeDate)] ?? null;
}

/** Heure décalée d'un pas, dans les bornes ; depuis « automatique », `from` est la première valeur. */
export function shiftWake(current: number | null, delta: number, from: number | null, settings: Settings = SETTINGS): number {
  const p = settings.sleepPrep;
  const start = current ?? Math.round((from ?? p.wakeDefaultMinutes) / p.wakeStepMinutes) * p.wakeStepMinutes;
  const next = current === null ? start : start + delta * p.wakeStepMinutes;
  return Math.min(p.wakeMaxMinutes, Math.max(p.wakeMinMinutes, next));
}
