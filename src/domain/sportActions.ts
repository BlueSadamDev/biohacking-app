// Points à améliorer d'un bilan sportif et vérification des actions (lot 8, étape 1 ; F15, docs/BILANS_SPORT.md,
// parties 3 à 5). Calcul pur. Pour chaque sujet, la première ligne vraie du tableau donne l'action ; deux actions au
// plus sont gardées. Chaque action porte sa mesure : l'app vérifie seule si elle est réussie.

import { averageSleep, bestLift, type ProgressLine } from './activityProgress';
import { addDays, daysBetween } from './dates';
import { hrvNorm, mean } from './norms';
import { taggedDaysBetween, withoutTaggedNights } from './periods';
import {
  activitiesIn,
  elevationOf,
  isEndurance,
  isStrength,
  lastWeeks,
  loadRatioOn,
  sessionsIn,
  totalMinutes,
  weekday,
  weeksFrom,
  type Range,
  type ReviewData,
  type ReviewSession,
} from './reviewData';
import { computeRecovery } from './recovery';
import { SETTINGS, type Settings } from './settings';
import { sportGroup, type SportGroup } from './sportRecovery';
import { EXERCISES, exerciseProgress, type Exercise } from './strength';

export type Topic = 'load' | 'long' | 'regularity' | 'endurance' | 'strength' | 'balance';
export type MealPosition = 'first' | 'middle' | 'last';

/** Constat et action : une ligne des tableaux, avec les valeurs à écrire dans la phrase. */
export type ActionRule =
  | { rule: 'load-high' }
  | { rule: 'recovery-low' }
  | { rule: 'hard-gap'; sport: SportGroup; days: number }
  | { rule: 'load-low'; minutes: number }
  | { rule: 'move-day'; long: boolean; from: number; to: number; missed: number; weeks: number }
  | { rule: 'short-nights'; missed: number; short: number }
  | { rule: 'fixed-days'; days: [number, number] }
  | { rule: 'fewer-sessions'; missed: number; weeks: number; target: number }
  | { rule: 'heart-rate'; without: number; total: number }
  | { rule: 'slow-down'; hardPercent: number; bpm: number }
  | { rule: 'add-outing'; minutes: number; day: number; missed: number; weeks: number }
  | { rule: 'add-intense' }
  | { rule: 'long-shorter'; minutes: number; times: number }
  | { rule: 'climb-unknown'; times: number }
  | { rule: 'long-missing'; minutes: number }
  | { rule: 'log-sets'; logged: number; sessions: number }
  | { rule: 'lift-often'; exercise: Exercise; times: number; weeks: number }
  | { rule: 'light-week'; exercise: Exercise }
  | { rule: 'protein'; exercise: Exercise; below: number; meal: MealPosition | null }
  | { rule: 'sleep'; exercise: Exercise; missing: number }
  | { rule: 'change-sets'; exercise: Exercise; sets: number; reps: number; kg: number; goalKg: number; ruledOut: boolean }
  | { rule: 'no-strength' }
  | { rule: 'no-endurance' }
  | { rule: 'one-sport'; sport: SportGroup; percent: number };

/** Mesure qui dit si l'action est réussie. */
export type Check =
  | { check: 'load-max' | 'load-min'; ratio: number }
  | { check: 'hrv' }
  | { check: 'gap'; sport: SportGroup; days: number }
  | { check: 'days'; days: number[] }
  | { check: 'long-done' }
  | { check: 'served' }
  | { check: 'sleep-before'; minutes: number }
  | { check: 'sessions'; target: number }
  | { check: 'heart-rate' }
  | { check: 'hard-share'; max: number }
  | { check: 'zone2' }
  | { check: 'intense' }
  | { check: 'long'; minutes: number; times: number }
  | { check: 'climb-known' }
  | { check: 'logged' }
  | { check: 'lift-often'; exercise: Exercise }
  | { check: 'protein' }
  | { check: 'one-rm'; exercise: Exercise; fromKg: number; goalKg: number }
  | { check: 'group'; group: 'strength' | 'endurance' | 'two-sports' };

