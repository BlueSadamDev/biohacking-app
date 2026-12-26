// Programme (lot 7, étape 3 ; F14, points 3 et 4 ; docs/PREUVES.md, fiches L20 et L22) : avis et rétroplanning d'un
// sommet, d'une course (étape 6) ou d'une charge à soulever (étape 6).
// Calculs purs. Des repères, pas une promesse : ni l'altitude, ni la technique, ni la météo ne sont jugées.
//
// Le plan est fait de semaines entières (lundi à dimanche), de lundi prochain à la veille de la date :
// - volume : départ à ma moyenne récente, au plus +10 % par semaine, une semaine sur quatre plus légère, jamais plus
//   que les heures disponibles (hors week-ends en relief) ;
// - sortie longue : au plus +20 % par rapport à la plus longue des 30 jours précédents ;
// - étapes de contrôle : tirées de ce plan, donc toujours atteignables en le suivant.

import type { CorrectedSession } from './activityCorrection';
import { addDays, dayKey, daysBetween, startOfWeek } from './dates';
import { isTaggedDay, type Period } from './periods';
import { SETTINGS, type Settings } from './settings';
import { estimateOneRepMax, EXERCISE_LABEL, type Exercise, type StrengthEntry } from './strength';

export type Relief = keyof Settings['program']['reliefWeekends'];
export type ClimbPlace = 'stairs' | 'treadmill' | 'hills';
export type Pain = 'none' | 'knee' | 'foot' | 'hip' | 'back' | 'shoulder' | 'other';

export type Goal = 'summit' | 'race' | 'strength';

/** Réponses communes à tous les objectifs. */
type CommonAnswers = {
  name: string;
  date: string;
  hours: number;
  /** Jours disponibles (0 = dimanche). */
  weekdays: number[];
  /** Jour de la sortie longue ; sans effet pour la force. */
  longDay: number;
  /** Week-end gardé pour l'endurance et la sortie longue ; montée et force en semaine. */
  weekendEndurance?: boolean;
  /** Types d'activités gardées : comptées dans le volume. */
  kept: number[];
  /** Lundis des semaines indisponibles. */
  unavailable: string[];
  pain: Pain;
  /** Pas de contre-indication, ou accord d'un médecin confirmé. La raison n'est jamais enregistrée. */
  medicalOk: boolean;
};

export type SummitAnswers = CommonAnswers & {
  goal?: 'summit';
  /** null : inconnue, traitée comme de la haute montagne. */
  altitudeM: number | null;
  days: number;
  /** Montée du plus gros jour (m). */
  climbM: number;
  guide: 'yes' | 'no' | 'undecided';
  /** Plus longue marche des 12 derniers mois (minutes). */
  longestMinutes: number | null;
  altitudeExperience: 'never' | 'once' | 'several';
  /** Crampons et piolet déjà utilisés. */
  gear: boolean;
  climbPlaces: ClimbPlace[];
  relief: Relief;
  packKg: number | null;
};

export type RaceDistance = '10k' | 'half' | 'marathon' | 'trail';
export type RaceAnswers = CommonAnswers & {
  goal: 'race';
  distance: RaceDistance;
  /** Trail seulement. */
  trailKm?: number;
  trailClimbM?: number;
  aim: 'finish' | 'easy' | 'time';
  /** Temps visé (minutes), avec `aim` « time ». */
  targetMinutes?: number;
  /** Courses par semaine, sortie longue comprise. */
  runs: number;
  /** Plus longue course des 2 derniers mois (minutes). */
  longestRunMinutes: number | null;
  /** Distance déjà courue. */
  alreadyDone: boolean;
};

export type StrengthAnswers = CommonAnswers & {
  goal: 'strength';
  exercise: Exercise;
  /** 1RM estimé aujourd'hui et visé (kg). */
  currentKg: number;
  targetKg: number;
  experience: 'new' | 'some' | 'long';
  sessions: number;
  equipment: 'gym' | 'dumbbells' | 'body';
};

export type ProgramAnswers = SummitAnswers | RaceAnswers | StrengthAnswers;
export const goalOf = (a: { goal?: Goal }): Goal => a.goal ?? 'summit';

/** Questionnaire en cours : une réponse absente n'a pas encore été donnée. */
export type ProgramDraft = Partial<Omit<SummitAnswers, 'goal'> & Omit<RaceAnswers, 'goal'> & Omit<StrengthAnswers, 'goal'>> & { goal?: Goal };

export type Baseline = {
  /** Minutes d'activité par semaine ; null : pas assez de jours. */
  weeklyMinutes: number | null;
  /** Plus longue marche des 30 derniers jours (minutes). */
  longestWalk: number | null;
  /** Types d'activités des 30 derniers jours, le plus fréquent d'abord. */
  types: number[];
  recovery?: PlanRecovery;
  /** Plus longue course des 30 derniers jours, et des 2 derniers mois (minutes). */
  longestRun?: number | null;
  longestRecentRun?: number | null;
  runsPerWeek?: number;
  strengthPerWeek?: number;
  /** 1RM estimé des dernières semaines. */
  oneRm?: Partial<Record<Exercise, number>>;
};

