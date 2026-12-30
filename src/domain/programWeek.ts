// Semaine du programme (lot 7, étape 4 ; F14, points 5 et 6 ; docs/PREUVES.md, fiche L21). Calculs purs.
// - séances prévues, placées sur mes jours disponibles ;
// - chaque activité faite est rattachée à la séance prévue la plus proche, et jugée d'après son but ;
// - cibles de la phase et verdict du programme.
// Jamais de pourcentage affiché ; une donnée manquante donne « À compléter », pas un verdict inventé.

import type { CorrectedSession } from './activityCorrection';
import { claimAdded, type AddedSession, type AddedState } from './programExtra';
import { addDays, dayKey, daysBetween, startOfWeek } from './dates';
import { isTaggedDay, type Period } from './periods';
import {
  bestOneRm,
  climbFor,
  climbTargetOf,
  isEasyKind,
  longTypesOf,
  milestoneState,
  sessionPriorities,
  targetPace,
  type Milestone,
  type PhaseKey,
  type Plan,
  type PlanLayout,
  type PlanWeek,
  type ProgramAnswers,
  type SessionKind,
  type StrengthAnswers,
} from './program';
import { sessionMinutes } from './sessionEffort';
import { SETTINGS, type Settings } from './settings';
import { extrasTooIntense, type ExtraWork, type ProgramReplacements, type Rebalance, type Replacement } from './programReplace';
import { hasWorkZone, type WorkZone } from './workZone';
import { isLegExercise, type Exercise, type StrengthEntry } from './strength';
import type { ZoneMinutes } from './zones';

export type PlannedSession = {
  /** Stable tant que le programme ne change pas : lundi de la semaine et but. */
  id: string;
  kind: SessionKind;
  day: string;
  minutes: number;
  climbM: number | null;
  packKg: number | null;
  /** Sortie qui ne se remplace pas : en relief, ou étape de contrôle à pied. */
  fixed: 'relief' | 'walk' | null;
  /** Sortie longue d'un objectif course. */
  run?: boolean;
  /** Allure de l'épreuve (secondes par kilomètre). */
  paceSec?: number;
  /** Exercice visé et séries à faire ; charge null : à choisir soi-même. */
  exercise?: Exercise;
  sets?: { sets: number; reps: number; kg: number | null };
  /** Lot 9 : son but a été reporté ailleurs dans la semaine. */
  movedAway?: boolean;
  /** Lot 9 : séance qui reçoit un but reporté. */
  received?: boolean;
};

const round5 = (n: number) => Math.round(n / 5) * 5;

/** Poids du sac d'une marche chargée de cette phase ; null hors Développement et Spécifique. */
export function packFor(phase: PhaseKey, packKg: number | null, settings: Settings = SETTINGS): number | null {
  if (!packKg) return null;
  if (phase === 'development') return Math.max(1, Math.round(packKg * settings.programWeek.packStartShare));
  return phase === 'specific' ? packKg : null;
}

const isWeekend = (weekday: number) => weekday === 0 || weekday === 6;

/** Organisation en vigueur cette semaine-là ; le jour long passe au week-end s'il est gardé pour l'endurance. */
export function layoutOf(plan: Plan, monday: string): PlanLayout {
  const layout = plan.layouts.findLast((l) => l.from <= monday) ?? plan.layouts[0];
  if (!layout.weekendEndurance || isWeekend(layout.longDay)) return layout;
  const weekend = [6, 0].find((d) => layout.weekdays.includes(d));
  return weekend === undefined ? layout : { ...layout, longDay: weekend };
}

