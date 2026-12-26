// Ajustements du programme (lot 7, étape 5 ; F14, point 7). Calculs purs : une seule proposition à la fois, avec l'avant
// et l'après, jamais appliquée sans accord. Priorité : reprise après une période, semaine plus légère, retard, heures en plus.

import type { CorrectedSession } from './activityCorrection';
import { addDays, dayKey, daysBetween, startOfWeek } from './dates';
import type { Period } from './periods';
import { bestOneRm, extraHours, longTypesOf, nextMonday, rebuildPlan, type Goal, type Milestone, type Plan, type PlanWeek, type ProgramAnswers } from './program';
import type { ProgramWeekView } from './programWeek';
import { sessionMinutes } from './sessionEffort';
import { SETTINGS, type Settings } from './settings';
import type { StrengthEntry } from './strength';

export type AdjustmentKind = 'resume' | 'lighten' | 'late' | 'more-hours';
/** Décision déjà prise, une par semaine au plus. */
export type AdjustmentLog = { week: string; kind: AdjustmentKind; applied: boolean };
export type Adjustment = {
  kind: AdjustmentKind;
  /** Alerte à l'origine d'une semaine plus légère. */
  rule: string | null;
  /** Durée de la période finie (jours). */
  days: number | null;
  /** Première semaine modifiée. */
  from: string;
  answers: ProgramAnswers;
  plan: Plan;
  before: PlanWeek;
  after: PlanWeek;
};

export type AdjustInputs = {
  plan: Plan;
  answers: ProgramAnswers;
  view: ProgramWeekView;
  activities: readonly CorrectedSession[];
  periods: readonly Period[];
  /** Alertes récentes, hors fausses alertes. */
  alerts: readonly { rule: string; date: string }[];
  log: readonly AdjustmentLog[];
  /** Séries saisies (objectif force). */
  strength?: readonly StrengthEntry[];
};

/** Sorties (marches, ou courses pour une course) des 30 derniers jours, qui limitent la prochaine sortie longue. */
export function recentWalks(activities: readonly CorrectedSession[], goal: Goal, today: string, settings: Settings = SETTINGS): { day: string; minutes: number }[] {
  return activities
    .filter((s) => longTypesOf(goal, settings).includes(s.exerciseType) && daysBetween(dayKey(s.start), today) <= settings.program.longSessionWindowDays)
    .map((s) => ({ day: dayKey(s.start), minutes: sessionMinutes(s) }));
}

export function proposeAdjustment(i: AdjustInputs, today: string, settings: Settings = SETTINGS): Adjustment | null {
  const a = settings.programAdjust;
  const { plan, answers, view } = i;
  const from = nextMonday(today);
  const before = plan.weeks.find((x) => x.monday === from);
  if (today < plan.start || !before || view.paused || i.log.some((l) => l.week === startOfWeek(today))) return null;
  const walks = recentWalks(i.activities, plan.kind, today, settings);
  const make = (kind: AdjustmentKind, next: Plan, extra: Partial<Adjustment> = {}): Adjustment | null => {
    const after = next.weeks.find((x) => x.monday === from);
    return after ? { kind, rule: null, days: null, from, answers, plan: next, before, after, ...extra } : null;
  };

  // 1. Reprise : la période la plus récente, finie depuis peu, assez longue, et pas déjà traitée.
  const ended = i.periods
    .flatMap((x) => (x.end !== null && x.end < today && daysBetween(x.end, today) <= a.resumeWithinDays && x.end >= plan.start ? [{ ...x, end: x.end }] : []))
    .sort((x, y) => y.end.localeCompare(x.end))[0];
  if (ended && !i.log.some((l) => l.kind === 'resume' && addDays(l.week, 6) >= ended.end)) {
    const days = daysBetween(ended.start < plan.start ? plan.start : ended.start, ended.end) + 1;
    const share = a.resumeShares.findLast((x) => days >= x.days)?.share;
    if (share !== undefined && before.phase !== 'taper' && !before.unavailable) return make('resume', rebuildPlan(plan, answers, from, { share, walks }, settings), { days });
  }

  // 2. Semaine plus légère : fatigue ou charge trop haute, si la semaine qui vient n'est pas déjà allégée.
  const alert = i.alerts.find((x) => a.lightenRules.includes(x.rule) && daysBetween(x.date, today) < a.alertDays && x.date <= today);
  if (alert && !before.light && !before.unavailable && before.phase !== 'taper') {
    return make('lighten', rebuildPlan(plan, answers, from, { lightFirst: true, walks }, settings), { rule: alert.rule });
  }

  // 3. Retard important : la suite repart de ce que je fais vraiment.
  if (view.verdict === 'review' && before.phase !== 'taper') {
    const recent = view.past.slice(-settings.programWeek.verdictWeeks).map((x) => x.week.monday);
    const done = i.activities.filter((s) => recent.includes(startOfWeek(dayKey(s.start)))).reduce((sum, s) => sum + sessionMinutes(s), 0);
    const level = plan.weeks.filter((x) => x.monday < from).at(-1)?.level ?? before.level;
    const real = recent.length ? Math.max(settings.program.startFloorMinutes, done / recent.length) : level;
    const lifted = answers.goal === 'strength' ? bestOneRm(i.strength ?? [], answers.exercise, addDays(today, -settings.strength.stagnationDays), today) : 0;
    const oneRm = answers.goal === 'strength' ? { oneRm: lifted || answers.currentKg } : {};
    return make('late', rebuildPlan(plan, answers, from, { share: Math.min(1, real / level), walks, ...oneRm }, settings));
  }

  // 4. Le plan plafonne à ma limite, et je le tiens : proposer plus d'heures.
  const lastAsked = i.log.filter((l) => l.kind === 'more-hours').map((l) => l.week).sort().at(-1);
  const waited = !lastAsked || daysBetween(lastAsked, today) >= a.moreHoursEveryDays;
  const atLimit = before.level >= answers.hours * 60 * a.atLimitShare;
  if (view.verdict === 'on-track' && view.past.length >= a.moreHoursMinWeeks && atLimit && waited && before.phase !== 'taper') {
    const build = (x: ProgramAnswers) => rebuildPlan(plan, x, from, { walks }, settings);
    const hours = extraHours(answers, build, settings);
    if (hours !== null) return make('more-hours', build({ ...answers, hours }), { answers: { ...answers, hours } });
  }
  return null;
}

/** Étapes de contrôle qui changent : avant et après (null : retirée ou ajoutée). */
export function changedMilestones(before: Plan, after: Plan): { before: Milestone | null; after: Milestone | null }[] {
  const ids = [...new Set([...before.milestones, ...after.milestones].map((m) => m.id))];
  return ids
    .map((id) => ({ before: before.milestones.find((m) => m.id === id) ?? null, after: after.milestones.find((m) => m.id === id) ?? null }))
    .filter((x) => JSON.stringify(x.before) !== JSON.stringify(x.after));
}

export const longestOuting = (plan: Plan): number => Math.max(0, ...plan.weeks.map((x) => x.longMinutes));