export type PhaseKey = 'foundation' | 'development' | 'specific' | 'maintenance' | 'taper';
export type PlanWeek = {
  monday: string;
  phase: PhaseKey;
  light: boolean;
  unavailable: boolean;
  relief: boolean;
  minutes: number;
  longMinutes: number;
  /** Volume d'une semaine normale à ce stade du plan (sans arrondi, ni allègement, ni week-end en relief). */
  level: number;
  /** Objectif force : 1RM attendu cette semaine-là (kg). */
  oneRm?: number;
};
export type PlanPhase = { key: PhaseKey; start: string; end: string; weeks: number };
export type Milestone = {
  id: string;
  phase: PhaseKey;
  kind: 'walk' | 'relief' | 'two-days' | 'run' | 'pace' | 'lift';
  /** Durée visée (par jour pour deux jours d'affilée) ; 0 pour une charge. */
  minutes: number;
  climbM: number | null;
  /** Dernier jour pour l'atteindre. */
  by: string;
  /** Course à l'allure visée : distance et secondes par kilomètre. */
  km?: number;
  paceSec?: number;
  /** Charge visée : 1RM estimé (kg). */
  exercise?: Exercise;
  kg?: number;
};
/** Jours de récupération connus par but (F13), figés au démarrage pour que les séances ne changent pas de jour. */
export type PlanRecovery = Partial<Record<SessionKind | 'longRun', number>>;
export type Plan = {
  kind: Goal;
  start: string;
  goal: string;
  weeks: PlanWeek[];
  phases: PlanPhase[];
  milestones: Milestone[];
  recovery: PlanRecovery;
  /** Organisation de mes semaines, de la plus ancienne à la plus récente : un changement vaut à partir de `from`. */
  layouts: PlanLayout[];
};
export type PlanLayout = Pick<CommonAnswers, 'weekdays' | 'longDay' | 'weekendEndurance'> & { from: string };

const minutesOf = (s: { start: number; end: number }) => (s.end - s.start) / 60_000;

export function isHighAltitude(altitudeM: number | null | undefined, settings: Settings = SETTINGS): boolean {
  return altitudeM == null || altitudeM >= settings.program.highAltitudeM;
}

/** Ce que je fais déjà : jours de période exclus du volume. */
export function programBaseline(
  sessions: readonly CorrectedSession[],
  periods: readonly Period[],
  today: string,
  settings: Settings = SETTINGS,
): Baseline {
  const p = settings.program;
  const days = Array.from({ length: p.baselineDays }, (_, i) => addDays(today, -1 - i)).filter((d) => !isTaggedDay(d, periods));
  const counted = new Set(days);
  const total = sessions.filter((s) => counted.has(dayKey(s.start))).reduce((sum, s) => sum + minutesOf(s), 0);
  const recent = sessions.filter((s) => daysBetween(dayKey(s.start), today) <= p.longSessionWindowDays);
  const walks = recent.filter((s) => p.walkTypes.includes(s.exerciseType)).map(minutesOf);
  const runs = sessions.filter((s) => p.race.types.includes(s.exerciseType));
  const longest = (list: readonly CorrectedSession[]) => (list.length ? Math.max(...list.map(minutesOf)) : null);
  const perWeek = (types: readonly number[]) =>
    days.length ? Math.round((sessions.filter((s) => counted.has(dayKey(s.start)) && types.includes(s.exerciseType)).length / days.length) * 7) : 0;
  const counts = new Map<number, number>();
  for (const s of recent) counts.set(s.exerciseType, (counts.get(s.exerciseType) ?? 0) + 1);
  return {
    weeklyMinutes: days.length >= p.minBaselineDays ? (total / days.length) * 7 : null,
    longestWalk: walks.length ? Math.max(...walks) : null,
    types: [...counts].sort((a, b) => b[1] - a[1]).map(([type]) => type),
    longestRun: longest(recent.filter((s) => runs.includes(s))),
    longestRecentRun: longest(runs),
    runsPerWeek: perWeek(p.race.types),
    strengthPerWeek: perWeek(settings.programWeek.goals.strength.full),
  };
}

/** Heures par semaine proposées : ma moyenne récente, dans les bornes du questionnaire. */
export function suggestedHours(baseline: Baseline, settings: Settings = SETTINGS): number {
  const p = settings.program;
  if (baseline.weeklyMinutes === null) return p.hoursUnknown;
  return Math.min(p.hoursMax, Math.max(p.hoursMin, Math.round(baseline.weeklyMinutes / 60)));
}

/** Lundi qui vient, ou aujourd'hui si c'est un lundi. */
export const nextMonday = (today: string): string => startOfWeek(addDays(today, 6));

/** Lundis du plan : de lundi prochain (ou aujourd'hui) à la semaine de la veille de la date. */
export function planMondays(today: string, goal: string): string[] {
  const start = nextMonday(today);
  const last = startOfWeek(addDays(goal, -1));
  const count = daysBetween(start, last) / 7 + 1;
  return count > 0 ? Array.from({ length: Math.round(count) }, (_, i) => addDays(start, 7 * i)) : [];
}

export function isValidGoalDate(today: string, goal: string, settings: Settings = SETTINGS): boolean {
  const weeks = planMondays(today, goal).length;
  return weeks >= settings.program.minWeeks && weeks <= settings.program.maxWeeks;
}