/** Séances prévues d'une semaine du plan, dans l'ordre des jours. */
export function plannedSessions(plan: Plan, answers: ProgramAnswers, week: PlanWeek, settings: Settings = SETTINGS): PlannedSession[] {
  const p = settings.programWeek;
  if (week.unavailable || week.minutes <= 0) return [];
  const end = addDays(week.monday, 6);
  const milestone = plan.milestones.find((m) => m.by === end && m.kind !== 'pace' && m.kind !== 'lift');
  const position = plan.weeks.filter((x) => x.phase === week.phase).findIndex((x) => x.monday === week.monday);
  const layout = layoutOf(plan, week.monday);
  const dayOf = (weekday: number) => addDays(week.monday, (weekday + 6) % 7);
  const race = answers.goal === 'race';
  const packKg = answers.goal === 'race' || answers.goal === 'strength' ? null : answers.packKg;
  const climbTarget = climbTargetOf(answers, settings);
  let climbM = milestone?.climbM ?? null;
  if (!milestone && week.relief) climbM = climbFor(week.longMinutes, climbTarget, settings) || null;
  // Trail : du dénivelé dans chaque sortie longue de la phase spécifique.
  if (!milestone && race && week.phase === 'specific' && !week.light) climbM = climbFor(week.longMinutes, climbTarget, settings, settings.program.race.trailClimbPerHour) || null;
  const long: Omit<PlannedSession, 'id' | 'day'> = {
    kind: 'long',
    minutes: week.longMinutes,
    climbM,
    packKg: !week.light && position % p.packEveryWeeks === 0 ? packFor(week.phase, packKg, settings) : null,
    fixed: week.relief ? 'relief' : milestone && !race ? 'walk' : null,
    ...(race && { run: true }),
  };
  const longDay = dayOf(layout.longDay);
  let longs: PlannedSession[] = week.longMinutes > 0 ? [{ ...long, id: `${week.monday}-long`, day: longDay }] : [];
  if (milestone?.kind === 'two-days') {
    // Deux jours d'affilée, dans la même semaine : le jour long et le suivant (samedi et dimanche au plus tard).
    const first = longDay === end ? addDays(end, -1) : longDay;
    longs = [first, addDays(first, 1)].map((day, i) => ({ ...long, minutes: milestone.minutes, id: `${week.monday}-long${i ? '-2' : ''}`, day }));
  }

  const taken = new Set(longs.map((x) => x.day));
  const free = layout.weekdays.map(dayOf).filter((d) => !taken.has(d)).sort();
  const rest = week.minutes - longs.reduce((sum, x) => sum + x.minutes, 0);
  // Pas assez de temps pour tout : les séances les moins importantes partent d'abord.
  const kinds = sessionPriorities({ ...answers, weekdays: layout.weekdays }, week.phase, settings).slice(0, Math.max(0, Math.min(free.length, Math.floor(rest / p.minSessionMinutes))));
  const durations = split(kinds, rest, week, race, settings);
  const days = placeSessions(kinds, free, longs.map((x) => x.day), plan.recovery, !!layout.weekendEndurance, race, settings);
  const pace = week.phase === 'specific' ? targetPace(answers, settings) : null;
  const placed = kinds.map((kind, i): PlannedSession => {
    const rank = kinds.slice(0, i).filter((k) => k === kind).length;
    return {
      id: `${week.monday}-${kind}${rank ? `-${rank + 1}` : ''}`,
      kind,
      day: days[i],
      minutes: durations[i],
      climbM: null,
      packKg: null,
      fixed: null,
      ...(kind === 'intensity' && pace !== null && { paceSec: pace }),
      ...(kind === 'strength' && answers.goal === 'strength' && liftOf(answers, week, rank, settings)),
    };
  });
  // Le jour de l'épreuve n'est pas un entraînement.
  return [...placed, ...longs].filter((s) => s.day < plan.goal).sort((a, b) => a.day.localeCompare(b.day));
}

/** Exercice visé dans les premières séances de la semaine : séries de la phase, plus légères la deuxième fois. */
function liftOf(answers: StrengthAnswers, week: PlanWeek, rank: number, settings: Settings): Pick<PlannedSession, 'exercise' | 'sets'> {
  const p = settings.program.strength;
  if (rank >= p.liftSessions || settings.program.strength.painExcludes[answers.exercise].includes(answers.pain)) return {};
  const { sets: usual, reps, share } = p.sets[week.phase];
  // Semaine légère : même charge, moins de séries.
  const sets = week.light ? Math.max(1, Math.round(usual * (1 - settings.program.lightWeekCut))) : usual;
  const kg = week.oneRm === undefined ? null : Math.floor((week.oneRm * share * (rank ? p.secondShare : 1)) / p.stepKg + 1e-6) * p.stepKg;
  return { exercise: answers.exercise, sets: { sets, reps, kg } };
}

/** Durées : la force, l'intensité et les courses sont bornées, le reste va aux autres séances. */
function split(kinds: readonly SessionKind[], total: number, week: PlanWeek, race: boolean, settings: Settings): number[] {
  if (kinds.length === 0) return [];
  const { race: limits, strength } = settings.program;
  // Course : aucune séance plus longue que la sortie longue, dont la hausse est bornée (fiche L20).
  const longest = Math.max(settings.programWeek.minSessionMinutes, week.longMinutes);
  const caps: Partial<Record<SessionKind, number>> = {
    ...(race && { run: longest, endurance: longest }),
    legs: settings.programWeek.legsMaxMinutes,
    intensity: Math.max(settings.programWeek.minSessionMinutes, Math.min(longest, limits.intensityMaxMinutes, week.minutes * limits.intensityMaxShare)),
    strength: strength.sessionMaxMinutes,
  };
  const even = total / kinds.length;
  const free = kinds.filter((k) => caps[k] === undefined).length;
  const capped = kinds.map((k) => (caps[k] === undefined ? null : Math.min(even, caps[k])));
  const others = free > 0 ? (total - capped.reduce<number>((sum, m) => sum + (m ?? 0), 0)) / free : 0;
  return capped.map((m) => round5(m ?? others));
}

