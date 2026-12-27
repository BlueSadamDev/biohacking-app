// Bilans sportifs du mois, du trimestre et de l'année (lot 8, étape 1 ; F15, docs/BILANS_SPORT.md). Calcul pur.
// Écrits par l'app, jamais par le modèle, à la première ouverture de l'onglet Coach à partir du 1er, puis gardés.
// Les actions suivies sont celles du bilan du mois ; le trimestre et l'année reprennent ce qui revient le plus souvent.

import { backgroundChanges } from './backgroundChanges';
import { backgroundLines } from './texts/background';
import { activityProgress, averageSleep, bestLift, generalFitness, type ProgressLine } from './activityProgress';
import { addDays, startOfWeek } from './dates';
import { mean, nightsBetween } from './norms';
import { taggedDaysBetween, withoutTaggedNights } from './periods';
import {
  activitiesIn,
  elevationOf,
  followedDays,
  isEndurance,
  isStrength,
  loadRatioOn,
  minutesPerWeek,
  sessionsIn,
  totalMinutes,
  type Range,
  type ReviewData,
} from './reviewData';
import { SETTINGS, type Settings } from './settings';
import { checkAction, findImprovements, ruleKey, type ActionResult, type ActionRule, type Check, type Finding, type Outcome, type Topic } from './sportActions';
import { EXERCISES } from './strength';
import {
  highlightRows,
  headlineText,
  improvementText,
  outcomeText,
  partialText,
  priorityFinding,
  progressRow,
  REVIEW,
  totalsText,
  type ImprovementText,
  type ReviewRow,
} from './texts/sportReview';
import { hasWorkZone, type WorkZone } from './workZone';

export type ReviewKind = 'month' | 'quarter' | 'year';
/** Du plus long au plus court : ordre d'affichage quand plusieurs bilans arrivent le même jour. */
export const REVIEW_KINDS: readonly ReviewKind[] = ['year', 'quarter', 'month'];

const pad = (n: number) => String(n).padStart(2, '0');
const monthsOf: Record<ReviewKind, number> = { month: 1, quarter: 3, year: 12 };

/** Période du même type qui commence `shift` périodes après celle qui contient `day`. */
export function periodAt(kind: ReviewKind, day: string, shift = 0): Range {
  const [y, m] = day.split('-').map(Number);
  const size = monthsOf[kind];
  const first = Math.floor((m - 1) / size) * size + shift * size;
  const key = (month: number) => `${y + Math.floor(month / 12)}-${pad((((month % 12) + 12) % 12) + 1)}-01`;
  return { from: key(first), to: addDays(key(first + size), -1) };
}

export const sportReviewId = (kind: ReviewKind, r: Range): string => `${kind}-${r.from}`;

/** Dernière période finie de chaque type, du mois à l'année : le suivi des actions passe par le mois. */
export function lastPeriods(today: string): { kind: ReviewKind; period: Range }[] {
  return [...REVIEW_KINDS].reverse().map((kind) => ({ kind, period: periodAt(kind, today, -1) }));
}

/** Action d'un bilan du mois, avec son résultat une fois vérifiée. */
export type TrackedAction = {
  id: string;
  reviewId: string;
  topic: Topic;
  rule: ActionRule;
  check: Check;
  start: string;
  end: string;
  /** 2 : proposée une deuxième fois. */
  attempt: number;
  outcome: Outcome | null;
  /** Bilan qui l'a vérifiée. */
  checkedBy: string | null;
};

export type ReviewContent = {
  /** Trop peu de jours suivis : des comptes, sans conclusion. */
  partial: boolean;
  headline: string;
  totals: string;
  /** Ce qui empêche une conclusion ou une comparaison ; vide sinon. */
  notes: string[];
  previousActions: ReviewRow[];
  comparedTo: string | null;
  progress: ReviewRow[];
  fitness: string | null;
  highlightsTitle: string | null;
  highlights: ReviewRow[];
  balance: string | null;
  worked: string[];
  improve: ImprovementText[];
  actionsSummary: string | null;
  figures: { label: string; value: string }[];
  /** Changements de fond (mois seulement) ; absent des bilans écrits avant cet ajout. */
  background?: string[];
};