export type Finding = {
  topic: Topic;
  rule: ActionRule;
  check: Check;
  /** Durée de la vérification, en jours. */
  days: number;
  /** Demande d'en faire plus : écartée quand la charge est trop haute ou la récupération en baisse. */
  more: boolean;
  /** 0 : changer une habitude ou un jour ; 1 : autre changement ; 2 : ajouter du temps. */
  ease: 0 | 1 | 2;
  /** Part des semaines, séances ou jours concernés. */
  frequency: number;
  /** Touche le programme en cours. */
  programme: boolean;
};

/** Identifiant d'une ligne de tableau (par exercice quand il y en a un) : sert au suivi. */
export const ruleKey = (r: ActionRule): string => ('exercise' in r ? `${r.rule}:${r.exercise}` : r.rule);

const find = (topic: Topic, rule: ActionRule, check: Check, o: Partial<Finding> = {}): Finding => ({
  topic,
  rule,
  check,
  days: 28,
  more: false,
  ease: 1,
  frequency: 0.5,
  programme: false,
  ...o,
});

const DAYS = [1, 2, 3, 4, 5, 6, 0];
const span = (weeks: readonly Range[]): Range => ({ from: weeks[0].from, to: weeks[weeks.length - 1].to });
const inWeek = (list: readonly ReviewSession[], w: Range) => list.filter((s) => s.date >= w.from && s.date <= w.to);
const roundUp = (v: number, step: number) => Math.ceil(v / step - 1e-9) * step;

/** Part du temps au-dessus de la zone 2 ; null sans fréquence cardiaque. */
function hardShare(list: readonly ReviewSession[]): number | null {
  const zones = list.flatMap((s) => (s.zones ? [s.zones] : []));
  const total = zones.flat().reduce((a, b) => a + b, 0);
  return total === 0 ? null : zones.reduce((sum, z) => sum + z[2] + z[3] + z[4], 0) / total;
}

const intense = (s: ReviewSession, settings: Settings) => {
  const total = s.zones?.reduce((a, b) => a + b, 0) ?? 0;
  return total > 0 && (s.zones![3] + s.zones![4]) / total >= settings.programWeek.intenseShare;
};

/** Nuits qui finissent le jour d'une séance. */
const nightBefore = (data: ReviewData, day: string) => data.nights.find((n) => n.date === day)?.asleepMinutes ?? null;

/** Score de récupération : 7 derniers jours sous les 30 derniers. */
function recoveryFalling(data: ReviewData, to: string, settings: Settings): boolean {
  const nights = withoutTaggedNights(data.nights, data.periods);
  const { shortDays, longDays, minNights, recoveryTrendPoints } = settings.coach.context;
  const scores = nights
    .filter((n) => n.date > addDays(to, -longDays) && n.date <= to)
    .flatMap((n) => {
      const score = computeRecovery(nights, n.date, settings).score;
      return score === null ? [] : [{ date: n.date, score }];
    });
  const recent = scores.filter((s) => s.date > addDays(to, -shortDays)).map((s) => s.score);
  return recent.length >= minNights && mean(recent)! < mean(scores.map((s) => s.score))! - recoveryTrendPoints;
}

type Ctx = { data: ReviewData; to: string; weeks: Range[]; settings: Settings; progress: readonly ProgressLine[]; skip: (key: string) => boolean };