const COMMON = ['date', 'hours', 'weekdays', 'longDay', 'pain'] as const;
const OPTIONAL = ['weekendEndurance'] as const;
const REQUIRED: Record<Goal, readonly (keyof ProgramDraft)[]> = {
  summit: ['altitudeM', 'days', 'climbM', 'guide', 'longestMinutes', 'altitudeExperience', 'gear', 'climbPlaces', 'relief', 'packKg'],
  race: ['distance', 'aim', 'runs', 'longestRunMinutes', 'alreadyDone'],
  strength: ['exercise', 'currentKg', 'targetKg', 'experience', 'sessions', 'equipment'],
};

/** Réponses complètes, ou null s'il en manque une. Les réponses d'un autre objectif et les questions sautées sont sans effet. */
export function completeAnswers(d: ProgramDraft, settings: Settings = SETTINGS): ProgramAnswers | null {
  const goal = goalOf(d);
  const high = isHighAltitude(d.altitudeM, settings);
  const trail = d.distance === 'trail';
  const filled: ProgramDraft = {
    ...d,
    name: goal === 'strength' ? d.exercise && `${EXERCISE_LABEL[d.exercise]} ${String(d.targetKg).replace('.', ',')} kg` : d.name?.trim(),
    longDay: goal === 'strength' ? d.weekdays?.[0] : d.longDay,
    altitudeExperience: high ? d.altitudeExperience : 'several',
    gear: high ? d.gear : true,
    // Le temps visé n'a pas de sens sans distance plate.
    aim: trail && d.aim === 'time' ? 'easy' : d.aim,
  };
  const extra: (keyof ProgramDraft)[] = goal !== 'race' ? [] : trail ? ['trailKm', 'trailClimbM'] : filled.aim === 'time' ? ['targetMinutes'] : [];
  const required = [...COMMON, ...REQUIRED[goal], ...extra];
  if (required.some((k) => filled[k] === undefined) || !filled.name || (filled.weekdays?.length ?? 0) < 2) return null;
  if (goal === 'strength' && d.targetKg! <= d.currentKg!) return null;
  const kept = Object.fromEntries([...required, ...OPTIONAL].flatMap((k) => (filled[k] === undefined ? [] : [[k, filled[k]]])));
  return { ...kept, goal, name: filled.name, kept: d.kept ?? [], unavailable: d.unavailable ?? [], medicalOk: d.medicalOk ?? false } as ProgramAnswers;
}

/** Nombre de semaines de chaque phase, dans l'ordre. */
function phaseLengths(count: number, settings: Settings): [PhaseKey, number][] {
  const p = settings.program;
  if (count < p.minPhasedWeeks) return count > 1 ? [['maintenance', count - 1], ['taper', 1]] : [['taper', count]];
  const development = Math.round(count * p.phaseShares.development);
  const specific = Math.round(count * p.phaseShares.specific);
  const rest = count - Math.round(count * p.phaseShares.foundation) - development - specific;
  const taper = Math.min(p.taperCuts.length, Math.max(1, rest));
  // Les arrondis reviennent à la Fondation.
  return [['foundation', count - development - specific - taper], ['development', development], ['specific', specific], ['taper', taper]];
}

/** Réparties régulièrement, la dernière à la fin. */
function spread<T>(list: readonly T[], count: number): T[] {
  const n = Math.min(count, list.length);
  return Array.from({ length: n }, (_, k) => list[Math.round(((k + 1) * list.length) / n) - 1]);
}

const roundDown = (value: number, step: number) => Math.floor(value / step + 1e-6) * step;

/** Montée visée en une sortie (m). */
export function climbTargetOf(a: ProgramAnswers, settings: Settings = SETTINGS): number {
  if (a.goal === 'strength') return 0;
  if (a.goal === 'race') return a.distance === 'trail' ? (a.trailClimbM ?? 0) * settings.program.race.trailClimbShare : 0;
  return a.climbM * settings.program.climbTargetShare;
}

/** Trail : kilomètres, plus un par 100 m de montée. */
const trailUnits = (a: RaceAnswers): number => (a.trailKm ?? 0) + (a.trailClimbM ?? 0) / 100;
const distanceKm = (a: RaceAnswers, settings: Settings): number => (a.distance === 'trail' ? (a.trailKm ?? 0) : settings.program.race.distancesKm[a.distance]);

/** Allure visée (secondes par kilomètre) ; null sans temps visé. */
export function targetPace(a: ProgramAnswers, settings: Settings = SETTINGS): number | null {
  if (a.goal !== 'race' || a.aim !== 'time' || !a.targetMinutes) return null;
  return Math.round((a.targetMinutes * 60) / distanceKm(a, settings));
}

/** L'exercice visé peut être travaillé à la barre, sans douleur qui l'exclut. */
export const liftable = (a: StrengthAnswers, settings: Settings = SETTINGS): boolean => a.equipment === 'gym' && !liftHurts(a, settings);
const liftHurts = (a: StrengthAnswers, settings: Settings): boolean => settings.program.strength.painExcludes[a.exercise].includes(a.pain);

/** Montée possible pour une sortie de cette durée, jusqu'à la montée visée. */
export function climbFor(minutes: number, target: number, settings: Settings = SETTINGS, perHour: number = settings.program.climbPerHour): number {
  return roundDown(Math.min(target, (minutes / 60) * perHour), 50);
}