export type SportReview = { id: string; kind: ReviewKind; period: Range; content: ReviewContent; createdMs: number; readMs: number | null };

/** Semaines entières (lundi à dimanche) d'une période, sans celles qui ne peuvent pas être jugées. */
function weeksInside(data: ReviewData, r: Range, settings: Settings): Range[] {
  const weeks: Range[] = [];
  let from = startOfWeek(addDays(r.from, 6));
  for (; addDays(from, 6) <= r.to; from = addDays(from, 7)) weeks.push({ from, to: addDays(from, 6) });
  return weeks.filter((w) => data.historyStart !== null && w.from >= data.historyStart && taggedDaysBetween(w.from, w.to, data.periods) < settings.sportReview.taggedDaysPerWeek);
}

const months = (r: Range): Range[] => {
  const list: Range[] = [];
  for (let m = periodAt('month', r.from); m.from <= r.to; m = periodAt('month', m.from, 1)) list.push(m);
  return list;
};

/** Période de comparaison ; pour une première année, son premier et son dernier trimestre. */
function comparison(data: ReviewData, kind: ReviewKind, period: Range, settings: Settings): { now: Range; before: Range; quarters: boolean } | null {
  const { minDays } = settings.sportReview;
  const before = periodAt(kind, period.from, -1);
  if (followedDays(data, before) >= minDays[kind]) return { now: period, before, quarters: false };
  if (kind !== 'year') return null;
  const [first, last] = [periodAt('quarter', period.from), periodAt('quarter', period.to)];
  return followedDays(data, first) >= minDays.quarter && followedDays(data, last) >= minDays.quarter ? { now: last, before: first, quarters: true } : null;
}

function workedPoints(data: ReviewData, period: Range, weeks: Range[], settings: Settings): string[] {
  const points: string[] = [];
  const { goalShare, minMealDays, proteinDays } = settings.sportReview.actions;
  const counted = (ok: (w: Range) => boolean) => weeks.filter(ok).length;
  const mostly = (n: number) => weeks.length >= settings.sportReview.minWeeks && n / weeks.length >= goalShare;
  const target = data.user.sessionsPerWeek;
  const reached = counted((w) => sessionsIn(data, w).length >= target);
  if (target > 0 && mostly(reached)) points.push(REVIEW.workedSessions(target, reached, weeks.length));
  if (data.hrMax !== null && data.user.zone2TargetMinutes > 0) {
    const n = counted((w) => activitiesIn(data, w).reduce((sum, s) => sum + (s.zones?.[1] ?? 0), 0) >= data.user.zone2TargetMinutes);
    if (mostly(n)) points.push(REVIEW.workedZone2(n, weeks.length));
  }
  const sleep = averageSleep(data, period, settings.sportReview.minDays.month);
  if (sleep !== null && sleep >= data.user.sleepNeedMinutes) points.push(REVIEW.workedSleep(sleep));
  const days = nutritionDays(data, period);
  const above = days.filter((d) => d.proteinG >= d.target).length;
  if (days.length >= minMealDays && above / days.length >= proteinDays / 7) points.push(REVIEW.workedProtein(Math.round((above / days.length) * 7)));
  const ratio = loadRatioOn(data, period.to, settings);
  if (ratio !== null && ratio >= settings.load.underMax && ratio <= settings.load.balancedMax) points.push(REVIEW.workedLoad);
  return points.slice(0, 2);
}

function nutritionDays(data: ReviewData, r: Range): { proteinG: number; target: number }[] {
  return [...data.nutrition.values()].flatMap((d) => {
    const target = data.proteinTarget(d.date);
    return d.date >= r.from && d.date <= r.to && d.proteinG !== null && target !== null ? [{ proteinG: d.proteinG, target }] : [];
  });
}