function loadTopic({ data, to, weeks, settings, skip }: Ctx): Finding | null {
  const ratio = loadRatioOn(data, to, settings);
  const { balancedMax, underMax } = settings.load;
  if (ratio !== null && ratio > balancedMax && !skip('load-high'))
    return find('load', { rule: 'load-high' }, { check: 'load-max', ratio: balancedMax }, { days: 7, frequency: 1, ease: 0 });
  const nights = withoutTaggedNights(data.nights, data.periods);
  if (hrvNorm(nights, to, settings).position === 'below' && recoveryFalling(data, to, settings) && !skip('recovery-low'))
    return find('load', { rule: 'recovery-low' }, { check: 'hrv' }, { days: 14, frequency: 1, ease: 0 });
  if (weeks.length >= settings.sportReview.minWeeks && !data.planned) {
    for (const r of data.recovery) {
      if (r.status !== 'ready' || r.days === null || r.days < 2 || skip('hard-gap')) continue;
      const days = sessionsIn(data, span(weeks)).filter((s) => sportGroup(s.exerciseType) === r.sport).map((s) => s.date);
      const gaps = days.slice(1).map((d, i) => daysBetween(days[i], d)).filter((g) => g > 0);
      const close = gaps.filter((g) => g < r.days!).length;
      if (close >= settings.sportReview.actions.missedTimes && close / gaps.length >= 0.5)
        return find('load', { rule: 'hard-gap', sport: r.sport, days: r.days }, { check: 'gap', sport: r.sport, days: r.days }, { frequency: close / gaps.length, ease: 0 });
    }
  }
  if (ratio !== null && ratio < underMax && !data.planned && taggedDaysBetween(addDays(to, -13), to, data.periods) === 0 && !skip('load-low'))
    return find('load', { rule: 'load-low', minutes: settings.sportReview.actions.moderateMinutes }, { check: 'load-min', ratio: underMax }, { days: 14, more: true, ease: 2 });
  return null;
}

/** Jour de la semaine le plus régulier, sauf `not` : des séances prévues toutes faites, au moins deux fois. */
function steadyDay(data: ReviewData, r: Range, not: number, min: number): number | null {
  const planned = (data.planned ?? []).filter((p) => p.date >= r.from && p.date <= r.to);
  const good = DAYS.filter((d) => {
    const list = planned.filter((p) => weekday(p.date) === d);
    return d !== not && list.length >= min && list.every((p) => p.done);
  });
  return good.sort((a, b) => planned.filter((p) => weekday(p.date) === b).length - planned.filter((p) => weekday(p.date) === a).length)[0] ?? null;
}

/** Jour où une séance prévue saute le plus souvent. */
function missedDay(data: ReviewData, r: Range, long: boolean, min: number): { day: number; times: number } | null {
  const missed = (data.planned ?? []).filter((p) => p.date >= r.from && p.date <= r.to && p.long === long && !p.done);
  const best = DAYS.map((day) => ({ day, times: missed.filter((p) => weekday(p.date) === day).length })).sort((a, b) => b.times - a.times)[0];
  return best.times >= min ? best : null;
}

function longTopic({ data, to, weeks, settings, skip }: Ctx): Finding | null {
  const a = settings.sportReview.actions;
  const r = span(weeks);
  const recent = sessionsIn(data, r);
  const endurance = recent.filter((s) => isEndurance(s, settings));
  if (!data.planned && totalMinutes(endurance) <= totalMinutes(recent) / 2) return null;
  const programme = data.planned !== null;
  if (data.planned) {
    const missed = missedDay(data, r, true, a.missedTimes);
    const day = missed && steadyDay(data, r, missed.day, a.missedTimes);
    if (missed && day !== null && !skip('move-day'))
      return find('long', { rule: 'move-day', long: true, from: missed.day, to: day, missed: missed.times, weeks: weeks.length }, { check: 'long-done' }, { ease: 0, frequency: missed.times / weeks.length, programme });
    const short = data.planned.filter((p) => p.long && p.date >= r.from && p.date <= r.to && p.doneMinutes !== null && p.doneMinutes < p.minutes * settings.programWeek.equivalentShare);
    if (short.length >= a.missedTimes && !skip('long-shorter')) {
      const longest = Math.max(...sessionsIn(data, { from: addDays(to, -29), to }).filter((s) => isEndurance(s, settings)).map((s) => s.minutes), 0);
      const runs = endurance.filter((s) => sportGroup(s.exerciseType) === 'run').length > endurance.length / 2;
      const minutes = roundUp(longest * (runs ? a.longGrowth.run : a.longGrowth.other), 5);
      if (longest > 0) return find('long', { rule: 'long-shorter', minutes, times: short.length }, { check: 'long', minutes, times: 2 }, { programme, frequency: short.length / weeks.length });
    }
  }
  const unknown = recent.filter((s) => settings.watch.elevationExpectedTypes.includes(s.exerciseType) && elevationOf(s) === null);
  if (unknown.length >= a.missedTimes && !skip('climb-unknown'))
    return find('long', { rule: 'climb-unknown', times: unknown.length }, { check: 'climb-known' }, { ease: 0, programme });
  const longest = Math.max(...endurance.map((s) => s.minutes), 0);
  if (!data.planned && longest > 0 && longest < a.longMinMinutes && !skip('long-missing')) {
    const run = sportGroup(endurance.find((s) => s.minutes === longest)!.exerciseType) === 'run';
    const minutes = roundUp(longest * (run ? a.longGrowth.run : a.longGrowth.other), 5);
    return find('long', { rule: 'long-missing', minutes }, { check: 'long', minutes, times: 1 }, { more: true, ease: 2, frequency: 1 });
  }
  return null;
}