/** Jours qui espacent le mieux les séances exigeantes, d'après ma récupération par sport quand elle est connue. */
function placeSessions(kinds: readonly SessionKind[], free: readonly string[], longDays: readonly string[], recovery: Plan['recovery'], weekendEndurance: boolean, race: boolean, settings: Settings): string[] {
  const p = settings.programWeek;
  const need = (kind: SessionKind) => (isEasyKind(kind) ? 1 : (recovery[kind === 'long' && race ? 'longRun' : kind] ?? p.hardGapDays));
  // Jours jusqu'à la séance suivante, semaine après semaine.
  const gap = (from: string, to: string) => (daysBetween(from, to) + 7) % 7 || 7;
  let best: { cost: number; days: string[] } = { cost: Infinity, days: [] };
  const visit = (chosen: string[]) => {
    if (chosen.length === kinds.length) {
      const all = [...kinds.map((kind, i) => ({ kind, day: chosen[i] })), ...longDays.map((day) => ({ kind: 'long' as SessionKind, day }))];
      let cost = 0;
      for (const a of all) {
        // Lot 9 : jamais la force des jambes la veille d'une sortie longue, tant qu'un autre jour existe.
        if (a.kind === 'legs' && all.some((b) => b.kind === 'long' && gap(a.day, b.day) === 1)) cost += 1000;
        // Week-end gardé pour l'endurance : elle y va d'abord, la montée et la force restent en semaine si possible.
        if (weekendEndurance && a.kind !== 'long' && daysBetween(startOfWeek(a.day), a.day) >= 5) cost += isEasyKind(a.kind) ? -30 : 100;
        for (const b of all) {
          if (a === b) continue;
          const days = gap(a.day, b.day);
          cost += 1 / days;
          if (!isEasyKind(b.kind)) cost += 10 * Math.max(0, need(a.kind) - days);
        }
      }
      if (cost < best.cost - 1e-9) best = { cost, days: chosen };
      return;
    }
    for (const day of free) if (!chosen.includes(day)) visit([...chosen, day]);
  };
  visit([]);
  return best.days;
}

export type MatchVerdict = 'equivalent' | 'partial' | 'other' | 'incomplete';
export type MatchReason =
  | 'served'
  | 'short'
  | 'too-short'
  | 'intense'
  | 'too-easy'
  | 'near-type'
  | 'other-type'
  | 'relief-only'
  | 'low-climb'
  /** À compléter : montée, note d'effort ou série manquante. */
  | 'no-climb'
  | 'no-effort'
  | 'no-sets';
export type Match = { verdict: MatchVerdict; reason: MatchReason };

/** Ce qu'on sait de l'activité. `detailed` faux (semaines passées) : ce qui manque n'est pas réclamé. */
export type SessionFacts = {
  zones: ZoneMinutes | null;
  rpe: number | null;
  /** Squat ou soulevé de terre notés ; null : aucune série saisie. */
  legs: boolean | null;
  /** Zone travaillée (lot 9) ; absente : pas de réponse. */
  zone?: WorkZone;
  /** Exercices clés notés ; null ou absent : aucune série saisie. */
  exercises?: readonly Exercise[] | null;
};

type Judged = Pick<PlannedSession, 'kind' | 'minutes' | 'climbM' | 'fixed' | 'run' | 'exercise'>;

/** L'activité face au but prévu. */
export function judge(s: CorrectedSession, planned: Judged, facts: SessionFacts, settings: Settings = SETTINGS): Match {
  const p = settings.programWeek;
  const fit = goalFit(s, planned, facts, settings);
  if (typeof fit !== 'string') return fit;
  const share = planned.minutes > 0 ? sessionMinutes(s) / planned.minutes : 1;
  if (share < p.partialShare) return { verdict: 'other', reason: 'too-short' };
  if (fit === 'partial') return { verdict: 'partial', reason: 'near-type' };
  if (share < p.equivalentShare) return { verdict: 'partial', reason: 'short' };
  if (planned.climbM !== null) {
    if (s.elevationM === undefined) return { verdict: 'incomplete', reason: 'no-climb' };
    if (s.elevationM < planned.climbM * p.equivalentShare) return { verdict: 'partial', reason: 'low-climb' };
  }
  if (planned.kind === 'intensity') {
    const intense = zoneShare(facts.zones, [3, 4]);
    if (intense === null && facts.rpe === null) return { verdict: 'incomplete', reason: 'no-effort' };
    if (intense !== null ? intense >= p.intenseShare : (facts.rpe ?? 0) >= p.intenseMinRpe) return { verdict: 'equivalent', reason: 'served' };
    const moderate = intense !== null ? intense >= p.intenseShare / 2 : (facts.rpe ?? 0) >= p.moderateMinRpe;
    return { verdict: moderate ? 'partial' : 'other', reason: 'too-easy' };
  }
  if (isEasyKind(planned.kind)) {
    const hard = zoneShare(facts.zones, [2, 3, 4]);
    if (hard === null && facts.rpe === null) return { verdict: 'incomplete', reason: 'no-effort' };
    if (hard !== null ? hard > p.maxHardShare : (facts.rpe ?? 0) > p.easyMaxRpe) return { verdict: 'partial', reason: 'intense' };
  }
  return { verdict: 'equivalent', reason: 'served' };
}