export function figures(data: ReviewData, period: Range, settings: Settings): { label: string; value: string }[] {
  const activities = activitiesIn(data, period);
  const nights = nightsBetween(withoutTaggedNights(data.nights, data.periods), period.from, period.to);
  const avg = (values: (number | null)[]) => mean(values.filter((v): v is number => v !== null));
  const ln = avg(nights.map((n) => n.lnRmssd));
  const climbs = activities.map(elevationOf).filter((v): v is number => v !== null);
  const meals = nutritionDays(data, period);
  return REVIEW.figures({
    activeMinutesPerWeek: minutesPerWeek(data, period, activities),
    zone2PerWeek: activities.some((s) => s.zones) ? minutesPerWeek(data, period, activities.map((s) => ({ ...s, minutes: s.zones?.[1] ?? 0 }))) : null,
    climbM: climbs.length ? climbs.reduce((a, b) => a + b, 0) : null,
    sleep: averageSleep(data, period, settings.sportReview.progress.minNights),
    restingHr: avg(nights.map((n) => n.restingHr)),
    hrvMs: ln === null ? null : Math.exp(ln),
    proteinDays: meals.length ? { reached: meals.filter((d) => d.proteinG >= d.target).length, days: meals.length } : null,
    followed: followedDays(data, period),
    tagged: taggedDaysBetween(period.from, period.to, data.periods),
  });
}

/** Records de la période, puis mois le plus et le moins actif. */
function highlights(data: ReviewData, period: Range, settings: Settings): ReviewRow[] {
  const inside = data.sessions.filter((s) => !s.daily && s.date >= period.from && s.date <= period.to);
  const p = settings.sportReview.progress;
  const top = <T>(list: T[], value: (x: T) => number): T | null => (list.length ? list.reduce((a, b) => (value(b) > value(a) ? b : a)) : null);
  const run = top(inside.filter((s) => p.runTypes.includes(s.exerciseType)), (s) => s.minutes);
  const hike = top(inside.filter((s) => p.climbTypes.includes(s.exerciseType) && s.minutes >= settings.load.sessionMinMinutes), (s) => s.minutes);
  const climb = top(inside.filter((s) => (elevationOf(s) ?? 0) >= p.climbMinM), (s) => elevationOf(s)!);
  const lifts = EXERCISES.flatMap((exercise) => {
    const { kg } = bestLift(data, exercise, period);
    if (kg === null) return [];
    const month = months(period).find((m) => bestLift(data, exercise, m).kg === kg)!;
    return [{ exercise, kg, date: month.from }];
  });
  const active = months(period)
    .filter((m) => followedDays(data, m) >= settings.sportReview.minDays.month)
    .map((m) => ({ date: m.from, minutes: minutesPerWeek(data, m, sessionsIn(data, m)) ?? 0 }));
  const most = top(active, (m) => m.minutes);
  const least = top(active, (m) => -m.minutes);
  return highlightRows({
    lifts,
    run: run && { date: run.date, minutes: run.minutes },
    hike: hike && { date: hike.date, minutes: hike.minutes },
    climb: climb && { date: climb.date, meters: elevationOf(climb)! },
    active: active.length >= 3 && most && least && most !== least ? { most, least } : null,
  });
}

function balance(data: ReviewData, period: Range, settings: Settings): string | null {
  const sessions = sessionsIn(data, period);
  const total = totalMinutes(sessions);
  if (total === 0) return null;
  const strength = totalMinutes(sessions.filter((s) => isStrength(s, settings))) / total;
  const endurance = totalMinutes(sessions.filter((s) => !isStrength(s, settings) && isEndurance(s, settings))) / total;
  return REVIEW.balance(endurance, strength);
}