/** Rétroplanning, ou null si la date est trop proche ou trop lointaine. */
export function buildPlan(answers: ProgramAnswers, baseline: Baseline, today: string, settings: Settings = SETTINGS): Plan | null {
  const p = settings.program;
  if (!isValidGoalDate(today, answers.date, settings)) return null;
  const mondays = planMondays(today, answers.date);
  const phaseOf = phaseLengths(mondays.length, settings).flatMap(([key, n]) => Array<PhaseKey>(n).fill(key));

  const race = answers.goal === 'race';
  const declared = answers.goal === 'race' ? answers.longestRunMinutes : answers.goal === 'strength' ? 0 : answers.longestMinutes;
  const firstLong = (race ? baseline.longestRun : baseline.longestWalk) ?? (declared ?? 0) * p.declaredLongShare;
  const slots = mondays.map((monday, i) => ({ monday, phase: phaseOf[i] }));
  const laid = layWeeks(slots, slots, answers, {
    level:
      Math.min(capOf(answers, settings), Math.max(p.startFloorMinutes, baseline.weeklyMinutes ?? 0)) *
      (answers.pain === 'none' ? 1 : p.painStartShare),
    walks: [{ day: addDays(mondays[0], -1), minutes: Math.max(longFloor(answers, settings), firstLong) }],
    sinceLight: 0,
    relief: reliefCount(answers, settings),
  }, settings);
  const weeks = answers.goal === 'strength' && liftable(answers, settings) ? layLift(laid, answers.currentKg, answers.targetKg) : laid;

  const phases: PlanPhase[] = [];
  for (const week of weeks) {
    const last = phases[phases.length - 1];
    if (last?.key === week.phase) last.weeks += 1;
    else phases.push({ key: week.phase, start: week.monday, end: '', weeks: 1 });
  }
  phases.forEach((ph, i) => (ph.end = addDays(phases[i + 1]?.start ?? answers.date, -1)));

  return {
    kind: goalOf(answers),
    start: mondays[0],
    goal: answers.date,
    weeks,
    phases,
    milestones: buildMilestones(answers, weeks, settings),
    recovery: baseline.recovery ?? {},
    layouts: [layoutFrom(answers, mondays[0])],
  };
}

export const layoutFrom = (a: Pick<CommonAnswers, 'weekdays' | 'longDay' | 'weekendEndurance'>, from: string): PlanLayout => ({
  from,
  weekdays: a.weekdays,
  longDay: a.longDay,
  weekendEndurance: !!a.weekendEndurance,
});

const reliefCount = (a: ProgramAnswers, settings: Settings): number =>
  a.goal === 'race' || a.goal === 'strength' ? 0 : settings.program.reliefWeekends[a.relief];
const longFloor = (a: ProgramAnswers, settings: Settings): number => (a.goal === 'race' ? settings.program.race.longFloorMinutes : settings.program.longFloorMinutes);

/** Volume maximal d'une semaine : mes heures, et ce que les séances de force peuvent contenir. */
function capOf(a: ProgramAnswers, settings: Settings): number {
  const s = settings.program.strength;
  if (a.goal !== 'strength') return a.hours * 60;
  const kinds = weekSessions(a, 'development', settings);
  return kinds.includes('endurance') ? a.hours * 60 : Math.min(a.hours * 60, kinds.length * s.sessionMaxMinutes);
}

const isLoaded = (x: PlanWeek): boolean => !x.light && !x.unavailable && x.phase !== 'taper';

/** 1RM attendu semaine après semaine : même hausse à chaque semaine normale ; `maxStep` borne la hausse. */
function layLift(weeks: readonly PlanWeek[], from: number, target: number, maxStep = Infinity): PlanWeek[] {
  const step = Math.min(maxStep, Math.max(0, target - from) / Math.max(1, weeks.filter(isLoaded).length));
  let oneRm = from;
  return weeks.map((x) => {
    if (isLoaded(x)) oneRm = Math.min(Math.max(target, from), oneRm + step);
    return { ...x, oneRm };
  });
}

type Slot = { monday: string; phase: PhaseKey };
type Start = {
  /** Volume de la première semaine normale. */
  level: number;
  /** Marches récentes : la plus longue des 30 jours limite la suivante. */
  walks: readonly { day: string; minutes: number }[];
  /** Semaines depuis la dernière semaine légère. */
  sinceLight: number;
  /** Week-ends en relief à placer. */
  relief: number;
  /** La première semaine est légère, quoi qu'il arrive. */
  lightFirst?: boolean;
};