/** Part du temps passée dans ces zones (0 : zone 1) ; null sans mesure. */
function zoneShare(zones: ZoneMinutes | null, wanted: readonly number[]): number | null {
  const total = zones?.reduce((a, b) => a + b, 0) ?? 0;
  return zones && total > 0 ? wanted.reduce((sum, z) => sum + zones[z], 0) / total : null;
}

/** Le type sert-il ce but : tout à fait, en partie, ou une réponse déjà connue. */
function goalFit(s: CorrectedSession, planned: Judged, facts: SessionFacts, settings: Settings): 'full' | 'partial' | Match {
  const p = settings.programWeek;
  const { full, partial } = p.goals[planned.run ? 'longRun' : planned.kind];
  const type = s.exerciseType;
  const other: Match = { verdict: 'other', reason: 'other-type' };
  if (planned.fixed) {
    if (settings.program.reliefTypes.includes(type) || (planned.fixed === 'walk' && settings.program.walkTypes.includes(type))) return 'full';
    return full.includes(type) || partial.includes(type) ? { verdict: 'other', reason: 'relief-only' } : other;
  }
  if (planned.kind === 'climb' && settings.program.reliefTypes.includes(type)) {
    if (s.elevationM === undefined) return type === 37 ? { verdict: 'incomplete', reason: 'no-climb' } : 'partial';
    return (s.elevationM / sessionMinutes(s)) * 60 >= p.walkClimbPerHour ? 'full' : 'partial';
  }
  if (planned.kind === 'legs' && hasWorkZone(type, settings)) {
    // Lot 9 : squat ou soulevé de terre noté, tout à fait ; sinon la zone répondue tranche.
    if (facts.legs) return 'full';
    if (facts.zone === 'upper' && !facts.legs) return other;
    if (type === 70) {
      if (facts.zone) return 'partial';
      return facts.legs === null ? { verdict: 'incomplete', reason: 'no-sets' } : other;
    }
  }
  // Lot 9 : musculation du bas, montée en partie.
  if (planned.kind === 'climb' && hasWorkZone(type, settings) && (facts.zone === 'lower' || facts.zone === 'full')) return 'partial';
  if (planned.kind === 'strength' && planned.exercise && full.includes(type)) {
    if (!facts.exercises) return { verdict: 'incomplete', reason: 'no-sets' };
    return facts.exercises.includes(planned.exercise) ? 'full' : 'partial';
  }
  return full.includes(type) ? 'full' : partial.includes(type) ? 'partial' : other;
}

/** Séances déplacées par moi : identifiant de la séance, nouveau jour. */
export type ProgramMoves = ReadonlyMap<string, string>;

/** Jours proposés pour une séance : d'aujourd'hui à dimanche, sauf un jour déjà pris par une séance faite ou figée. */
export function moveDays(state: WeekState, id: string, today: string): { day: string; swapWith: PlannedState | null }[] {
  const session = state.sessions.find((s) => s.id === id);
  if (!session || session.activity || isPaired(session, state.sessions)) return [];
  return Array.from({ length: 7 }, (_, i) => addDays(state.week.monday, i))
    .filter((day) => day >= today && day !== session.day)
    .map((day) => ({ day, swapWith: state.sessions.find((s) => s.day === day) ?? null }))
    .filter(({ swapWith }) => !swapWith || (!swapWith.activity && !isPaired(swapWith, state.sessions)));
}

/** Les deux jours d'affilée d'une étape de contrôle ne se séparent pas. */
const isPaired = (s: PlannedSession, all: readonly PlannedSession[]): boolean =>
  s.kind === 'long' && !s.movedAway && all.filter((x) => x.kind === 'long' && !x.movedAway).length > 1;

/** Déplacer une séance ; si le jour est pris, les deux s'échangent. */
export function moveSession(state: WeekState, id: string, day: string): [string, string][] {
  const session = state.sessions.find((s) => s.id === id);
  if (!session) return [];
  const other = state.sessions.find((s) => s.day === day && s.id !== id);
  return [[id, day], ...(other ? [[other.id, session.day] as [string, string]] : [])];
}

/** Deux séances exigeantes deux jours de suite dans la semaine (hors étape sur deux jours). */
export function hardInARow(sessions: readonly PlannedSession[]): boolean {
  const hard = sessions.filter((s) => !s.movedAway && !isEasyKind(s.kind) && !isPaired(s, sessions));
  return hard.some((a) => hard.some((b) => daysBetween(a.day, b.day) === 1));
}

/** Force des jambes placée la veille d'une sortie longue (lot 9, F16). */
export const legsBeforeLong = (sessions: readonly PlannedSession[]): boolean =>
  sessions.some((a) => a.kind === 'legs' && !a.movedAway && sessions.some((b) => b.kind === 'long' && !b.movedAway && daysBetween(a.day, b.day) === 1));

