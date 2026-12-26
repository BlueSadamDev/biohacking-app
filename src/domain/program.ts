// Programme (lot 7, étape 3 ; F14, points 3 et 4 ; docs/PREUVES.md, fiche L20) : avis et rétroplanning d'un sommet.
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

export type Relief = keyof Settings['program']['reliefWeekends'];
export type ClimbPlace = 'stairs' | 'treadmill' | 'hills';
export type Pain = 'none' | 'knee' | 'foot' | 'hip' | 'back' | 'shoulder' | 'other';

export type SummitAnswers = {
  name: string;
  date: string;
  /** null : inconnue, traitée comme de la haute montagne. */
  altitudeM: number | null;
  days: number;
  /** Montée du plus gros jour (m). */
  climbM: number;
  hours: number;
  /** Jours disponibles (0 = dimanche). */
  weekdays: number[];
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

/** Questionnaire en cours : une réponse absente n'a pas encore été donnée. */
export type SummitDraft = Partial<SummitAnswers>;

export type Baseline = {
  /** Minutes d'activité par semaine ; null : pas assez de jours. */
  weeklyMinutes: number | null;
  /** Plus longue marche des 30 derniers jours (minutes). */
  longestWalk: number | null;
  /** Types d'activités des 30 derniers jours, le plus fréquent d'abord. */
  types: number[];
  recovery?: PlanRecovery;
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
};
export type PlanPhase = { key: PhaseKey; start: string; end: string; weeks: number };
export type Milestone = {
  id: string;
  phase: PhaseKey;
  kind: 'walk' | 'relief' | 'two-days';
  /** Durée visée (par jour pour deux jours d'affilée). */
  minutes: number;
  climbM: number | null;
  /** Dernier jour pour l'atteindre. */
  by: string;
};
/** Jours de récupération connus par but (F13), figés au démarrage pour que les séances ne changent pas de jour. */
export type PlanRecovery = Partial<Record<SessionKind, number>>;
export type Plan = {
  start: string;
  goal: string;
  weeks: PlanWeek[];
  phases: PlanPhase[];
  milestones: Milestone[];
  recovery: PlanRecovery;
  /** Organisation de mes semaines, de la plus ancienne à la plus récente : un changement vaut à partir de `from`. */
  layouts: PlanLayout[];
};
export type PlanLayout = Pick<SummitAnswers, 'weekdays' | 'longDay' | 'weekendEndurance'> & { from: string };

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
  const counts = new Map<number, number>();
  for (const s of recent) counts.set(s.exerciseType, (counts.get(s.exerciseType) ?? 0) + 1);
  return {
    weeklyMinutes: days.length >= p.minBaselineDays ? (total / days.length) * 7 : null,
    longestWalk: walks.length ? Math.max(...walks) : null,
    types: [...counts].sort((a, b) => b[1] - a[1]).map(([type]) => type),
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

/** Réponses complètes, ou null s'il en manque une. Les questions sautées (sommet peu élevé) sont sans effet. */
export function completeAnswers(d: SummitDraft, settings: Settings = SETTINGS): SummitAnswers | null {
  const high = isHighAltitude(d.altitudeM, settings);
  const full: SummitDraft = {
    ...d,
    name: d.name?.trim(),
    kept: d.kept ?? [],
    unavailable: d.unavailable ?? [],
    medicalOk: d.medicalOk ?? false,
    altitudeExperience: high ? d.altitudeExperience : 'several',
    gear: high ? d.gear : true,
  };
  const required: (keyof SummitAnswers)[] = [
    'name', 'date', 'altitudeM', 'days', 'climbM', 'hours', 'weekdays', 'longDay', 'pain', 'guide', 'longestMinutes',
    'altitudeExperience', 'gear', 'climbPlaces', 'relief', 'packKg',
  ];
  if (required.some((k) => full[k] === undefined) || !full.name || (full.weekdays?.length ?? 0) < 2) return null;
  return full as SummitAnswers;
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
export const climbTargetOf = (answers: SummitAnswers, settings: Settings = SETTINGS): number =>
  answers.climbM * settings.program.climbTargetShare;

/** Montée possible pour une sortie de cette durée, jusqu'à la montée visée. */
export function climbFor(minutes: number, target: number, settings: Settings = SETTINGS): number {
  return roundDown(Math.min(target, (minutes / 60) * settings.program.climbPerHour), 50);
}

/** Rétroplanning, ou null si la date est trop proche ou trop lointaine. */
export function buildPlan(answers: SummitAnswers, baseline: Baseline, today: string, settings: Settings = SETTINGS): Plan | null {
  const p = settings.program;
  if (!isValidGoalDate(today, answers.date, settings)) return null;
  const mondays = planMondays(today, answers.date);
  const phaseOf = phaseLengths(mondays.length, settings).flatMap(([key, n]) => Array<PhaseKey>(n).fill(key));

  const firstLong = baseline.longestWalk ?? (answers.longestMinutes ?? 0) * p.declaredLongShare;
  const slots = mondays.map((monday, i) => ({ monday, phase: phaseOf[i] }));
  const weeks = layWeeks(slots, slots, answers, {
    level:
      Math.min(answers.hours * 60, Math.max(p.startFloorMinutes, baseline.weeklyMinutes ?? 0)) *
      (answers.pain === 'none' ? 1 : p.painStartShare),
    walks: [{ day: addDays(mondays[0], -1), minutes: Math.max(p.longFloorMinutes, firstLong) }],
    sinceLight: 0,
    relief: p.reliefWeekends[answers.relief],
  }, settings);

  const phases: PlanPhase[] = [];
  for (const week of weeks) {
    const last = phases[phases.length - 1];
    if (last?.key === week.phase) last.weeks += 1;
    else phases.push({ key: week.phase, start: week.monday, end: '', weeks: 1 });
  }
  phases.forEach((ph, i) => (ph.end = addDays(phases[i + 1]?.start ?? answers.date, -1)));

  return {
    start: mondays[0],
    goal: answers.date,
    weeks,
    phases,
    milestones: buildMilestones(answers, weeks, settings),
    recovery: baseline.recovery ?? {},
    layouts: [layoutFrom(answers, mondays[0])],
  };
}

export const layoutFrom = (a: Pick<SummitAnswers, 'weekdays' | 'longDay' | 'weekendEndurance'>, from: string): PlanLayout => ({
  from,
  weekdays: a.weekdays,
  longDay: a.longDay,
  weekendEndurance: !!a.weekendEndurance,
});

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
function layWeeks(slots: readonly Slot[], all: readonly Slot[], answers: SummitAnswers, start: Start, settings: Settings): PlanWeek[] {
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
  const cap = answers.hours * 60;
  const longTarget = longTargetOf(answers, settings);
  const longs = [...start.walks];
  let level = Math.min(cap, start.level);
  let started = false;
  const taperWeeks = all.filter((x) => x.phase === 'taper').map((x) => x.monday);

  return shape.map((x): PlanWeek => {
    const base = { ...x, relief: reliefWeeks.has(x.monday) };
    if (x.unavailable) return { ...base, minutes: 0, longMinutes: 0, level };
    const recent = longs.filter((l) => daysBetween(l.day, x.monday) <= p.longSessionWindowDays).map((l) => l.minutes);
    const longest = Math.max(p.longFloorMinutes, ...recent);
    let minutes: number;
    if (x.phase === 'taper') minutes = level * (1 - p.taperCuts[p.taperCuts.length - taperWeeks.length + taperWeeks.indexOf(x.monday)]);
    else if (x.light) minutes = level * (1 - p.lightWeekCut);
    else {
      if (started) level = Math.min(cap, level * (1 + p.maxWeeklyVolumeRise));
      started = true;
      minutes = level;
    }
    const inTown = Math.min(minutes * p.longShareOfWeek, longTarget, longest * (1 + p.longSessionMaxRise));
    const long = base.relief ? Math.min(longTarget, longest * (1 + p.longSessionMaxRise)) : inTown;
    longs.push({ day: addDays(x.monday, 6), minutes: long });
    // Un week-end en relief s'ajoute aux heures habituelles.
    return { ...base, minutes: roundDown(minutes + long - inTown, 5), longMinutes: roundDown(long, 15), level };
  });
}

/** Durée visée de la plus longue sortie (minutes). */
export function longTargetOf(answers: SummitAnswers, settings: Settings = SETTINGS): number {
  const p = settings.program;
  return Math.min(p.longTargetMaxMinutes, Math.max(p.longTargetMinMinutes, (climbTargetOf(answers, settings) / p.climbPerHour) * 60));
}

export type Rebuild = {
  /** Volume repris, en part du niveau prévu avant `from`. */
  share?: number;
  lightFirst?: boolean;
  /** Marches vraiment faites : la suite repart d'elles, pas de celles prévues. */
  walks: readonly { day: string; minutes: number }[];
};

/** Suite du plan recalculée à partir du lundi `from` ; date, phases et semaines passées ne changent pas. */
export function rebuildPlan(plan: Plan, answers: SummitAnswers, from: string, change: Rebuild, settings: Settings = SETTINGS): Plan {
  const p = settings.program;
  const kept = plan.weeks.filter((x) => x.monday < from);
  const next = plan.weeks.filter((x) => x.monday >= from);
  if (next.length === 0) return plan;
  const lastRest = kept.findLastIndex((x) => x.light || x.unavailable);
  const share = change.share ?? 1;
  const last = kept.at(-1);
  // Sans baisse, la hausse prévue la semaine d'après est gardée.
  const usual = last ? last.level * (last.light || last.unavailable || share < 1 || next[0].phase === 'taper' ? 1 : 1 + p.maxWeeklyVolumeRise) : next[0].level;
  const weeks = [
    ...kept,
    ...layWeeks(
      next,
      plan.weeks,
      answers,
      {
        level: (change.lightFirst && last ? last.level : usual) * share,
        walks: change.walks,
        sinceLight: share < 1 ? 0 : kept.length - 1 - lastRest,
        relief: Math.max(0, p.reliefWeekends[answers.relief] - kept.filter((x) => x.relief).length),
        lightFirst: change.lightFirst,
      },
      settings,
    ),
  ];
  const past = plan.milestones.filter((m) => m.by < from);
  const future = buildMilestones(answers, weeks, settings).filter((m) => m.by >= from && !past.some((x) => x.id === m.id));
  return { ...plan, weeks, milestones: [...past, ...future] };
}

/** Heures par semaine dont le plan aurait besoin au-delà de ma limite ; null si ma limite suffit. */
export function extraHours(answers: SummitAnswers, build: (a: SummitAnswers) => Plan | null, settings: Settings = SETTINGS): number | null {
  const p = settings.program;
  const forLong = longTargetOf(answers, settings) / p.longShareOfWeek / 60;
  const useful = Math.min(p.hoursMax, Math.ceil(Math.max(forLong, p.feasibility.summit.hours[0])));
  if (useful <= answers.hours) return null;
  // La hausse de 10 % par semaine ne permet pas toujours d'aller jusque-là avant la date.
  const levels = build({ ...answers, hours: useful })?.weeks.filter((x) => x.phase !== 'taper').map((x) => x.level) ?? [];
  const reached = Math.min(useful, Math.ceil(Math.max(0, ...levels) / 60 - 1e-6));
  return reached > answers.hours ? reached : null;
}

/** Une ou deux étapes mesurables par phase, sauf pendant l'entretien et l'allègement. */
function buildMilestones(answers: SummitAnswers, weeks: readonly PlanWeek[], settings: Settings): Milestone[] {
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
    const twoDays = answers.days > 1 && p.reliefWeekends[answers.relief] >= p.feasibility.summit.relief[0];
    result.push(milestone(lastRelief, twoDays ? 'two-days' : 'relief', true));
  } else if (lastSpecific) result.push(milestone(lastSpecific, 'walk', canClimb));
  return result.sort((a, b) => a.by.localeCompare(b.by));
}

export type MilestoneState = 'done' | 'todo' | 'missed' | 'no-climb';

/** État d'une étape d'après mes marches depuis le début de sa phase. « no-climb » : durée atteinte, montée inconnue. */
export function milestoneState(
  m: Milestone,
  phaseStart: string,
  sessions: readonly CorrectedSession[],
  today: string,
  settings: Settings = SETTINGS,
): MilestoneState {
  const p = settings.program;
  const types = m.kind === 'walk' ? p.walkTypes : p.reliefTypes;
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
  return today > m.by ? 'missed' : 'todo';
}

export type Limit = 'weeks' | 'hours' | 'relief';
export type Feasibility = { verdict: 'realistic' | 'tight' | 'unlikely'; limits: Limit[] };

/** Avis : le critère le plus faible l'emporte ; `limits` dit lesquels. */
export function feasibility(answers: SummitAnswers, weeks: number, settings: Settings = SETTINGS): Feasibility {
  const f = settings.program.feasibility.summit;
  const levels: [Limit, number][] = [
    ['weeks', rank(weeks, f.weeks)],
    ['hours', rank(answers.hours, f.hours)],
    ['relief', rank(settings.program.reliefWeekends[answers.relief], f.relief)],
  ];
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

export type SessionKind = 'endurance' | 'climb' | 'legs' | 'long';

/** Séances d'une semaine normale : une par jour disponible, 5 au plus. */
export function weekSessions(answers: Pick<SummitAnswers, 'weekdays' | 'climbPlaces' | 'pain'>, settings: Settings = SETTINGS): SessionKind[] {
  const others: SessionKind[] = (['endurance', 'climb', 'legs', 'endurance'] as const).filter((k) => {
    if (k === 'climb') return answers.climbPlaces.length > 0 && !excludesLegs(answers.pain, settings);
    return k !== 'legs' || !excludesLegs(answers.pain, settings);
  });
  const count = Math.max(1, Math.min(answers.weekdays.length, 5) - 1);
  while (others.length < count) others.push('endurance');
  const order: SessionKind[] = ['endurance', 'climb', 'legs'];
  return [...others.slice(0, count).sort((a, b) => order.indexOf(a) - order.indexOf(b)), 'long'];
}

export type PrepItem = 'guide' | 'choose-guide' | 'hut' | 'gear' | 'acclimatization' | 'altitude-night' | 'doctor';

/** « À préparer » : ce qu'Aube rappelle sans pouvoir le vérifier. */
export function prepItems(answers: SummitAnswers, settings: Settings = SETTINGS): PrepItem[] {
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