/** Volume et sortie longue de chaque semaine. `all` : tout le plan, pour situer l'allègement. */
function layWeeks(slots: readonly Slot[], all: readonly Slot[], answers: ProgramAnswers, start: Start, settings: Settings): PlanWeek[] {
  const p = settings.program;
  // 1. Semaines légères et indisponibles (une semaine indisponible repose déjà).
  let sinceLight = start.sinceLight;
  const shape = slots.map(({ monday, phase }, i) => {
    const unavailable = answers.unavailable.includes(monday);
    sinceLight = unavailable ? 0 : sinceLight + 1;
    const light = phase !== 'taper' && !unavailable && (sinceLight >= p.lightWeekEvery || (i === 0 && !!start.lightFirst));
    if (light) sinceLight = 0;
    return { monday, phase, unavailable, light };
  });
  const reliefWeeks = new Set(
    spread(
      shape.filter((x) => (x.phase === 'development' || x.phase === 'specific') && !x.light && !x.unavailable).map((x) => x.monday),
      start.relief,
    ),
  );

  // 2. Volume et sortie longue, semaine après semaine.
  const cap = capOf(answers, settings);
  const rise = 1 + (answers.goal === 'race' ? p.race.longSessionMaxRise : p.longSessionMaxRise);
  const longStep = answers.goal === 'race' ? 5 : 15;
  const longTarget = longTargetOf(answers, settings);
  const longs = [...start.walks];
  let level = Math.min(cap, start.level);
  let started = false;
  const taperWeeks = all.filter((x) => x.phase === 'taper').map((x) => x.monday);

  return shape.map((x): PlanWeek => {
    const base = { ...x, relief: reliefWeeks.has(x.monday) };
    if (x.unavailable) return { ...base, minutes: 0, longMinutes: 0, level };
    const recent = longs.filter((l) => daysBetween(l.day, x.monday) <= p.longSessionWindowDays).map((l) => l.minutes);
    const longest = Math.max(longFloor(answers, settings), ...recent);
    let minutes: number;
    if (x.phase === 'taper') minutes = level * (1 - p.taperCuts[p.taperCuts.length - taperWeeks.length + taperWeeks.indexOf(x.monday)]);
    else if (x.light) minutes = level * (1 - p.lightWeekCut);
    else {
      if (started) level = Math.min(cap, level * (1 + p.maxWeeklyVolumeRise));
      started = true;
      minutes = level;
    }
    const inTown = Math.min(minutes * p.longShareOfWeek, longTarget, longest * rise);
    const long = base.relief ? Math.min(longTarget, longest * rise) : inTown;
    longs.push({ day: addDays(x.monday, 6), minutes: long });
    // Un week-end en relief s'ajoute aux heures habituelles.
    return { ...base, minutes: roundDown(minutes + long - inTown, 5), longMinutes: roundDown(long, longStep), level };
  });
}

/** Durée visée de la plus longue sortie (minutes). */
export function longTargetOf(answers: ProgramAnswers, settings: Settings = SETTINGS): number {
  const p = settings.program;
  if (answers.goal === 'strength') return 0;
  if (answers.goal === 'race') {
    if (answers.distance !== 'trail') return p.race.longTargetMinutes[answers.distance];
    const [min, max] = p.race.trailLongMinutes;
    return Math.min(max, Math.max(min, trailUnits(answers) * p.race.trailMinutesPerUnit * p.race.trailLongShare));
  }
  return Math.min(p.longTargetMaxMinutes, Math.max(p.longTargetMinMinutes, (climbTargetOf(answers, settings) / p.climbPerHour) * 60));
}

export type Rebuild = {
  /** Volume repris, en part du niveau prévu avant `from`. */
  share?: number;
  lightFirst?: boolean;
  /** Objectif force, en cas de retard : 1RM réel, d'où repart la suite. */
  oneRm?: number;
  /** Sorties vraiment faites : la suite repart d'elles, pas de celles prévues. */
  walks: readonly { day: string; minutes: number }[];
};

/** Suite du plan recalculée à partir du lundi `from` ; date, phases et semaines passées ne changent pas. */
export function rebuildPlan(plan: Plan, answers: ProgramAnswers, from: string, change: Rebuild, settings: Settings = SETTINGS): Plan {
  const p = settings.program;
  const kept = plan.weeks.filter((x) => x.monday < from);
  const next = plan.weeks.filter((x) => x.monday >= from);
  if (next.length === 0) return plan;
  const lastRest = kept.findLastIndex((x) => x.light || x.unavailable);
  const share = change.share ?? 1;
  const last = kept.at(-1);
  // Sans baisse, la hausse prévue la semaine d'après est gardée.
  const usual = last ? last.level * (last.light || last.unavailable || share < 1 || next[0].phase === 'taper' ? 1 : 1 + p.maxWeeklyVolumeRise) : next[0].level;
  const laid = layWeeks(
      next,
      plan.weeks,
      answers,
      {
        level: (change.lightFirst && last ? last.level : usual) * share,
        walks: change.walks,
        sinceLight: share < 1 ? 0 : kept.length - 1 - lastRest,
        relief: Math.max(0, reliefCount(answers, settings) - kept.filter((x) => x.relief).length),
        lightFirst: change.lightFirst,
      },
      settings,
  );
  let future: PlanWeek[] = laid;
  if (answers.goal === 'strength' && liftable(answers, settings)) {
    const planned = last?.oneRm ?? answers.currentKg;
    const usualStep = (answers.targetKg - answers.currentKg) / Math.max(1, plan.weeks.filter(isLoaded).length);
    // En retard : même hausse que prévu, depuis ma charge réelle ; la fin peut donc viser moins.
    future = change.oneRm === undefined ? layLift(laid, planned, answers.targetKg) : layLift(laid, Math.min(change.oneRm, planned), answers.targetKg, usualStep);
  }
  const weeks = [...kept, ...future];
  const past = plan.milestones.filter((m) => m.by < from);
  const steps = buildMilestones(answers, weeks, settings).filter((m) => m.by >= from && !past.some((x) => x.id === m.id));
  return { ...plan, weeks, milestones: [...past, ...steps] };
}