function regularityTopic({ data, weeks, settings, skip }: Ctx): Finding | null {
  const a = settings.sportReview.actions;
  const r = span(weeks);
  if (data.planned) {
    const planned = data.planned.filter((p) => p.date >= r.from && p.date <= r.to);
    const missed = planned.filter((p) => !p.done);
    if (planned.length === 0 || 1 - missed.length / planned.length >= a.servedShare) return null;
    const o = { programme: true, ease: 0 as const, frequency: missed.length / planned.length };
    const day = missedDay(data, r, false, a.missedTimes);
    const to = day && steadyDay(data, r, day.day, a.missedTimes);
    if (day && to !== null && !skip('move-day'))
      return find('regularity', { rule: 'move-day', long: false, from: day.day, to, missed: day.times, weeks: weeks.length }, { check: 'served' }, o);
    const limit = data.user.sleepNeedMinutes - a.shortNightMinutes;
    const short = missed.filter((p) => (nightBefore(data, p.date) ?? Infinity) < limit).length;
    if (short >= a.missedTimes && short > missed.length / 2 && !skip('short-nights'))
      return find('regularity', { rule: 'short-nights', missed: missed.length, short }, { check: 'sleep-before', minutes: data.user.sleepNeedMinutes }, o);
    return null;
  }
  const target = data.user.sessionsPerWeek;
  const sessions = sessionsIn(data, r);
  const low = weeks.filter((w) => inWeek(sessions, w).length < target).length;
  if (low < a.missedTimes || sessions.length === 0) return null;
  const o = { ease: 0 as const, frequency: low / weeks.length };
  const weeksWith = (day: number) => weeks.filter((w) => inWeek(sessions, w).some((s) => weekday(s.date) === day)).length;
  const days = DAYS.map((day) => ({ day, n: weeksWith(day) })).filter((d) => d.n > 0).sort((x, y) => y.n - x.n);
  if (days.length >= 2 && target >= 2 && days[0].n < settings.sportReview.minWeeks && !skip('fixed-days')) {
    const pair = [days[0].day, days[1].day].sort((x, y) => DAYS.indexOf(x) - DAYS.indexOf(y)) as [number, number];
    return find('regularity', { rule: 'fixed-days', days: pair }, { check: 'days', days: pair }, o);
  }
  if (target > 1 && !skip('fewer-sessions'))
    return find('regularity', { rule: 'fewer-sessions', missed: low, weeks: weeks.length, target: target - 1 }, { check: 'sessions', target: target - 1 }, { ...o, ease: 1 });
  return null;
}

/** Jour le plus libre : le moins souvent pris par une séance (samedi et dimanche d'abord à égalité). */
function freeDay(sessions: readonly ReviewSession[]): number {
  const taken = (d: number) => sessions.filter((s) => weekday(s.date) === d).length;
  return [6, 0, 3, 1, 2, 4, 5].sort((x, y) => taken(x) - taken(y))[0];
}

