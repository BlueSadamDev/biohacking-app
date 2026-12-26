// Semaine du programme (lot 7, étape 4 ; F14, points 5 et 6 ; docs/PREUVES.md, fiche L21). Calculs purs.
// - séances prévues, placées sur mes jours disponibles ;
// - chaque activité faite est rattachée à la séance prévue la plus proche, et jugée d'après son but ;
// - cibles de la phase et verdict du programme.
// Jamais de pourcentage affiché ; une donnée manquante donne « À compléter », pas un verdict inventé.

import type { CorrectedSession } from './activityCorrection';
import { addDays, dayKey, daysBetween, startOfWeek } from './dates';
import { isTaggedDay, type Period } from './periods';
import { climbFor, climbTargetOf, milestoneState, weekSessions, type Milestone, type PhaseKey, type Plan, type PlanLayout, type PlanWeek, type SessionKind, type SummitAnswers } from './program';
import { sessionMinutes } from './sessionEffort';
import { SETTINGS, type Settings } from './settings';
import type { StrengthEntry } from './strength';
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
export function plannedSessions(plan: Plan, answers: SummitAnswers, week: PlanWeek, settings: Settings = SETTINGS): PlannedSession[] {
  const p = settings.programWeek;
  if (week.unavailable || week.longMinutes <= 0) return [];
  const end = addDays(week.monday, 6);
  const milestone = plan.milestones.find((m) => m.by === end);
  const position = plan.weeks.filter((x) => x.phase === week.phase).findIndex((x) => x.monday === week.monday);
  const layout = layoutOf(plan, week.monday);
  const dayOf = (weekday: number) => addDays(week.monday, (weekday + 6) % 7);
  const long: Omit<PlannedSession, 'id' | 'day'> = {
    kind: 'long',
    minutes: week.longMinutes,
    climbM: milestone ? milestone.climbM : week.relief ? climbFor(week.longMinutes, climbTargetOf(answers, settings), settings) || null : null,
    packKg: !week.light && position % p.packEveryWeeks === 0 ? packFor(week.phase, answers.packKg, settings) : null,
    fixed: week.relief ? 'relief' : milestone ? 'walk' : null,
  };
  const longDay = dayOf(layout.longDay);
  let longs: PlannedSession[] = [{ ...long, id: `${week.monday}-long`, day: longDay }];
  if (milestone?.kind === 'two-days') {
    // Deux jours d'affilée, dans la même semaine : le jour long et le suivant (samedi et dimanche au plus tard).
    const first = longDay === end ? addDays(end, -1) : longDay;
    longs = [first, addDays(first, 1)].map((day, i) => ({ ...long, minutes: milestone.minutes, id: `${week.monday}-long${i ? '-2' : ''}`, day }));
  }

  const taken = new Set(longs.map((x) => x.day));
  const free = layout.weekdays.map(dayOf).filter((d) => !taken.has(d)).sort();
  const rest = week.minutes - longs.reduce((sum, x) => sum + x.minutes, 0);
  const others = weekSessions({ ...answers, weekdays: layout.weekdays }, settings).filter((k) => k !== 'long');
  const kinds = keepFitting(others, Math.min(free.length, Math.floor(rest / p.minSessionMinutes)));
  const durations = split(kinds, rest, settings);
  const days = placeSessions(kinds, free, longs.map((x) => x.day), plan.recovery, !!layout.weekendEndurance, settings);
  let endurance = 0;
  const placed = kinds.map((kind, i): PlannedSession => {
    const suffix = kind === 'endurance' && endurance++ > 0 ? `-${endurance}` : '';
    return { id: `${week.monday}-${kind}${suffix}`, kind, day: days[i], minutes: durations[i], climbM: null, packKg: null, fixed: null };
  });
  return [...placed, ...longs].sort((a, b) => a.day.localeCompare(b.day));
}

/** Pas assez de temps pour tout : l'endurance en double part d'abord, puis la force, puis la montée. */
function keepFitting(kinds: readonly SessionKind[], count: number): SessionKind[] {
  const priority: SessionKind[] = ['endurance', 'climb', 'legs'];
  const unique = priority.filter((k) => kinds.includes(k));
  const extra = Array<SessionKind>(Math.max(0, kinds.length - unique.length)).fill('endurance');
  return [...unique, ...extra].slice(0, Math.max(0, count));
}