/** Heures par semaine dont le plan aurait besoin au-delà de ma limite ; null si ma limite suffit. */
export function extraHours(answers: ProgramAnswers, build: (a: ProgramAnswers) => Plan | null, settings: Settings = SETTINGS): number | null {
  const p = settings.program;
  if (answers.goal === 'strength') return null;
  const forLong = longTargetOf(answers, settings) / p.longShareOfWeek / 60;
  const useful = Math.min(p.hoursMax, Math.ceil(Math.max(forLong, p.feasibility[feasibilityKey(answers, settings)].hours[0])));
  if (useful <= answers.hours) return null;
  // La hausse de 10 % par semaine ne permet pas toujours d'aller jusque-là avant la date.
  const levels = build({ ...answers, hours: useful })?.weeks.filter((x) => x.phase !== 'taper').map((x) => x.level) ?? [];
  const reached = Math.min(useful, Math.ceil(Math.max(0, ...levels) / 60 - 1e-6));
  return reached > answers.hours ? reached : null;
}

/** Une ou deux étapes mesurables par phase, sauf pendant l'entretien et l'allègement. */
function buildMilestones(answers: ProgramAnswers, weeks: readonly PlanWeek[], settings: Settings): Milestone[] {
  if (answers.goal === 'race') return raceMilestones(answers, weeks, settings);
  if (answers.goal === 'strength') return liftMilestones(answers, weeks, settings);
  const p = settings.program;
  const climbTarget = climbTargetOf(answers, settings);
  const canClimb = answers.climbPlaces.length > 0 && !excludesLegs(answers.pain, settings);
  const milestone = (week: PlanWeek, kind: Milestone['kind'], withClimb: boolean): Milestone => {
    const minutes = kind === 'two-days' ? roundDown(week.longMinutes * p.twoDaysShare, 15) : week.longMinutes;
    return {
      id: `${week.phase}-${kind}`,
      phase: week.phase,
      kind,
      minutes,
      climbM: withClimb ? climbFor(minutes, climbTarget, settings) || null : null,
      by: addDays(week.monday, 6),
    };
  };
  const loaded = (phase: PhaseKey) => weeks.filter((x) => x.phase === phase && !x.light && !x.unavailable);
  const result: Milestone[] = [];

  const foundation = loaded('foundation').at(-1);
  if (foundation) result.push(milestone(foundation, 'walk', false));

  const development = loaded('development');
  const firstRelief = development.find((x) => x.relief);
  if (firstRelief) result.push(milestone(firstRelief, 'relief', true));
  const lastDevelopment = development.at(-1);
  if (lastDevelopment && !lastDevelopment.relief) result.push(milestone(lastDevelopment, 'walk', canClimb));

  const specific = loaded('specific');
  const lastRelief = specific.filter((x) => x.relief).at(-1);
  const lastSpecific = specific.at(-1);
  if (lastRelief) {
    const twoDays = answers.days > 1 && p.reliefWeekends[answers.relief] >= p.reliefFeasibility[0];
    result.push(milestone(lastRelief, twoDays ? 'two-days' : 'relief', true));
  } else if (lastSpecific) result.push(milestone(lastSpecific, 'walk', canClimb));
  return result.sort((a, b) => a.by.localeCompare(b.by));
}

/** Dernière semaine normale de chaque phase de progression. */
const lastLoaded = (weeks: readonly PlanWeek[]): PlanWeek[] =>
  (['foundation', 'development', 'specific'] as const).flatMap((phase) => weeks.filter((x) => x.phase === phase && isLoaded(x)).slice(-1));

function raceMilestones(answers: RaceAnswers, weeks: readonly PlanWeek[], settings: Settings): Milestone[] {
  const r = settings.program.race;
  const climbTarget = climbTargetOf(answers, settings);
  const pace = targetPace(answers, settings);
  return lastLoaded(weeks).flatMap((week): Milestone[] => {
    const base = { phase: week.phase, by: addDays(week.monday, 6), climbM: null };
    const climbM = week.phase === 'foundation' ? null : climbFor(week.longMinutes, climbTarget, settings, r.trailClimbPerHour) || null;
    const long: Milestone = { ...base, id: `${week.phase}-run`, kind: 'run', minutes: week.longMinutes, climbM };
    if (week.phase !== 'specific' || pace === null) return [long];
    const km = Math.min(r.paceMaxKm, Math.round(distanceKm(answers, settings) * r.paceShare));
    return [{ ...base, id: 'specific-pace', kind: 'pace', minutes: Math.round((km * pace) / 60), km, paceSec: pace }, long];
  });
}

function liftMilestones(answers: StrengthAnswers, weeks: readonly PlanWeek[], settings: Settings): Milestone[] {
  const { stepKg } = settings.program.strength;
  return lastLoaded(weeks).flatMap((week): Milestone[] =>
    week.oneRm === undefined
      ? []
      : [{ id: `${week.phase}-lift`, phase: week.phase, kind: 'lift', minutes: 0, climbM: null, by: addDays(week.monday, 6), exercise: answers.exercise,
          // La dernière étape vise la charge demandée, même hors des pas de 2,5 kg.
          kg: week.oneRm >= answers.targetKg - 0.01 ? answers.targetKg : roundDown(week.oneRm, stepKg) }],
  );
}