function enduranceTopic({ data, to, weeks, settings, progress, skip }: Ctx): Finding | null {
  if (data.hrMax === null || data.user.zone2TargetMinutes <= 0) return null;
  const a = settings.sportReview.actions;
  const r = span(weeks);
  const activities = activitiesIn(data, r);
  const endurance = activities.filter((s) => isEndurance(s, settings) && s.minutes >= settings.programWeek.minActivityMinutes);
  const zone2 = (w: Range) => inWeek(activities, w).reduce((sum, s) => sum + (s.zones?.[1] ?? 0), 0);
  const low = weeks.filter((w) => zone2(w) < data.user.zone2TargetMinutes);
  const run = progress.find((l) => l.key === 'run');
  const stableRun = run?.measure === 'pace' && run.verdict === 'stable';
  if (low.length < a.missedTimes && !stableRun) return null;
  const o = { frequency: low.length / weeks.length };
  if (low.length >= a.missedTimes) {
    const sessions = sessionsIn(data, r);
    const without = sessions.filter((s) => s.zones === null).length;
    // Trop de séances sans fréquence cardiaque : rien d'autre ne peut être jugé.
    if (sessions.length > 0 && without / sessions.length > a.minWithoutHr)
      return skip('heart-rate') ? null : find('endurance', { rule: 'heart-rate', without, total: sessions.length }, { check: 'heart-rate' }, { ...o, ease: 0 });
    const hard = hardShare(endurance);
    if (endurance.length >= a.minEnduranceSessions && hard !== null && hard > settings.programWeek.maxHardShare && !skip('slow-down'))
      return find('endurance', { rule: 'slow-down', hardPercent: Math.round(hard * 100), bpm: Math.ceil(settings.heartZones.lowerBounds[1] * data.hrMax) }, { check: 'hard-share', max: settings.programWeek.maxHardShare }, { ...o, ease: 0 });
    if (!data.planned && !skip('add-outing')) {
      const gap = data.user.zone2TargetMinutes - mean(low.map(zone2))!;
      const minutes = Math.min(a.addedOuting.max, Math.max(a.addedOuting.min, roundUp(gap, a.addedOuting.step)));
      return find('endurance', { rule: 'add-outing', minutes, day: freeDay(sessions), missed: low.length, weeks: weeks.length }, { check: 'zone2' }, { ...o, more: true, ease: 2 });
    }
    return null;
  }
  const ratio = loadRatioOn(data, to, settings);
  const already = weeks.filter((w) => inWeek(endurance, w).some((s) => intense(s, settings))).length;
  if (!data.planned && data.experiment !== 'late-session' && already < settings.sportReview.minWeeks && ratio !== null && ratio >= settings.load.underMax && ratio <= settings.load.balancedMax && !skip('add-intense'))
    return find('endurance', { rule: 'add-intense' }, { check: 'intense' }, { more: true, frequency: 0.25 });
  return null;
}

/** Repas le plus souvent le plus pauvre en protéines ; null si aucun ne ressort. */
export function poorestMeal(data: ReviewData, r: Range): MealPosition | null {
  const count: Record<MealPosition, number> = { first: 0, middle: 0, last: 0 };
  let days = 0;
  for (const [day, meals] of data.meals) {
    const known = meals.filter((m) => m.proteinG !== null);
    if (day < r.from || day > r.to || known.length < 2) continue;
    days += 1;
    const i = known.reduce((best, m, k) => (m.proteinG! < known[best].proteinG! ? k : best), 0);
    count[i === 0 ? 'first' : i === known.length - 1 ? 'last' : 'middle'] += 1;
  }
  const best = (Object.keys(count) as MealPosition[]).sort((a, b) => count[b] - count[a])[0];
  return days > 0 && count[best] > days / 2 ? best : null;
}

/** Jours avec des repas : combien sous la cible de protéines. */
function proteinDays(data: ReviewData, r: Range): { below: number; days: number } {
  const days = [...data.nutrition.values()].filter((d) => d.date >= r.from && d.date <= r.to && d.proteinG !== null && data.proteinTarget(d.date) !== null && taggedDaysBetween(d.date, d.date, data.periods) === 0);
  return { below: days.filter((d) => d.proteinG! < data.proteinTarget(d.date)!).length, days: days.length };
}

/** Séances de musculation, et celles avec au moins une série notée ce jour-là. */
function loggedSessions(data: ReviewData, r: Range, settings: Settings): { sessions: number; logged: number } {
  const days = new Set(activitiesIn(data, r).filter((s) => isStrength(s, settings)).map((s) => s.date));
  const noted = new Set(data.strength.map((e) => e.date));
  return { sessions: days.size, logged: [...days].filter((d) => noted.has(d)).length };
}