/** Rattachement fait par moi : une séance prévue, ou null pour « aucune ». */
export type ProgramLinks = ReadonlyMap<string, string | null>;
export type PlannedState = PlannedSession & {
  activity: CorrectedSession | null;
  match: Match | null;
  passed: boolean;
  /** Activité choisie à la place (lot 9) ; absente : la séance prévue. */
  replacement?: Replacement;
};
export type WeekState = {
  week: PlanWeek;
  sessions: PlannedState[];
  /** Activités de la semaine sans séance prévue. */
  others: CorrectedSession[];
  /** Ce qu'elles apportent à la semaine, dans le même ordre. */
  extras: ExtraWork[];
  /** Séances que j'ai ajoutées à la semaine (lot 12) ; une activité faite reste aussi dans `others`. */
  added?: AddedState<CorrectedSession>[];
};
export type FactsOf = (s: CorrectedSession) => SessionFacts;

const RANK: Record<MatchVerdict, number> = { equivalent: 0, incomplete: 0, partial: 1, other: 2 };
/** Le but a été servi, au moins en partie (une donnée manquante ne compte pas contre moi). */
export const isServed = (s: PlannedState): boolean => !!s.match && s.match.verdict !== 'other';

/** Semaine : chaque activité va à la séance prévue la plus proche (même but, puis même jour) ; mon choix l'emporte. */
export function weekState(
  plan: Plan,
  answers: ProgramAnswers,
  week: PlanWeek,
  activities: readonly CorrectedSession[],
  factsOf: FactsOf,
  links: ProgramLinks,
  today: string,
  moves: ProgramMoves = new Map(),
  settings: Settings = SETTINGS,
  replacements: ProgramReplacements = new Map(),
  added: readonly AddedSession[] = [],
): WeekState {
  const p = settings.programWeek;
  const planned = rebalance(
    plannedSessions(plan, answers, week, settings).map((x) => ({ ...x, day: moves.get(x.id) ?? x.day })),
    replacements,
    moves,
  ).sort((a, b) => a.day.localeCompare(b.day));
  const inWeek = activities
    .filter((s) => startOfWeek(dayKey(s.start)) === week.monday && sessionMinutes(s) >= p.minActivityMinutes)
    .sort((a, b) => a.start - b.start);
  const found = new Map<string, { activity: CorrectedSession; match: Match }>();
  const used = new Set<string>();
  const attach = (activity: CorrectedSession, target: PlannedSession, match: Match) => {
    found.set(target.id, { activity, match });
    used.add(activity.id);
  };
  // 1. Mes rattachements (le plus récent si deux activités visent la même séance).
  for (const activity of [...inWeek].reverse()) {
    if (!links.has(activity.id)) continue;
    const target = planned.find((x) => x.id === links.get(activity.id));
    if (target && !found.has(target.id)) attach(activity, target, judge(activity, target, factsOf(activity), settings));
  }
  // 2. Les séances remplacées prennent l'activité choisie à la place, quel que soit son verdict.
  for (const target of planned) {
    const chosen = replacements.get(target.id);
    if (!chosen || found.has(target.id)) continue;
    const activity = inWeek
      .filter((s) => !links.has(s.id) && !used.has(s.id) && s.exerciseType === chosen.type && Math.abs(daysBetween(dayKey(s.start), target.day)) <= p.matchDays)
      .sort((a, b) => Math.abs(daysBetween(dayKey(a.start), target.day)) - Math.abs(daysBetween(dayKey(b.start), target.day)))[0];
    if (activity) attach(activity, target, judge(activity, target, factsOf(activity), settings));
  }
  // Lot 12 : une séance ajoutée prend son activité avant le rattachement automatique.
  const claimed = claimAdded(
    added.filter((x) => startOfWeek(x.day) === week.monday),
    inWeek.filter((s) => !links.has(s.id) && !used.has(s.id)),
  );
  const forAdded = new Set(claimed.flatMap((x) => (x.activity ? [x.activity.id] : [])));
  // 3. Les autres, du meilleur accord au moins bon.
  const pairs = inWeek
    .filter((s) => !links.has(s.id) && !forAdded.has(s.id))
    .flatMap((activity) =>
      planned.filter((x) => !x.movedAway).map((target) => ({
        activity,
        target,
        match: judge(activity, target, factsOf(activity), settings),
        gap: Math.abs(daysBetween(dayKey(activity.start), target.day)),
      })),
    )
    .filter((x) => x.gap <= p.matchDays && x.match.verdict !== 'other')
    .sort((a, b) => RANK[a.match.verdict] - RANK[b.match.verdict] || a.gap - b.gap);
  for (const { activity, target, match } of pairs) {
    if (!used.has(activity.id) && !found.has(target.id)) attach(activity, target, match);
  }
  return {
    week,
    sessions: planned.map((x) => ({
      ...x,
      activity: found.get(x.id)?.activity ?? null,
      match: found.get(x.id)?.match ?? null,
      // La sortie longue peut encore être déplacée jusqu'à dimanche.
      passed: today > (x.kind === 'long' ? addDays(week.monday, 6) : addDays(x.day, p.matchDays)),
      replacement: replacements.get(x.id),
    })),
    others: inWeek.filter((s) => !used.has(s.id)),
    added: claimed,
    extras: inWeek.filter((s) => !used.has(s.id)).map((s) => extraWork(s, factsOf(s), settings)),
  };
}

