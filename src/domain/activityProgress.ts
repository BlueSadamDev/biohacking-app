// Progrès par activité (lot 8, étape 1 ; F15, docs/BILANS_SPORT.md partie 2, fiche L23). Calcul pur.
// Deux informations séparées : le niveau, quand il est mesuré (1RM, allure ou montée à fréquence cardiaque égale), et la
// pratique (minutes par semaine). Faire plus n'est jamais appelé un progrès.

import { mean, nightsBetween } from './norms';
import { withoutTaggedNights } from './periods';
import {
  activitiesIn,
  elevationOf,
  isStrength,
  median,
  minutesPerWeek,
  type Range,
  type ReviewData,
  type ReviewSession,
} from './reviewData';
import { SETTINGS, type Settings } from './settings';
import { sportGroup, type SportGroup } from './sportRecovery';
import { EXERCISES, estimateOneRepMax, type Exercise } from './strength';
import { average, stableMargin, type Direction } from './trends';

export type LevelVerdict = 'up' | 'stable' | 'down' | 'insufficient';
export type PracticeVerdict = 'more' | 'less' | 'same';

export type ProgressLine = {
  /** « squat », « run », « climb », « ride »… */
  key: string;
  /** Minutes sur les deux périodes : l'activité la plus pratiquée d'abord. */
  minutes: number;
} & (
  | {
      measure: 'oneRm' | 'pace' | 'climb';
      verdict: LevelVerdict;
      /** kg, secondes par km, ou mètres par heure ; null si le verdict est « pas assez de données ». */
      before: number | null;
      after: number | null;
      /** Séances qui manquent pour comparer, dans cette période et dans celle d'avant. */
      missing: { now: number; before: number };
      /** Une seule des deux périodes est en été : la chaleur fausse la fréquence cardiaque. */
      toConfirm: boolean;
    }
  /** Minutes par semaine. */
  | { measure: 'practice'; group: SportGroup; verdict: PracticeVerdict; before: number; after: number }
);

/** Tolérance d'arrondi : 102,5 pour 100 est bien une hausse de 2,5 %. */
const EPS = 1e-9;
const levelOf = (change: number, up: number, down: number): LevelVerdict => (change >= up - EPS ? 'up' : change <= -down + EPS ? 'down' : 'stable');

/** Milieu de la période en été. */
function isHot(r: Range, settings: Settings): boolean {
  const middle = (Date.parse(r.from) + Date.parse(r.to)) / 2;
  return settings.sportReview.progress.hotMonths.includes(new Date(middle).getUTCMonth() + 1);
}

/** Meilleur 1RM et nombre de jours avec une série. */
export function bestLift(data: ReviewData, exercise: Exercise, r: Range): { kg: number | null; days: number } {
  const done = data.strength.filter((e) => e.exercise === exercise && e.date >= r.from && e.date <= r.to && !e.skipped && e.loadKg !== null && e.reps !== null);
  const values = done.map((e) => estimateOneRepMax(e.loadKg!, e.reps!));
  return { kg: values.length ? Math.max(...values) : null, days: new Set(done.map((e) => e.date)).size };
}

function liftLine(data: ReviewData, exercise: Exercise, now: Range, before: Range, minutes: number, settings: Settings): ProgressLine | null {
  const p = settings.sportReview.progress;
  const a = bestLift(data, exercise, now);
  const b = bestLift(data, exercise, before);
  if (a.days + b.days === 0) return null;
  const missing = { now: Math.max(0, p.strengthMinDays - a.days), before: Math.max(0, p.strengthMinDays - b.days) };
  const base = { key: exercise, minutes, measure: 'oneRm' as const, missing, toConfirm: false };
  if (missing.now || missing.before) return { ...base, verdict: 'insufficient', before: null, after: null };
  return { ...base, verdict: levelOf(a.kg! / b.kg! - 1, p.strengthUp, p.strengthDown), before: b.kg, after: a.kg };
}

const speedOf = (s: ReviewSession): number | null => (s.watch?.distanceM ? s.watch.distanceM / (s.minutes * 60) : null);
const climbOf = (s: ReviewSession): number | null => {
  const m = elevationOf(s);
  return m === null ? null : (m / s.minutes) * 60;
};