/** Jours où l'exercice a été travaillé. */
const liftDays = (data: ReviewData, exercise: Exercise, r: Range): string[] => [
  ...new Set(data.strength.filter((e) => e.exercise === exercise && !e.skipped && e.date >= r.from && e.date <= r.to).map((e) => e.date)),
];

function strengthTopic({ data, to, weeks, settings, skip }: Ctx): Finding | null {
  const a = settings.sportReview.actions;
  const r = span(weeks);
  const { sessions, logged } = loggedSessions(data, r, settings);
  if (sessions >= a.minStrengthSessions && logged < sessions / 2 && !skip('log-sets'))
    return find('strength', { rule: 'log-sets', logged, sessions }, { check: 'logged' }, { ease: 0, frequency: 1 - logged / sessions });
  const stuck = EXERCISES.map((e) => exerciseProgress(data.strength, e, to, settings)).filter((p) => p.trend === 'falling' || p.trend === 'stagnant');
  // Le recul d'abord, puis l'ordre des exercices.
  for (const { exercise, current } of stuck.sort((x, y) => Number(y.trend === 'falling') - Number(x.trend === 'falling'))) {
    const o = { frequency: 0.75, programme: false };
    const times = liftDays(data, exercise, r).length;
    if (!data.planned && times < weeks.length && !skip(`lift-often:${exercise}`))
      return find('strength', { rule: 'lift-often', exercise, times, weeks: weeks.length }, { check: 'lift-often', exercise }, { ...o, more: true });
    const ratio = loadRatioOn(data, to, settings);
    if (ratio !== null && ratio > settings.load.balancedMax && !skip(`light-week:${exercise}`))
      return find('strength', { rule: 'light-week', exercise }, { check: 'load-max', ratio: settings.load.balancedMax }, { ...o, days: 7, ease: 0 });
    const protein = proteinDays(data, r);
    if (protein.days >= a.minMealDays && protein.below / protein.days > settings.alerts.proteinMaxDaysBelow / 7 && !skip(`protein:${exercise}`))
      return find('strength', { rule: 'protein', exercise, below: Math.round((protein.below / protein.days) * 7), meal: poorestMeal(data, r) }, { check: 'protein' }, { ...o, frequency: protein.below / protein.days });
    const sleep = averageSleep(data, r, settings.sportReview.progress.minNights);
    const missing = sleep === null ? 0 : data.user.sleepNeedMinutes - sleep;
    if (missing >= a.bedtimeMinutes && !skip(`sleep:${exercise}`))
      return find('strength', { rule: 'sleep', exercise, missing: Math.round(missing / 5) * 5 }, { check: 'sleep-before', minutes: data.user.sleepNeedMinutes }, o);
    if (!data.planned && current !== null && !skip(`change-sets:${exercise}`)) {
      const last = data.strength.filter((e) => e.exercise === exercise && !e.skipped && e.reps !== null && e.date >= r.from && e.date <= r.to);
      if (last.length === 0) continue;
      const reps = mean(last.map((e) => e.reps!))!;
      const scheme = reps >= a.longSetReps ? a.schemes.heavy : a.schemes.volume;
      const step = settings.strength.loadStepKg;
      const kg = Math.floor(current / (1 + (scheme.reps + a.repsInReserve) / 30) / step) * step;
      const goalKg = current * (1 + settings.sportReview.progress.strengthUp);
      // Une piste écartée après deux essais n'est pas une piste vérifiée : le texte ne le prétend pas.
      const ruledOut = ratio !== null && protein.days >= a.minMealDays && sleep !== null && !['light-week', 'protein', 'sleep'].some((k) => skip(`${k}:${exercise}`));
      return find('strength', { rule: 'change-sets', exercise, ...scheme, kg, goalKg, ruledOut }, { check: 'one-rm', exercise, fromKg: current, goalKg }, { ...o, days: 42 });
    }
  }
  return null;
}