/** Nombre de séances du haut, du bas et complètes (lot 9) ; aucun jugement, rien sous le minimum noté. */
function zoneBalance(data: ReviewData, period: Range, settings: Settings): string | null {
  const zones = activitiesIn(data, period).flatMap((s) => (s.workZone && hasWorkZone(s.exerciseType, settings) ? [s.workZone] : []));
  if (zones.length < settings.workZone.reviewMinSessions) return null;
  const count = (zone: WorkZone) => zones.filter((z) => z === zone).length;
  return REVIEW.zoneBalance(count('upper'), count('lower'), count('full'));
}

/** Actions du trimestre ou de l'année : encore vraies à la fin, celles qui reviennent le plus de mois d'abord. */
function priorities(data: ReviewData, period: Range, progress: ProgressLine[], skip: (key: string) => boolean, settings: Settings): { finding: Finding; months: number; of: number }[] {
  const ends = months(period).filter((m) => followedDays(data, m) >= settings.sportReview.minDays.month);
  const topics = ends.map((m) => new Set(findImprovements(data, m.to, progress, skip, settings).map((f) => f.topic)));
  return findImprovements(data, period.to, progress, skip, settings)
    .map((finding) => ({ finding, months: topics.filter((t) => t.has(finding.topic)).length, of: ends.length }))
    .sort((a, b) => b.months - a.months);
}

type ResultOf = (t: TrackedAction) => ActionResult | null;
const lastTry = (tracked: readonly TrackedAction[], key: string, resultOf: ResultOf) =>
  tracked.filter((t) => ruleKey(t.rule) === key && resultOf(t) !== null).sort((x, y) => y.start.localeCompare(x.start))[0];

/** Lignes manquées deux fois il y a peu : la suivante du tableau est proposée. */
export function givenUp(tracked: readonly TrackedAction[], today: string, settings: Settings, resultOf: ResultOf = (t) => t.outcome?.result ?? null): (key: string) => boolean {
  const { maxAttempts, skipDays } = settings.sportReview.actions;
  return (key) => {
    const last = lastTry(tracked, key, resultOf);
    return !!last && resultOf(last) === 'not-yet' && last.attempt >= maxAttempts && last.end >= addDays(today, -skipDays);
  };
}

function monthBackground(data: ReviewData, to: string, settings: Settings): string[] {
  const background = backgroundChanges(data.nights, to, data.periods, settings);
  return background.ready ? backgroundLines(background) : [];
}

export type BuiltReview = { content: ReviewContent; actions: TrackedAction[]; checked: { id: string; outcome: Outcome }[] };