/** Sortie facile et plate, avec distance et fréquence cardiaque. */
function comparableRun(s: ReviewSession, settings: Settings): boolean {
  const p = settings.sportReview.progress;
  if (!p.runTypes.includes(s.exerciseType) || s.minutes < p.runMinMinutes || !s.watch?.distanceM || s.avgHr === null) return false;
  if (s.zones) {
    const total = s.zones.reduce((x, y) => x + y, 0);
    if (total > 0 && (s.zones[3] + s.zones[4]) / total >= settings.programWeek.intenseShare) return false;
  }
  return (elevationOf(s) ?? 0) / (s.watch.distanceM / 1000) < p.runMaxClimbPerKm;
}

function comparableClimb(s: ReviewSession, settings: Settings): boolean {
  const p = settings.sportReview.progress;
  return p.climbTypes.includes(s.exerciseType) && s.avgHr !== null && (elevationOf(s) ?? 0) >= p.climbMinM;
}

/**
 * Vitesse médiane des deux périodes à la même fréquence cardiaque. Au-dessus du repos, la vitesse suit à peu près les
 * battements : chaque sortie est ramenée à la fréquence cardiaque habituelle, celles qui s'en éloignent trop sont écartées.
 */
function atSameHeartRate(
  data: ReviewData,
  now: ReviewSession[],
  before: ReviewSession[],
  valueOf: (s: ReviewSession) => number | null,
  ranges: [Range, Range],
  settings: Settings,
): { now: number[]; before: number[] } {
  const p = settings.sportReview.progress;
  const all = [...now, ...before];
  const usual = median(all.map((s) => s.avgHr!));
  const nights = ranges.flatMap((r) => nightsBetween(data.nights, r.from, r.to));
  const rest = median(nights.flatMap((n) => (n.restingHr === null ? [] : [n.restingHr])));
  if (usual === null || rest === null || usual - rest < p.minHrAboveRest) return { now: [], before: [] };
  const adjusted = (list: ReviewSession[]) =>
    list
      .filter((s) => Math.abs(s.avgHr! - usual) <= p.hrBand && s.avgHr! - rest >= p.minHrAboveRest)
      .map((s) => (valueOf(s)! * (usual - rest)) / (s.avgHr! - rest));
  return { now: adjusted(now), before: adjusted(before) };
}

function outingLine(
  data: ReviewData,
  kind: 'run' | 'climb',
  now: Range,
  before: Range,
  minutes: number,
  settings: Settings,
): ProgressLine {
  const p = settings.sportReview.progress;
  const keep = (r: Range) => activitiesIn(data, r).filter((s) => (kind === 'run' ? comparableRun(s, settings) : comparableClimb(s, settings)));
  let a = keep(now);
  let b = keep(before);
  if (kind === 'climb') {
    // Même sac, à 3 kg près : un sac plus lourd ralentit sans que le niveau baisse.
    const pack = median([...a, ...b].map((s) => s.packKg ?? s.watch?.packKg ?? 0)) ?? 0;
    const close = (s: ReviewSession) => Math.abs((s.packKg ?? s.watch?.packKg ?? 0) - pack) <= p.packGapKg;
    [a, b] = [a.filter(close), b.filter(close)];
  }
  const values = atSameHeartRate(data, a, b, kind === 'run' ? speedOf : climbOf, [now, before], settings);
  const missing = { now: Math.max(0, p.minOutings - values.now.length), before: Math.max(0, p.minOutings - values.before.length) };
  const measure = kind === 'run' ? ('pace' as const) : ('climb' as const);
  const base = { key: kind, minutes, measure, missing };
  if (missing.now || missing.before) return { ...base, verdict: 'insufficient', before: null, after: null, toConfirm: false };
  const [x, y] = [median(values.now)!, median(values.before)!];
  const change = kind === 'run' ? p.runChange : p.climbChange;
  const shown = (v: number) => (kind === 'run' ? 1000 / v : v);
  return { ...base, verdict: levelOf(x / y - 1, change, change), before: shown(y), after: shown(x), toConfirm: isHot(now, settings) !== isHot(before, settings) };
}