function balanceTopic({ data, to, weeks, settings, skip }: Ctx): Finding | null {
  if (data.planned) return null;
  const a = settings.sportReview.actions;
  const sessions = sessionsIn(data, span(weeks));
  if (sessions.length < a.minStrengthSessions) return null;
  if (!sessions.some((s) => isStrength(s, settings)) && !skip('no-strength'))
    return find('balance', { rule: 'no-strength' }, { check: 'group', group: 'strength' }, { more: true, ease: 2, frequency: 1 });
  if (!sessions.some((s) => isEndurance(s, settings)) && !skip('no-endurance'))
    return find('balance', { rule: 'no-endurance' }, { check: 'group', group: 'endurance' }, { more: true, ease: 2, frequency: 1 });
  const minutes = new Map<SportGroup, number>();
  for (const s of sessions) minutes.set(sportGroup(s.exerciseType), (minutes.get(sportGroup(s.exerciseType)) ?? 0) + s.minutes);
  const [sport, time] = [...minutes].sort((x, y) => y[1] - x[1])[0];
  const share = time / totalMinutes(sessions);
  const others = sessionsIn(data, { from: addDays(to, -a.practicedWithinDays), to }).some((s) => sportGroup(s.exerciseType) !== sport);
  if (share > a.mainSportShare && others && !skip('one-sport'))
    return find('balance', { rule: 'one-sport', sport, percent: Math.round(share * 100) }, { check: 'group', group: 'two-sports' }, { frequency: 0.25 });
  return null;
}

/**
 * Une action au plus par sujet, à la date `to`. Classées : la prudence, le programme, la fréquence, puis la facilité.
 * `skip` : ligne déjà manquée deux fois, la suivante du tableau est proposée.
 */
export function findImprovements(
  data: ReviewData,
  to: string,
  progress: readonly ProgressLine[],
  skip: (key: string) => boolean = () => false,
  settings: Settings = SETTINGS,
): Finding[] {
  const weeks = lastWeeks(data, to, settings);
  const ctx: Ctx = { data, to, weeks, settings, progress, skip };
  const load = loadTopic(ctx);
  if (weeks.length < settings.sportReview.minWeeks) return load ? [load] : [];
  const prudence = load !== null && (load.rule.rule === 'load-high' || load.rule.rule === 'recovery-low');
  const all = [load, longTopic(ctx), regularityTopic(ctx), enduranceTopic(ctx), strengthTopic(ctx), balanceTopic(ctx)]
    .filter((f): f is Finding => f !== null)
    // Trop de charge : rien ne demande d'en faire plus, et la semaine légère ne se dit qu'une fois.
    .filter((f) => !prudence || f === load || (!f.more && f.rule.rule !== 'light-week'));
  // Ajouter une sortie et allonger la sortie longue, ou deux ajouts d'endurance : un seul des deux.
  const first = (f: Finding) => (f === load && prudence ? 0 : 1);
  const sorted = all.sort((a, b) => first(a) - first(b) || Number(b.programme) - Number(a.programme) || b.frequency - a.frequency || a.ease - b.ease);
  let added = false;
  return sorted.filter((f) => {
    if (f.ease !== 2) return true;
    const keep = !added;
    added = true;
    return keep;
  });
}

export type ActionResult = 'done' | 'partly' | 'not-yet' | 'unknown';
/** Valeur atteinte et but : « 3 sur 4 », battements, kg… */
export type Outcome = { result: ActionResult; value: number | null; outOf: number | null };