/** Types qui comptent comme sortie longue pour cet objectif. */
export const longTypesOf = (goal: Goal, settings: Settings = SETTINGS): readonly number[] =>
  goal === 'race' ? settings.program.race.types : settings.program.walkTypes;

export type MilestoneState = 'done' | 'todo' | 'missed' | 'no-climb' | 'no-distance';

/** État d'une étape d'après mes marches depuis le début de sa phase. « no-climb » : durée atteinte, montée inconnue. */
export function milestoneState(
  m: Milestone,
  phaseStart: string,
  sessions: readonly CorrectedSession[],
  today: string,
  /** Séries saisies, pour une charge à atteindre. */
  strength: readonly StrengthEntry[] = [],
  settings: Settings = SETTINGS,
): MilestoneState {
  const p = settings.program;
  const waiting = today > m.by ? 'missed' : 'todo';
  if (m.kind === 'lift') {
    return bestOneRm(strength, m.exercise!, phaseStart, m.by) >= (m.kg ?? 0) * p.strength.milestoneShare ? 'done' : waiting;
  }
  if (m.kind === 'pace') return paceState(m, phaseStart, sessions, waiting, settings);
  const types = m.kind === 'run' ? p.race.types : m.kind === 'walk' ? p.walkTypes : p.reliefTypes;
  const longEnough = sessions.filter((s) => {
    const day = dayKey(s.start);
    return day >= phaseStart && day <= m.by && types.includes(s.exerciseType) && minutesOf(s) >= m.minutes * p.milestoneShare;
  });
  const reached = (list: readonly CorrectedSession[]) => {
    if (m.kind !== 'two-days') return list.length > 0;
    const days = new Set(list.map((s) => dayKey(s.start)));
    return [...days].some((d) => days.has(addDays(d, 1)));
  };
  const target = (m.climbM ?? 0) * p.milestoneShare;
  if (reached(longEnough.filter((s) => m.climbM === null || (s.elevationM ?? 0) >= target))) return 'done';
  if (reached(longEnough.filter((s) => s.elevationM === undefined || s.elevationM >= target))) return 'no-climb';
  return waiting;
}

/** Meilleur 1RM estimé d'un exercice entre deux jours ; 0 sans série. */
export function bestOneRm(entries: readonly StrengthEntry[], exercise: Exercise, from: string, to: string): number {
  return Math.max(
    0,
    ...entries
      .filter((e) => e.exercise === exercise && e.date >= from && e.date <= to && !e.skipped && e.loadKg !== null && e.reps !== null)
      .map((e) => estimateOneRepMax(e.loadKg!, e.reps!)),
  );
}

/** « no-distance » : course assez longue pour compter, sans fichier de la montre. */
function paceState(m: Milestone, phaseStart: string, sessions: readonly CorrectedSession[], waiting: 'missed' | 'todo', settings: Settings): MilestoneState {
  const p = settings.program;
  const runs = sessions.filter((s) => dayKey(s.start) >= phaseStart && dayKey(s.start) <= m.by && p.race.types.includes(s.exerciseType));
  const meters = (m.km ?? 0) * 1000 * p.milestoneShare;
  const limit = (m.paceSec ?? 0) * p.race.paceTolerance;
  const fast = runs.some((s) => {
    const distance = s.watch?.distanceM ?? 0;
    return distance >= meters && ((s.end - s.start) / 1000 / distance) * 1000 <= limit;
  });
  if (fast) return 'done';
  return runs.some((s) => s.watch?.distanceM == null && minutesOf(s) >= m.minutes * p.milestoneShare) ? 'no-distance' : waiting;
}

export type Limit = 'weeks' | 'hours' | 'relief' | 'pain' | 'first' | 'gain' | 'equipment';
export type Feasibility = { verdict: 'realistic' | 'tight' | 'unlikely'; limits: Limit[] };

function feasibilityKey(a: ProgramAnswers, settings: Settings): keyof Settings['program']['feasibility'] {
  if (a.goal === 'strength') return 'strength';
  if (a.goal !== 'race') return 'summit';
  if (a.distance === 'trail') return trailUnits(a) >= settings.program.race.trailLongUnits ? 'long' : 'half';
  return a.distance === 'marathon' ? 'long' : a.distance;
}

/** Avis : le critère le plus faible l'emporte ; `limits` dit lesquels. */
export function feasibility(answers: ProgramAnswers, weeks: number, settings: Settings = SETTINGS): Feasibility {
  const p = settings.program;
  const f = p.feasibility[feasibilityKey(answers, settings)];
  const levels: [Limit, number][] = [
    ['weeks', rank(weeks, f.weeks)],
    ['hours', rank(answers.hours, f.hours)],
  ];
  if (answers.goal === 'race') {
    levels.push(['pain', excludesLegs(answers.pain, settings) ? 1 : 0]);
    // Une première fois : viser un temps en plus de la distance laisse peu de marge.
    levels.push(['first', !answers.alreadyDone && answers.aim === 'time' ? 1 : 0]);
  } else if (answers.goal === 'strength') {
    const share = answers.experience === 'long' ? p.strength.experiencedShare : 1;
    const rise = answers.targetKg / answers.currentKg - 1;
    const [good, enough] = p.strength.gain.map((g) => g * share);
    levels.push(['gain', rise <= good + 1e-9 ? 0 : rise <= enough + 1e-9 ? 1 : 2]);
    levels.push(['equipment', { gym: 0, dumbbells: 1, body: 2 }[answers.equipment]]);
    levels.push(['pain', liftHurts(answers, settings) ? 2 : 0]);
  } else levels.push(['relief', rank(p.reliefWeekends[answers.relief], p.reliefFeasibility)]);
  const worst = Math.max(...levels.map(([, l]) => l));
  return {
    verdict: (['realistic', 'tight', 'unlikely'] as const)[worst],
    limits: worst === 0 ? [] : levels.filter(([, l]) => l === worst).map(([key]) => key),
  };
}

