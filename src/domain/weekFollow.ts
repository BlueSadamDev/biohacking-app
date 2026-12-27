// Suivi des actions du bilan du dimanche (lot 8 ; F15, docs/BILANS_SPORT.md). Calcul pur : le bilan suivant vérifie
// avec les données la mesure que chaque action visait, jamais d'après le texte écrit. Une semaine de période, ou trop
// peu suivie, ne compte jamais comme un échec.

import { averageSleep } from './activityProgress';
import { addDays } from './dates';
import { taggedDaysBetween } from './periods';
import { followedDays, sessionsIn, type Range, type ReviewData } from './reviewData';
import { SETTINGS, type Settings } from './settings';
import { checkAction, type ActionRule, type Check, type Outcome } from './sportActions';
import { weekOutcomeRow, weekSleepRow, weekProteinRow, type ReviewRow } from './texts/sportReview';

/** Ce que le bilan suivant doit vérifier. `rule` absent : garder son rythme ou suivre le programme. */
export type WeekFollow = {
  sport: { rule: ActionRule | null; check: Check } | null;
  /** Rubrique visée par l'autre action. */
  rest: 'sleep' | 'nutrition' | null;
};

/** Sur une seule semaine : une semaine suffit, et moins d'occasions sont demandées. */
function oneWeek(settings: Settings): Settings {
  const { sportReview } = settings;
  const actions = { ...sportReview.actions, minMealDays: 3, missedTimes: 1, minEnduranceSessions: 1 };
  // Les valeurs des réglages sont des constantes pour le typage : d'où la conversion.
  return { ...settings, sportReview: { ...sportReview, minWeeks: 1, actions } } as unknown as Settings;
}

const judged = (data: ReviewData, r: Range, settings: Settings): boolean =>
  taggedDaysBetween(r.from, r.to, data.periods) < settings.sportReview.taggedDaysPerWeek && followedDays(data, r) >= settings.sportReview.followedDaysPerWeek;

/** Jours avec des repas, et ceux qui atteignent la cible de protéines. */
function proteinDays(data: ReviewData, r: Range): { reached: number; days: number } {
  const list = [...data.nutrition.values()].filter((d) => d.date >= r.from && d.date <= r.to && d.proteinG !== null && data.proteinTarget(d.date) !== null);
  return { reached: list.filter((d) => d.proteinG! >= data.proteinTarget(d.date)!).length, days: list.length };
}

/** Résultats des actions, sur la semaine `week` qui les suit. */
export function followUpRows(data: ReviewData, follow: WeekFollow, week: Range, settings: Settings = SETTINGS): ReviewRow[] {
  const rows: ReviewRow[] = [];
  const before = { from: addDays(week.from, -7), to: addDays(week.from, -1) };
  const ok = judged(data, week, settings);
  if (follow.sport) {
    const { rule, check } = follow.sport;
    // Une charge maximale ne se juge pas en une semaine.
    const outcome: Outcome = !ok || check.check === 'one-rm'
      ? { result: 'unknown', value: null, outOf: null }
      : checkAction(data, check.check === 'long' ? { ...check, times: 1 } : check, week, oneWeek(settings));
    rows.push(weekOutcomeRow(rule, check, outcome, ok ? sessionsIn(data, week).length : null));
  }
  if (follow.rest === 'sleep') {
    const nights = settings.sportReview.followedDaysPerWeek;
    const now = ok ? averageSleep(data, week, nights) : null;
    const prior = averageSleep(data, before, nights);
    const good = now !== null && (now >= data.user.sleepNeedMinutes || (prior !== null && now - prior >= settings.sportReview.weekSleepGainMinutes));
    rows.push(weekSleepRow(now, prior, good));
  }
  if (follow.rest === 'nutrition') {
    const now = ok ? proteinDays(data, week) : { reached: 0, days: 0 };
    const prior = proteinDays(data, before);
    const enough = now.days >= 3;
    const share = enough ? now.reached / now.days : 0;
    const good = enough && (share >= settings.sportReview.actions.proteinDays / 7 || (prior.days >= 3 && share > prior.reached / prior.days));
    rows.push(weekProteinRow(enough ? now : null, prior.days >= 3 ? prior : null, good));
  }
  return rows;
}