/** Résultat d'une action sur sa période, d'après les données seulement. */
export function checkAction(data: ReviewData, check: Check, r: Range, settings: Settings = SETTINGS): Outcome {
  const a = settings.sportReview.actions;
  const unknown: Outcome = { result: 'unknown', value: null, outOf: null };
  const share = (value: number, outOf: number, min = 1, goalShare: number = a.goalShare): Outcome => {
    if (outOf < min) return unknown;
    const goal = Math.ceil(goalShare * outOf - 1e-9);
    return { result: value >= goal ? 'done' : value >= goal * a.partlyShare ? 'partly' : 'not-yet', value, outOf };
  };
  const weeks = weeksFrom(data, r, settings);
  const minWeeks = settings.sportReview.minWeeks;
  const perWeek = (ok: (w: Range) => boolean) => share(weeks.filter(ok).length, weeks.length, minWeeks);
  const sessions = sessionsIn(data, r);
  const endurance = activitiesIn(data, r).filter((s) => isEndurance(s, settings) && s.minutes >= settings.programWeek.minActivityMinutes);
  switch (check.check) {
    case 'load-max':
    case 'load-min': {
      const ratio = loadRatioOn(data, r.to, settings);
      if (ratio === null) return unknown;
      const ok = check.check === 'load-max' ? ratio <= check.ratio : ratio >= check.ratio;
      return { result: ok ? 'done' : 'not-yet', value: null, outOf: null };
    }
    case 'hrv': {
      const position = hrvNorm(withoutTaggedNights(data.nights, data.periods), r.to, settings).position;
      return position === null ? unknown : { result: position === 'below' ? 'not-yet' : 'done', value: null, outOf: null };
    }
    case 'gap': {
      const days = sessions.filter((s) => sportGroup(s.exerciseType) === check.sport).map((s) => s.date);
      const gaps = days.slice(1).map((d, i) => daysBetween(days[i], d)).filter((g) => g > 0);
      return share(gaps.filter((g) => g >= check.days).length, gaps.length, a.missedTimes);
    }
    case 'long-done':
    case 'served': {
      const planned = (data.planned ?? []).filter((p) => p.date >= r.from && p.date <= r.to && (check.check === 'served' || p.long));
      return share(planned.filter((p) => p.done).length, planned.length, minWeeks);
    }
    case 'days':
      return perWeek((w) => check.days.every((d) => inWeek(sessions, w).some((s) => weekday(s.date) === d)));
    case 'sleep-before': {
      const nights = [...new Set(sessions.map((s) => s.date))].map((d) => nightBefore(data, d)).filter((m): m is number => m !== null);
      return share(nights.filter((m) => m >= check.minutes).length, nights.length, minWeeks, 2 / 3);
    }
    case 'sessions':
      return perWeek((w) => inWeek(sessions, w).length >= check.target);
    case 'heart-rate':
      return share(sessions.filter((s) => s.zones !== null).length, sessions.length, minWeeks);
    case 'hard-share': {
      const hard = hardShare(endurance);
      if (hard === null || endurance.length < a.minEnduranceSessions) return unknown;
      return { result: hard <= check.max ? 'done' : 'not-yet', value: Math.round(hard * 100), outOf: null };
    }
    case 'zone2': {
      if (data.hrMax === null || sessions.some((s) => s.zones) === false) return unknown;
      const activities = activitiesIn(data, r);
      return perWeek((w) => inWeek(activities, w).reduce((sum, s) => sum + (s.zones?.[1] ?? 0), 0) >= data.user.zone2TargetMinutes);
    }
    case 'intense':
      return data.hrMax === null ? unknown : perWeek((w) => inWeek(endurance, w).some((s) => intense(s, settings)));
    case 'long': {
      const n = endurance.filter((s) => s.minutes >= check.minutes).length;
      return { result: n >= check.times ? 'done' : n > 0 ? 'partly' : 'not-yet', value: n, outOf: check.times };
    }
    case 'climb-known': {
      const hikes = sessions.filter((s) => settings.watch.elevationExpectedTypes.includes(s.exerciseType));
      return share(hikes.filter((s) => elevationOf(s) !== null).length, hikes.length, 1, 1);
    }
    case 'logged': {
      const l = loggedSessions(data, r, settings);
      return share(l.logged, l.sessions);
    }
    case 'lift-often':
      return perWeek((w) => liftDays(data, check.exercise, w).length >= 2);
    case 'protein': {
      const p = proteinDays(data, r);
      if (p.days < a.minMealDays) return unknown;
      return share(p.days - p.below, p.days, 1, a.proteinDays / 7);
    }
    case 'one-rm': {
      const { kg } = bestLift(data, check.exercise, r);
      if (kg === null) return unknown;
      return { result: kg >= check.goalKg - 0.05 ? 'done' : kg > check.fromKg ? 'partly' : 'not-yet', value: kg, outOf: null };
    }
    case 'group':
      return perWeek((w) => {
        const list = inWeek(sessions, w);
        if (check.group === 'strength') return list.some((s) => isStrength(s, settings));
        if (check.group === 'endurance') return list.some((s) => isEndurance(s, settings));
        return new Set(list.map((s) => sportGroup(s.exerciseType))).size >= 2;
      });
  }
}