/** « Cette semaine » : séances prévues et séances en plus, dans l'ordre des jours. */
export function weekRows(
  state: WeekState,
): ({ day: string; session: PlannedState } | { day: string; extra: CorrectedSession } | { day: string; added: AddedState<CorrectedSession> })[] {
  const added = state.added ?? [];
  const shown = new Set(added.flatMap((x) => (x.activity ? [x.activity.id] : [])));
  return [
    ...state.sessions.map((session) => ({ day: session.day, session })),
    ...state.others.filter((s) => !shown.has(s.id)).map((extra) => ({ day: dayKey(extra.start), extra })),
    ...added.map((x) => ({ day: x.day, added: x })),
  ].sort((a, b) => a.day.localeCompare(b.day));
}

/** Jambes, endurance et intensité d'une séance en plus, avec les mêmes règles que le jugement d'une séance prévue. */
function extraWork(s: CorrectedSession, facts: SessionFacts, settings: Settings): ExtraWork {
  const p = settings.programWeek;
  const { full, partial } = p.goals.endurance;
  const hard = zoneShare(facts.zones, [2, 3, 4]);
  return {
    day: dayKey(s.start),
    minutes: sessionMinutes(s),
    legs: facts.legs === true || (hasWorkZone(s.exerciseType, settings) && (facts.zone === 'lower' || facts.zone === 'full')),
    endurance: full.includes(s.exerciseType) || partial.includes(s.exerciseType),
    // Sans mesure ni note, on ne dit pas qu'elle était intense.
    hard: hard !== null ? hard > p.maxHardShare : (facts.rpe ?? 0) > p.easyMaxRpe,
  };
}

/** À signaler à cause d'une séance en plus : des jambes la veille de la sortie longue, ou trop d'intense. */
export function extraWarning(state: WeekState, settings: Settings = SETTINGS): 'legs-before-long' | 'too-intense' | null {
  const long = state.sessions.filter((s) => s.kind === 'long' && !s.movedAway && !s.activity && !s.passed);
  if (state.extras.some((x) => x.legs && long.some((l) => daysBetween(x.day, l.day) === 1))) return 'legs-before-long';
  return extrasTooIntense(state.sessions, state.extras, settings) ? 'too-intense' : null;
}

/** Buts reportés : ajoutés à un jour libre, ou mis à la place d'une endurance douce. La semaine seulement. */
function rebalance(sessions: PlannedSession[], replacements: ProgramReplacements, moves: ProgramMoves): PlannedSession[] {
  const list = [...sessions];
  for (const source of sessions) {
    const choice = replacements.get(source.id)?.rebalance;
    if (!choice) continue;
    const at = list.findIndex((x) => x.id === source.id);
    if ('day' in choice) {
      const id = `${source.id}-again`;
      list.push({ ...source, id, day: moves.get(id) ?? choice.day, fixed: null, received: true });
    } else {
      const target = list.findIndex((x) => x.id === choice.target);
      // Le plan a pu changer : sans la séance visée, rien n'est appliqué.
      if (target < 0) continue;
      list[target] = { ...source, id: choice.target, day: list[target].day, fixed: null, received: true };
    }
    list[at] = { ...list[at], movedAway: true };
  }
  return list;
}

/** Jours disponibles pour reporter un but, et endurances à remplacer ; au plus un choix de chaque. */
export function rebalanceChoices(plan: Plan, state: WeekState, id: string, today: string, settings: Settings = SETTINGS): Rebalance[] {
  const source = state.sessions.find((s) => s.id === id);
  if (!source || source.received || source.activity) return [];
  const long = state.sessions.filter((s) => s.kind === 'long' && !s.movedAway);
  // Jamais la force des jambes la veille d'une sortie longue.
  const allowed = (day: string) => source.kind !== 'legs' || !long.some((l) => daysBetween(day, l.day) === 1);
  const free = layoutOf(plan, state.week.monday)
    .weekdays.map((d) => addDays(state.week.monday, (d + 6) % 7))
    .filter((day) => day >= today && allowed(day) && !state.sessions.some((s) => s.day === day))
    .sort()[0];
  const easy =
    source.kind === 'endurance'
      ? undefined
      : state.sessions.find(
          (s) => s.id !== id && s.kind === 'endurance' && !s.activity && !s.replacement && !s.received && !s.movedAway && !s.passed && s.day >= today && allowed(s.day),
        );
  return [...(free ? [{ day: free }] : []), ...(easy ? [{ target: easy.id }] : [])];
}