/** Une ligne par activité pratiquée, la plus pratiquée d'abord. */
export function activityProgress(data: ReviewData, now: Range, before: Range, settings: Settings = SETTINGS): ProgressLine[] {
  const p = settings.sportReview.progress;
  const [listNow, listBefore] = [activitiesIn(data, now), activitiesIn(data, before)];
  const minutesOf = (keep: (s: ReviewSession) => boolean) =>
    [...listNow, ...listBefore].filter(keep).reduce((sum, s) => sum + s.minutes, 0);
  const lines: ProgressLine[] = [];
  const covered = new Set<SportGroup>();

  const strengthMinutes = minutesOf((s) => isStrength(s, settings));
  for (const e of EXERCISES) {
    const line = liftLine(data, e, now, before, strengthMinutes, settings);
    if (line) lines.push(line);
  }
  if (lines.length) covered.add('strength');

  const isRun = (s: ReviewSession) => p.runTypes.includes(s.exerciseType);
  // Sans aucune sortie de la montre, l'allure est inconnue : la ligne dit ce qu'il faut importer.
  if (minutesOf(isRun) >= p.practiceMinMinutes) {
    lines.push(outingLine(data, 'run', now, before, minutesOf(isRun), settings));
    covered.add('run');
  }
  // Marche et randonnée : un niveau seulement quand il y a de la montée ; en ville, la pratique suffit.
  if ([...listNow, ...listBefore].some((s) => comparableClimb(s, settings))) {
    lines.push(outingLine(data, 'climb', now, before, minutesOf((s) => p.climbTypes.includes(s.exerciseType)), settings));
    covered.add('hike').add('walk');
  }

  for (const group of new Set([...listNow, ...listBefore].map((s) => sportGroup(s.exerciseType)))) {
    if (covered.has(group)) continue;
    const of = (list: ReviewSession[]) => list.filter((s) => sportGroup(s.exerciseType) === group);
    if (minutesOf((s) => sportGroup(s.exerciseType) === group) < p.practiceMinMinutes) continue;
    const after = minutesPerWeek(data, now, of(listNow)) ?? 0;
    const prior = minutesPerWeek(data, before, of(listBefore)) ?? 0;
    const change = prior === 0 ? (after > 0 ? 1 : 0) : after / prior - 1;
    const verdict: PracticeVerdict = change >= p.practiceChange - EPS ? 'more' : change <= -p.practiceChange + EPS ? 'less' : 'same';
    lines.push({ key: group, group, minutes: minutesOf((s) => sportGroup(s.exerciseType) === group), measure: 'practice', verdict, before: prior, after });
  }
  return lines.sort((a, b) => b.minutes - a.minutes);
}

/** Forme générale : FC au repos et HRV d'une période à l'autre, jamais attribuées à un sport. */
export function generalFitness(data: ReviewData, now: Range, before: Range, settings: Settings = SETTINGS): { restingHr: Direction | null; hrv: Direction | null } {
  const nights = withoutTaggedNights(data.nights, data.periods);
  const direction = (metric: 'restingHr' | 'hrv'): Direction | null => {
    const min = settings.sportReview.progress.minNights;
    const a = average(nights, metric, now.from, now.to, min);
    const b = average(nights, metric, before.from, before.to, min);
    if (a === null || b === null) return null;
    const margin = stableMargin(metric, b, settings);
    return a - b > margin ? 'up' : a - b < -margin ? 'down' : 'stable';
  };
  return { restingHr: direction('restingHr'), hrv: direction('hrv') };
}

/** Sommeil moyen d'un intervalle (minutes), hors période ; null sans assez de nuits. */
export function averageSleep(data: ReviewData, r: Range, minNights: number): number | null {
  const values = nightsBetween(withoutTaggedNights(data.nights, data.periods), r.from, r.to).map((n) => n.asleepMinutes);
  return values.length < minNights ? null : mean(values);
}