const rank = (value: number, [good, enough]: readonly number[]) => (value >= good ? 0 : value >= enough ? 1 : 2);

function excludesLegs(pain: Pain, settings: Settings): boolean {
  return settings.program.legPain.includes(pain);
}

export type SessionKind = 'endurance' | 'climb' | 'legs' | 'long' | 'run' | 'intensity' | 'strength';
/** Séances douces : elles peuvent se suivre. */
export const isEasyKind = (kind: SessionKind): boolean => kind === 'endurance' || kind === 'run';

/** Séances d'une semaine normale hors sortie longue, de la plus à la moins importante : une par jour disponible, 5 au plus. */
export function sessionPriorities(answers: ProgramAnswers, phase: PhaseKey, settings: Settings = SETTINGS): SessionKind[] {
  const p = settings.program;
  const days = Math.min(answers.weekdays.length, 5);
  const noLegs = excludesLegs(answers.pain, settings);
  if (answers.goal === 'strength') {
    const count = Math.min(answers.sessions, days);
    return [...Array<SessionKind>(count).fill('strength'), ...Array<SessionKind>(Math.min(p.strength.enduranceMax, days - count)).fill('endurance')];
  }
  const others = Math.max(1, days - 1);
  let kinds: SessionKind[];
  if (answers.goal === 'race') {
    const runs = Math.max(1, Math.min(answers.runs, days) - 1);
    const phases: PhaseKey[] = answers.aim === 'time' ? ['development', 'specific', 'taper'] : answers.aim === 'easy' ? ['specific', 'taper'] : [];
    const intense = !noLegs && runs + 1 >= p.race.intensityMinRuns && phases.includes(phase);
    kinds = Array<SessionKind>(runs).fill('run');
    if (intense) kinds[1] = 'intensity';
    if (!noLegs) kinds.push('legs');
  } else {
    const climb = answers.climbPlaces.length > 0 && !noLegs;
    kinds = ['endurance', ...(climb ? (['climb'] as const) : []), ...(noLegs ? [] : (['legs'] as const))];
  }
  while (kinds.length < others) kinds.push('endurance');
  return kinds.slice(0, others);
}

/** Séances d'une semaine normale, par but ; la sortie longue en dernier. */
export function weekSessions(answers: ProgramAnswers, phase: PhaseKey = 'development', settings: Settings = SETTINGS): SessionKind[] {
  const order: SessionKind[] = ['strength', 'run', 'intensity', 'endurance', 'climb', 'legs'];
  const kinds = sessionPriorities(answers, phase, settings).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return answers.goal === 'strength' ? kinds : [...kinds, 'long'];
}

export type PrepItem = 'guide' | 'choose-guide' | 'hut' | 'gear' | 'acclimatization' | 'altitude-night' | 'doctor' | 'entry' | 'shoes' | 'fuel' | 'safety';

/** « À préparer » : ce qu'Aube rappelle sans pouvoir le vérifier. */
export function prepItems(answers: ProgramAnswers, settings: Settings = SETTINGS): PrepItem[] {
  if (answers.goal === 'strength') return answers.equipment === 'gym' ? ['safety', 'doctor'] : ['doctor'];
  if (answers.goal === 'race') return ['entry', 'shoes', ...(feasibilityKey(answers, settings) === 'long' ? (['fuel'] as const) : []), 'doctor'];
  const high = isHighAltitude(answers.altitudeM, settings);
  const items: [PrepItem, boolean][] = [
    ['guide', answers.guide === 'yes'],
    ['choose-guide', answers.guide === 'undecided'],
    ['hut', answers.days > 1],
    ['gear', high && !answers.gear],
    ['altitude-night', high && answers.altitudeExperience !== 'several'],
    ['acclimatization', high],
    ['doctor', true],
  ];
  return items.filter(([, on]) => on).map(([item]) => item);
}

export type ProgramNow =
  | { state: 'before'; days: number }
  | { state: 'running'; week: PlanWeek; index: number; days: number }
  | { state: 'goal-day' }
  | { state: 'over' };

/** Où en est le programme aujourd'hui. */
export function programNow(plan: Plan, today: string): ProgramNow {
  const days = daysBetween(today, plan.goal);
  if (days < 0) return { state: 'over' };
  if (days === 0) return { state: 'goal-day' };
  if (today < plan.start) return { state: 'before', days };
  const index = plan.weeks.findIndex((x) => x.monday === startOfWeek(today));
  return { state: 'running', week: plan.weeks[index], index, days };
}