/** Sans les buts reportés ailleurs et jamais servis : ils comptent une seule fois. */
export const stillPlanned = <T extends PlannedState>(sessions: readonly T[]): T[] => sessions.filter((s) => !s.movedAway || isServed(s));

export type WeekFocus =
  | { state: 'unavailable' | 'done' }
  | { state: 'long' | 'next'; session: PlannedState };

/** Ce qui compte pour la suite de la semaine : la sortie longue d'abord, puis la prochaine séance. */
export function weekFocus(state: WeekState): WeekFocus {
  if (state.sessions.length === 0) return { state: 'unavailable' };
  const left = stillPlanned(state.sessions).filter((s) => !isServed(s) && !s.passed);
  const long = left.find((s) => s.kind === 'long');
  if (long) return { state: 'long', session: long };
  return left.length ? { state: 'next', session: left[0] } : { state: 'done' };
}

/** Séances d'une semaine finie, sans les jours de période. */
function served(state: WeekState, periods: readonly Period[]): { done: number; planned: number } {
  const counted = stillPlanned(state.sessions).filter((s) => !isTaggedDay(s.day, periods));
  return { done: counted.filter(isServed).length, planned: counted.length };
}

export type PhaseTargets = {
  /** Endurance cette semaine (minutes), tout sauf la force. */
  endurance: { value: number; target: number } | null;
  longest: { value: number; target: number } | null;
  climb: { value: number; target: number } | null;
  /** Séances de force des jambes de la semaine ; montrées quand il n'y a pas de montée à viser. */
  legs: { value: number; target: number } | null;
  regular: { value: number; target: number } | null;
  /** Objectif force : séances de la semaine, et 1RM estimé (kg). */
  strength: { value: number; target: number } | null;
  lift: { value: number; target: number } | null;
};

/** Cibles de la phase en cours : au plus quatre. */
export function phaseTargets(
  plan: Plan,
  states: readonly WeekState[],
  current: WeekState,
  activities: readonly CorrectedSession[],
  periods: readonly Period[],
  strength: readonly StrengthEntry[] = [],
  settings: Settings = SETTINGS,
): PhaseTargets {
  const phase = plan.phases.find((x) => x.key === current.week.phase);
  const inPhase = activities.filter((s) => phase && dayKey(s.start) >= phase.start && dayKey(s.start) <= phase.end);
  const walks = inPhase.filter((s) => longTypesOf(plan.kind, settings).includes(s.exerciseType));
  const weeks = plan.weeks.filter((x) => x.phase === current.week.phase);
  const { endurance } = settings.programWeek.goals;
  const goalOf = (kind: SessionKind) => stillPlanned(current.sessions).filter((s) => (kind === 'endurance' ? s.kind !== 'legs' && s.kind !== 'strength' : s.kind === kind));
  const target = (value: number, goal: number) => (goal > 0 ? { value: Math.round(value), target: goal } : null);
  const climbGoal = Math.max(0, ...plan.milestones.filter((m) => m.phase === current.week.phase).map((m) => m.climbM ?? 0));
  const complete = states.map((s) => served(s, periods)).filter((s) => s.planned > 0);
  const inWeek = activities.filter((s) => startOfWeek(dayKey(s.start)) === current.week.monday);
  const legs = goalOf('legs');
  const lifts = goalOf('strength');
  const step = plan.milestones.find((m) => m.phase === current.week.phase && m.kind === 'lift');
  // Meilleure charge récente, comme dans l'onglet Sport ; sans série notée, la cible n'est pas montrée.
  const weekEnd = addDays(current.week.monday, 6);
  const lifted = step?.exercise ? bestOneRm(strength, step.exercise, addDays(weekEnd, -settings.strength.stagnationDays), weekEnd) : 0;
  return {
    endurance: target(
      inWeek.filter((s) => [...endurance.full, 68].includes(s.exerciseType)).reduce((sum, s) => sum + sessionMinutes(s), 0),
      goalOf('endurance').reduce((sum, s) => sum + s.minutes, 0),
    ),
    longest: target(Math.max(0, ...walks.map(sessionMinutes)), Math.max(0, ...weeks.map((x) => x.longMinutes))),
    climb: target(Math.max(0, ...walks.map((s) => s.elevationM ?? 0)), climbGoal),
    legs: climbGoal > 0 ? null : target(legs.filter(isServed).length + current.extras.filter((x) => x.legs).length, legs.length),
    regular: target(complete.filter((s) => s.done / s.planned >= settings.programWeek.regularShare).length, complete.length),
    strength: target(lifts.filter(isServed).length, lifts.length),
    lift: step?.exercise && lifted > 0 ? target(lifted, step.kg ?? 0) : null,
  };
}

export type ProgramVerdict = 'on-track' | 'late' | 'review';