function split(kinds: readonly SessionKind[], total: number, settings: Settings): number[] {
  const p = settings.programWeek;
  if (kinds.length === 0) return [];
  const even = total / kinds.length;
  const legs = kinds.filter((k) => k === 'legs').length;
  const legsMinutes = kinds.length > legs ? Math.min(even, p.legsMaxMinutes) : even;
  const others = kinds.length > legs ? (total - legs * legsMinutes) / (kinds.length - legs) : 0;
  return kinds.map((k) => round5(k === 'legs' ? legsMinutes : others));
}

/** Jours qui espacent le mieux les séances exigeantes, d'après ma récupération par sport quand elle est connue. */
function placeSessions(kinds: readonly SessionKind[], free: readonly string[], longDays: readonly string[], recovery: Plan['recovery'], weekendEndurance: boolean, settings: Settings): string[] {
  const p = settings.programWeek;
  const need = (kind: SessionKind) => (kind === 'endurance' ? 1 : (recovery[kind] ?? p.hardGapDays));
  // Jours jusqu'à la séance suivante, semaine après semaine.
  const gap = (from: string, to: string) => (daysBetween(from, to) + 7) % 7 || 7;
  let best: { cost: number; days: string[] } = { cost: Infinity, days: [] };
  const visit = (chosen: string[]) => {
    if (chosen.length === kinds.length) {
      const all = [...kinds.map((kind, i) => ({ kind, day: chosen[i] })), ...longDays.map((day) => ({ kind: 'long' as SessionKind, day }))];
      let cost = 0;
      for (const a of all) {
        // Week-end gardé pour l'endurance : elle y va d'abord, la montée et la force restent en semaine si possible.
        if (weekendEndurance && a.kind !== 'long' && daysBetween(startOfWeek(a.day), a.day) >= 5) cost += a.kind === 'endurance' ? -30 : 100;
        for (const b of all) {
          if (a === b) continue;
          const days = gap(a.day, b.day);
          cost += 1 / days;
          if (b.kind !== 'endurance') cost += 10 * Math.max(0, need(a.kind) - days);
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
};

/** L'activité face au but prévu. */
export function judge(s: CorrectedSession, planned: Pick<PlannedSession, 'kind' | 'minutes' | 'climbM' | 'fixed'>, facts: SessionFacts, settings: Settings = SETTINGS): Match {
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
  if (planned.kind === 'endurance') {
    const hard = hardShare(facts.zones);
    if (hard === null && facts.rpe === null) return { verdict: 'incomplete', reason: 'no-effort' };
    if (hard !== null ? hard > p.maxHardShare : (facts.rpe ?? 0) > p.easyMaxRpe) return { verdict: 'partial', reason: 'intense' };
  }
  return { verdict: 'equivalent', reason: 'served' };
}

function hardShare(zones: ZoneMinutes | null): number | null {
  const total = zones?.reduce((a, b) => a + b, 0) ?? 0;
  return zones && total > 0 ? (zones[2] + zones[3] + zones[4]) / total : null;
}

/** Le type sert-il ce but : tout à fait, en partie, ou une réponse déjà connue. */
function goalFit(s: CorrectedSession, planned: Pick<PlannedSession, 'kind' | 'fixed'>, facts: SessionFacts, settings: Settings): 'full' | 'partial' | Match {
  const p = settings.programWeek;
  const { full, partial } = p.goals[planned.kind];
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
  if (planned.kind === 'legs' && type === 70) {
    if (facts.legs === null) return { verdict: 'incomplete', reason: 'no-sets' };
    return facts.legs ? 'full' : other;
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
  s.kind === 'long' && all.filter((x) => x.kind === 'long').length > 1;

/** Déplacer une séance ; si le jour est pris, les deux s'échangent. */
export function moveSession(state: WeekState, id: string, day: string): [string, string][] {
  const session = state.sessions.find((s) => s.id === id);
  if (!session) return [];
  const other = state.sessions.find((s) => s.day === day && s.id !== id);
  return [[id, day], ...(other ? [[other.id, session.day] as [string, string]] : [])];
}

/** Deux séances exigeantes deux jours de suite dans la semaine (hors étape sur deux jours). */
export function hardInARow(sessions: readonly PlannedSession[]): boolean {
  const hard = sessions.filter((s) => s.kind !== 'endurance' && !isPaired(s, sessions));
  return hard.some((a) => hard.some((b) => daysBetween(a.day, b.day) === 1));
}

/** Rattachement fait par moi : une séance prévue, ou null pour « aucune ». */
export type ProgramLinks = ReadonlyMap<string, string | null>;
export type PlannedState = PlannedSession & { activity: CorrectedSession | null; match: Match | null; passed: boolean };
export type WeekState = {
  week: PlanWeek;
  sessions: PlannedState[];
  /** Activités de la semaine sans séance prévue. */
  others: CorrectedSession[];
};
export type FactsOf = (s: CorrectedSession) => SessionFacts;

const RANK: Record<MatchVerdict, number> = { equivalent: 0, incomplete: 0, partial: 1, other: 2 };
/** Le but a été servi, au moins en partie (une donnée manquante ne compte pas contre moi). */
export const isServed = (s: PlannedState): boolean => !!s.match && s.match.verdict !== 'other';

/** Semaine : chaque activité va à la séance prévue la plus proche (même but, puis même jour) ; mon choix l'emporte. */
export function weekState(
  plan: Plan,
  answers: SummitAnswers,
  week: PlanWeek,
  activities: readonly CorrectedSession[],
  factsOf: FactsOf,
  links: ProgramLinks,
  today: string,
  moves: ProgramMoves = new Map(),
  settings: Settings = SETTINGS,
): WeekState {
  const p = settings.programWeek;
  const planned = plannedSessions(plan, answers, week, settings)
    .map((x) => ({ ...x, day: moves.get(x.id) ?? x.day }))
    .sort((a, b) => a.day.localeCompare(b.day));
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
  // 2. Les autres, du meilleur accord au moins bon.
  const pairs = inWeek
    .filter((s) => !links.has(s.id))
    .flatMap((activity) =>
      planned.map((target) => ({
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
    })),
    others: inWeek.filter((s) => !used.has(s.id)),
  };
}

export type WeekFocus =
  | { state: 'unavailable' | 'done' }
  | { state: 'long' | 'next'; session: PlannedState };

/** Ce qui compte pour la suite de la semaine : la sortie longue d'abord, puis la prochaine séance. */
export function weekFocus(state: WeekState): WeekFocus {
  if (state.sessions.length === 0) return { state: 'unavailable' };
  const left = state.sessions.filter((s) => !isServed(s) && !s.passed);
  const long = left.find((s) => s.kind === 'long');
  if (long) return { state: 'long', session: long };
  return left.length ? { state: 'next', session: left[0] } : { state: 'done' };
}

/** Séances d'une semaine finie, sans les jours de période. */
function served(state: WeekState, periods: readonly Period[]): { done: number; planned: number } {
  const counted = state.sessions.filter((s) => !isTaggedDay(s.day, periods));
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
};

/** Cibles de la phase en cours : au plus quatre. */
export function phaseTargets(
  plan: Plan,
  states: readonly WeekState[],
  current: WeekState,
  activities: readonly CorrectedSession[],
  periods: readonly Period[],
  settings: Settings = SETTINGS,
): PhaseTargets {
  const phase = plan.phases.find((x) => x.key === current.week.phase);
  const inPhase = activities.filter((s) => phase && dayKey(s.start) >= phase.start && dayKey(s.start) <= phase.end);
  const walks = inPhase.filter((s) => settings.program.walkTypes.includes(s.exerciseType));
  const weeks = plan.weeks.filter((x) => x.phase === current.week.phase);
  const { endurance } = settings.programWeek.goals;
  const goalOf = (kind: SessionKind) => current.sessions.filter((s) => (kind === 'legs' ? s.kind === 'legs' : s.kind !== 'legs'));
  const target = (value: number, goal: number) => (goal > 0 ? { value: Math.round(value), target: goal } : null);
  const climbGoal = Math.max(0, ...plan.milestones.filter((m) => m.phase === current.week.phase).map((m) => m.climbM ?? 0));
  const complete = states.map((s) => served(s, periods)).filter((s) => s.planned > 0);
  const inWeek = activities.filter((s) => startOfWeek(dayKey(s.start)) === current.week.monday);
  const legs = goalOf('legs');
  return {
    endurance: target(
      inWeek.filter((s) => [...endurance.full, 68].includes(s.exerciseType)).reduce((sum, s) => sum + sessionMinutes(s), 0),
      goalOf('endurance').reduce((sum, s) => sum + s.minutes, 0),
    ),
    longest: target(Math.max(0, ...walks.map(sessionMinutes)), Math.max(0, ...weeks.map((x) => x.longMinutes))),
    climb: target(Math.max(0, ...walks.map((s) => s.elevationM ?? 0)), climbGoal),
    legs: climbGoal > 0 ? null : target(legs.filter(isServed).length, legs.length),
    regular: target(complete.filter((s) => s.done / s.planned >= settings.programWeek.regularShare).length, complete.length),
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
  settings: Settings = SETTINGS,
): ProgramVerdict | null {
  const p = settings.programWeek;
  const recent = states
    .map((s) => served(s, periods))
    .filter((s) => s.planned > 0)
    .slice(-p.verdictWeeks);
  const passed = plan.milestones.filter((m) => m.by < today);
  const missed = passed.filter((m) => isMissed(plan, m, activities, periods, today, settings)).length;
  if (recent.length === 0 && passed.length === 0) return null;
  const planned = recent.reduce((sum, s) => sum + s.planned, 0);
  const share = planned > 0 ? recent.reduce((sum, s) => sum + s.done, 0) / planned : 1;
  if (missed >= p.reviewMilestones || share < p.reviewShare) return 'review';
  return missed > 0 || share < p.regularShare ? 'late' : 'on-track';
}

/** Étape encore manquante : faite plus tard, elle compte ; tombée pendant une période, elle n'est pas en retard. */
function isMissed(plan: Plan, m: Milestone, activities: readonly CorrectedSession[], periods: readonly Period[], today: string, settings: Settings): boolean {
  const start = plan.phases.find((x) => x.key === m.phase)?.start ?? plan.start;
  const week = Array.from({ length: 7 }, (_, i) => addDays(m.by, -i));
  if (week.some((d) => isTaggedDay(d, periods))) return false;
  return milestoneState({ ...m, by: today }, start, activities, today, settings) === 'todo';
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
};

/** Squat ou soulevé de terre notés pour cette séance ; null : rien n'a été saisi. */
export function legsWorked(s: CorrectedSession, entries: readonly StrengthEntry[]): boolean | null {
  const day = dayKey(s.start);
  const mine = entries.filter((e) => e.sessionId === s.id || (e.sessionId === null && e.date === day));
  if (mine.length === 0) return null;
  return mine.some((e) => !e.skipped && (e.exercise === 'squat' || e.exercise === 'deadlift'));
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
export function programWeekView(plan: Plan, answers: SummitAnswers, inputs: ProgramWeekInputs, day: string, today: string, settings: Settings = SETTINGS): ProgramWeekView | null {
  const week = plan.weeks.find((x) => x.monday === startOfWeek(day));
  if (!week) return null;
  const { activities, links, periods, strength } = inputs;
  const factsOf: FactsOf = (s) => ({
    zones: inputs.zones.get(s.id) ?? null,
    rpe: inputs.efforts.get(s.id) ?? null,
    legs: legsWorked(s, strength),
  });
  const stateOf = (x: PlanWeek, facts: FactsOf) => weekState(plan, answers, x, activities, facts, links, today, inputs.moves, settings);
  const past = plan.weeks.filter((x) => addDays(x.monday, 6) < today).map((x) => stateOf(x, (s) => ({ ...NO_FACTS, legs: legsWorked(s, strength) })));
  const current = stateOf(week, factsOf);
  return {
    current,
    past,
    targets: phaseTargets(plan, past, current, activities, periods, settings),
    verdict: programVerdict(plan, past, activities, periods, today, settings),
    paused: isTaggedDay(today, periods),
    factsOf,
  };
}
