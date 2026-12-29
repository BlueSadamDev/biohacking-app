// Phrases en plus du récap du matin (lot 10, F17) : fatigue légère et bonne nouvelle. Calculs purs.

import { addDays } from './dates';
import { hrvBaseline, restingHrNorm } from './norms';
import { SETTINGS, type Settings } from './settings';
import { estimateOneRepMax, type Exercise, type StrengthEntry } from './strength';
import type { NightValue } from './nightly';

/**
 * Fatigue légère : la même nuit, FC au repos un peu haute ET HRV sous la norme. `nights` : sans les jours de
 * période. `alerts` : règles des alertes de ce jour-là ; l'une d'elles sur le même signal fait taire la phrase.
 */
export function lightFatigue(nights: NightValue[], date: string, alerts: readonly string[], settings: Settings = SETTINGS): boolean {
  const r = settings.reminders;
  if (alerts.some((a) => (r.fatigueAlerts as readonly string[]).includes(a))) return false;
  const night = nights.find((n) => n.date === date);
  const baseline = hrvBaseline(nights, date, settings);
  const delta = restingHrNorm(nights, date, settings).delta;
  if (!night || night.lnRmssd === null || !baseline || delta === null) return false;
  return delta >= r.fatigueRestingHrDeltaBpm && night.lnRmssd < baseline.low;
}

/** Exercice dont la force estimée d'hier dépasse tout ce qui était noté avant ; null sinon. */
export function strengthRecord(entries: readonly StrengthEntry[], date: string, settings: Settings = SETTINGS): Exercise | null {
  const yesterday = addDays(date, -1);
  const rated = entries.flatMap((e) =>
    e.skipped || e.loadKg === null || e.reps === null ? [] : [{ ...e, rm: estimateOneRepMax(e.loadKg, e.reps) }],
  );
  for (const e of rated) {
    if (e.date !== yesterday) continue;
    const before = rated.filter((x) => x.exercise === e.exercise && x.date < yesterday);
    if (before.length >= settings.reminders.recordMinPrevious && before.every((x) => x.rm < e.rm)) return e.exercise;
  }
  return null;
}

/** Semaine réussie : toutes les séances prévues (hors reportées) ont servi leur but. */
export function weekSucceeded(sessions: readonly { match: { verdict: string } | null; movedAway?: boolean }[]): boolean {
  const planned = sessions.filter((s) => !s.movedAway);
  return planned.length > 0 && planned.every((s) => !!s.match && s.match.verdict !== 'other');
}
