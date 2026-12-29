// Données d'un bilan sportif (lot 8, étape 1 ; docs/BILANS_SPORT.md) et petites lectures communes. Calcul pur.

import type { CorrectedSession } from './activityCorrection';
import { addDays, daysBetween, startOfWeek } from './dates';
import type { ExperimentKind } from './experiments';
import { dailyLoads, isSession, isUnreliable, loadRatio, unmeasuredMinutes, type SessionLoad } from './load';
import type { NightValue } from './nightly';
import type { DayNutrition } from './nutrition';
import { isTaggedDay, taggedDaysBetween, type Period } from './periods';
import type { UserSettings } from './profile';
import type { GroupedMeal } from './proteinMeals';
import { SETTINGS, type Settings } from './settings';
import type { SportRecovery } from './sportRecovery';
import type { StrengthEntry } from './strength';
import type { WorkZone } from './workZone';
import type { ZoneMinutes } from './zones';

export type Range = { from: string; to: string };

/** Activité avec ce que le bilan en lit. */
export type ReviewSession = CorrectedSession & {
  date: string;
  minutes: number;
  /** null : pas assez de fréquence cardiaque, ou FC max inconnue. */
  zones: ZoneMinutes | null;
  avgHr: number | null;
  /** Zone travaillée répondue (lot 9) ; absente sinon. */
  workZone?: WorkZone;
};

/** Séance prévue par le programme en cours, une fois sa semaine finie. */
export type PlannedFact = { date: string; long: boolean; minutes: number; done: boolean; doneMinutes: number | null };

export type ReviewData = {
  /** Toutes les activités, de la plus ancienne à la plus récente. */
  sessions: ReviewSession[];
  nights: NightValue[];
  /** null : profil cardiaque incomplet. */
  loads: SessionLoad[] | null;
  nutrition: Map<string, DayNutrition>;
  meals: Map<string, GroupedMeal[]>;
  /** Cible de protéines d'un jour (g) ; null sans pesée. */
  proteinTarget: (day: string) => number | null;
  strength: StrengthEntry[];
  recovery: SportRecovery[];
  periods: readonly Period[];
  hrMax: number | null;
  user: Pick<UserSettings, 'sessionsPerWeek' | 'zone2TargetMinutes' | 'sleepNeedMinutes'>;
  /** Premier jour avec des données. */
  historyStart: string | null;
  /** null : pas de programme en cours. */
  planned: PlannedFact[] | null;
  experiment: ExperimentKind | null;
};

export const weekday = (day: string): number => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
};

/** Valeur du milieu ; null sans valeur. */
export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Activités d'un intervalle, sans les jours de période. */
export function activitiesIn(data: ReviewData, r: Range): ReviewSession[] {
  return data.sessions.filter((s) => !s.daily && s.date >= r.from && s.date <= r.to && !isTaggedDay(s.date, data.periods));
}

export const sessionsIn = (data: ReviewData, r: Range): ReviewSession[] => activitiesIn(data, r).filter((s) => isSession(s));

export const isStrength = (s: Pick<ReviewSession, 'exerciseType'>, settings: Settings = SETTINGS): boolean =>
  settings.strength.sessionTypes.includes(s.exerciseType);
export const isEndurance = (s: Pick<ReviewSession, 'exerciseType'>, settings: Settings = SETTINGS): boolean =>
  settings.sportReview.enduranceTypes.includes(s.exerciseType);

export const elevationOf = (s: ReviewSession): number | null => s.elevationM ?? s.watch?.elevationM ?? null;
export const totalMinutes = (list: readonly ReviewSession[]): number => list.reduce((sum, s) => sum + s.minutes, 0);

/** Jours suivis : une nuit ou une activité, hors période. */
export function followedDays(data: ReviewData, r: Range): number {
  const days = new Set([...data.nights.map((n) => n.date), ...data.sessions.map((s) => s.date)]);
  return [...days].filter((d) => d >= r.from && d <= r.to && !isTaggedDay(d, data.periods)).length;
}

/** Minutes par semaine, ramenées aux jours suivis (un trou de données n'est pas du repos) ; null sans jour suivi. */
export function minutesPerWeek(data: ReviewData, r: Range, list: readonly ReviewSession[]): number | null {
  const days = followedDays(data, r);
  return days === 0 ? null : (totalMinutes(list) / days) * 7;
}

const judged = (data: ReviewData, w: Range, settings: Settings): boolean =>
  data.historyStart !== null &&
  w.from >= data.historyStart &&
  taggedDaysBetween(w.from, w.to, data.periods) < settings.sportReview.taggedDaysPerWeek &&
  followedDays(data, w) >= settings.sportReview.followedDaysPerWeek;

/** Les 4 dernières semaines entières (lundi à dimanche) finies à `to`, sans celles d'une période. */
export function lastWeeks(data: ReviewData, to: string, settings: Settings = SETTINGS): Range[] {
  const monday = startOfWeek(addDays(to, 1));
  return Array.from({ length: settings.sportReview.weeks }, (_, i) => {
    const from = addDays(monday, -7 * (settings.sportReview.weeks - i));
    return { from, to: addDays(from, 6) };
  }).filter((w) => judged(data, w, settings));
}

/** Semaines de 7 jours depuis le début d'une action, sans celles d'une période. */
export function weeksFrom(data: ReviewData, r: Range, settings: Settings = SETTINGS): Range[] {
  const weeks: Range[] = [];
  for (let from = r.from; addDays(from, 6) <= r.to; from = addDays(from, 7)) weeks.push({ from, to: addDays(from, 6) });
  return weeks.filter((w) => judged(data, w, settings));
}

/** Charge d'un jour comparée au rythme habituel ; null si elle ne peut pas être calculée. */
export function loadRatioOn(data: ReviewData, day: string, settings: Settings = SETTINGS): number | null {
  if (!data.loads || !data.historyStart || daysBetween(data.historyStart, day) + 1 < settings.load.calibrationDays) return null;
  if (isUnreliable(unmeasuredMinutes(data.loads, day, settings), settings)) return null;
  return loadRatio(dailyLoads(data.loads), day, settings, data.historyStart).ratio;
}