/** Verdict du programme : étapes de contrôle et dernières semaines complètes. null : pas encore assez de recul. */
export function programVerdict(
  plan: Plan,
  /** Semaines finies, de la plus ancienne à la plus récente. */
  states: readonly WeekState[],
  activities: readonly CorrectedSession[],
  periods: readonly Period[],
  today: string,
  strength: readonly StrengthEntry[] = [],
  settings: Settings = SETTINGS,
): ProgramVerdict | null {
  const p = settings.programWeek;
  const recent = states
    .map((s) => served(s, periods))
    .filter((s) => s.planned > 0)
    .slice(-p.verdictWeeks);
  const passed = plan.milestones.filter((m) => m.by < today);
  const missed = passed.filter((m) => isMissed(plan, m, activities, strength, periods, today, settings)).length;
  if (recent.length === 0 && passed.length === 0) return null;
  const planned = recent.reduce((sum, s) => sum + s.planned, 0);
  const share = planned > 0 ? recent.reduce((sum, s) => sum + s.done, 0) / planned : 1;
  if (missed >= p.reviewMilestones || share < p.reviewShare) return 'review';
  return missed > 0 || share < p.regularShare ? 'late' : 'on-track';
}

/** Étape encore manquante : faite plus tard, elle compte ; tombée pendant une période, elle n'est pas en retard. */
function isMissed(plan: Plan, m: Milestone, activities: readonly CorrectedSession[], strength: readonly StrengthEntry[], periods: readonly Period[], today: string, settings: Settings): boolean {
  const start = plan.phases.find((x) => x.key === m.phase)?.start ?? plan.start;
  const week = Array.from({ length: 7 }, (_, i) => addDays(m.by, -i));
  if (week.some((d) => isTaggedDay(d, periods))) return false;
  return milestoneState({ ...m, by: today }, start, activities, today, strength, settings) === 'todo';
}

const NO_FACTS: SessionFacts = { zones: null, rpe: null, legs: null };

export type ProgramWeekInputs = {
  activities: readonly CorrectedSession[];
  periods: readonly Period[];
  links: ProgramLinks;
  moves: ProgramMoves;
  /** Séries saisies depuis le début du plan. */
  strength: readonly StrengthEntry[];
  /** Zones et notes d'effort de la semaine affichée ; absentes pour les semaines passées. */
  zones: ReadonlyMap<string, ZoneMinutes>;
  efforts: ReadonlyMap<string, number>;
  /** Zone travaillée des séances (lot 9). */
  workZones?: ReadonlyMap<string, WorkZone>;
  /** Séances remplacées (lot 9). */
  replacements?: ProgramReplacements;
  /** Séances ajoutées à la main (lot 12). */
  added?: readonly AddedSession[];
};

/** Exercices clés notés pour cette séance ; null : rien n'a été saisi. */
export function exercisesOf(s: CorrectedSession, entries: readonly StrengthEntry[]): Exercise[] | null {
  const day = dayKey(s.start);
  const mine = entries.filter((e) => e.sessionId === s.id || (e.sessionId === null && e.date === day));
  return mine.length === 0 ? null : mine.filter((e) => !e.skipped).map((e) => e.exercise);
}

/** Exercice de jambes noté pour cette séance ; null : rien n'a été saisi. */
export function legsWorked(s: CorrectedSession, entries: readonly StrengthEntry[]): boolean | null {
  return exercisesOf(s, entries)?.some(isLegExercise) ?? null;
}

export type ProgramWeekView = {
  current: WeekState;
  /** Semaines finies, de la plus ancienne à la plus récente. */
  past: WeekState[];
  targets: PhaseTargets;
  verdict: ProgramVerdict | null;
  paused: boolean;
  factsOf: FactsOf;
};

/** Tout l'onglet : semaine affichée (`day`), cibles, verdict. null hors du plan. */
export function programWeekView(plan: Plan, answers: ProgramAnswers, inputs: ProgramWeekInputs, day: string, today: string, settings: Settings = SETTINGS): ProgramWeekView | null {
  const week = plan.weeks.find((x) => x.monday === startOfWeek(day));
  if (!week) return null;
  const { activities, links, periods, strength } = inputs;
  const setsOf = (s: CorrectedSession) => ({
    legs: legsWorked(s, strength),
    exercises: exercisesOf(s, strength),
    zone: inputs.workZones?.get(s.id),
  });
  const factsOf: FactsOf = (s) => ({
    zones: inputs.zones.get(s.id) ?? null,
    rpe: inputs.efforts.get(s.id) ?? null,
    ...setsOf(s),
  });
  const stateOf = (x: PlanWeek, facts: FactsOf) => weekState(plan, answers, x, activities, facts, links, today, inputs.moves, settings, inputs.replacements, inputs.added);
  const past = plan.weeks.filter((x) => addDays(x.monday, 6) < today).map((x) => stateOf(x, (s) => ({ ...NO_FACTS, ...setsOf(s) })));
  const current = stateOf(week, factsOf);
  return {
    current,
    past,
    targets: phaseTargets(plan, past, current, activities, periods, strength, settings),
    verdict: programVerdict(plan, past, activities, periods, today, strength, settings),
    paused: isTaggedDay(today, periods),
    factsOf,
  };
}