/** Rédige un bilan. `tracked` : toutes les actions déjà suivies ; `startDay` : premier jour des nouvelles actions. */
export function buildReview(
  data: ReviewData,
  kind: ReviewKind,
  period: Range,
  today: string,
  tracked: readonly TrackedAction[],
  startDay: string = today,
  settings: Settings = SETTINGS,
): BuiltReview {
  const { minDays, actions: a } = settings.sportReview;
  const id = sportReviewId(kind, period);
  const followed = followedDays(data, period);
  const partial = followed < minDays[kind];
  const compared = partial ? null : comparison(data, kind, period, settings);
  const progress = compared ? activityProgress(data, compared.now, compared.before, settings) : [];
  const weeks = weeksInside(data, period, settings);
  const sessions = sessionsIn(data, period);

  // 1. Actions précédentes : vérifiées une fois leur durée écoulée.
  const others = tracked.filter((t) => t.reviewId !== id);
  const open = kind === 'month' ? others.filter((t) => (t.outcome === null || t.checkedBy === id) && t.start < today) : [];
  const followedUp = open.map((action) => ({
    action,
    outcome: action.end < today ? checkAction(data, action.check, { from: action.start, to: action.end }, settings) : null,
  }));
  const checked = followedUp.flatMap((f) => (f.outcome ? [{ id: f.action.id, outcome: f.outcome }] : []));
  const resultOf = (t: TrackedAction): ActionResult | null => (checked.find((c) => c.id === t.id)?.outcome ?? t.outcome)?.result ?? null;
  const skip = givenUp(others, today, settings, resultOf);

  // 2. À améliorer : deux actions au plus, celles encore en cours comprises.
  let improve: ImprovementText[] = [];
  let actions: TrackedAction[] = [];
  if (!partial && kind === 'month') {
    const running = followedUp.filter((f) => f.outcome === null).map((f) => f.action);
    const chosen = findImprovements(data, period.to, progress, skip, settings)
      .filter((f) => !running.some((t) => t.topic === f.topic))
      .slice(0, Math.max(0, a.max - running.length));
    improve = chosen.map((f) => improvementText(f.rule, f.check));
    actions = chosen.map((f) => {
      const last = lastTry(others, ruleKey(f.rule), resultOf);
      return {
        id: `${id}-${f.topic}`,
        reviewId: id,
        topic: f.topic,
        rule: f.rule,
        check: f.check,
        start: startDay,
        end: addDays(startDay, f.days - 1),
        attempt: last && resultOf(last) === 'not-yet' && last.attempt < a.maxAttempts ? last.attempt + 1 : 1,
        outcome: null,
        checkedBy: null,
      };
    });
  } else if (!partial) {
    improve = priorities(data, period, progress, skip, settings)
      .slice(0, a.max)
      .map((p) => {
        const text = improvementText(p.finding.rule, p.finding.check);
        return { ...text, finding: priorityFinding(text.finding, p.months, p.of) };
      });
  }

  const before = compared && !compared.quarters ? compared.before : null;
  const perWeek = (r: Range) => minutesPerWeek(data, r, sessionsIn(data, r));
  const [now, prior] = [perWeek(period), before && perWeek(before)];
  const reached = weeks.filter((w) => sessionsIn(data, w).length >= data.user.sessionsPerWeek).length;
  const finished = tracked.filter((t) => t.outcome && t.outcome.result !== 'unknown' && t.end >= period.from && t.end <= addDays(period.to, 1));
  const fitness = compared ? generalFitness(data, compared.now, compared.before, settings) : null;
  const long = kind !== 'month';
  return {
    actions,
    checked,
    content: {
      partial,
      headline: headlineText(kind, {
        partial,
        sessions: sessions.length,
        minutes: totalMinutes(sessions),
        change: now !== null && prior ? now / prior - 1 : null,
        regular: weeks.length >= settings.sportReview.minWeeks ? reached / weeks.length >= a.goalShare : null,
        progress,
      }),
      totals: totalsText(
        kind,
        { sessions: sessions.length, minutes: totalMinutes(sessions) },
        before && { from: before.from, sessions: sessionsIn(data, before).length, minutes: totalMinutes(sessionsIn(data, before)) },
      ),
      notes: partialText(kind, period, { followed, required: minDays[kind], partial, compared: compared !== null, beforeDays: followedDays(data, periodAt(kind, period.from, -1)) }),
      previousActions: followedUp.map((f) => outcomeText(f.action.rule, f.action.check, f.outcome, f.action.end)),
      comparedTo: compared && progress.length ? REVIEW.comparedTo(kind, compared.before, compared.quarters) : null,
      progress: progress.map(progressRow),
      fitness: fitness && REVIEW.fitness(fitness),
      highlightsTitle: long ? REVIEW.highlightsTitle(kind) : null,
      highlights: long ? highlights(data, period, settings) : [],
      balance: [long ? balance(data, period, settings) : null, zoneBalance(data, period, settings)].filter(Boolean).join(' ') || null,
      worked: partial ? [] : workedPoints(data, period, weeks, settings),
      improve,
      actionsSummary: long && finished.length ? REVIEW.actionsSummary(finished.filter((t) => t.outcome!.result === 'done').length, finished.length) : null,
      figures: figures(data, period, settings),
      // Changements de fond : au dernier jour du mois, seulement quand la comparaison est possible.
      background: kind === 'month' ? monthBackground(data, period.to, settings) : [],
    },
  };
}
