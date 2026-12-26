// Ajustements du programme : reprise, semaine plus légère, retard, heures en plus. Données fictives.

import type { CorrectedSession } from './activityCorrection';
import { addDays, daysBetween } from './dates';
import { buildPlan, extraHours, rebuildPlan, type Baseline, type Plan, type SessionKind, type ProgramAnswers, type SummitAnswers } from './program';
import { changedMilestones, longestOuting, proposeAdjustment, type AdjustInputs } from './programAdjust';
import { plannedSessions, programWeekView } from './programWeek';
import type { Period } from './periods';
import type { StrengthEntry } from './strength';

const ANSWERS: SummitAnswers = {
  name: 'Sommet fictif', date: '2027-09-13', altitudeM: 4000, days: 2, climbM: 1000, hours: 4, weekdays: [2, 3, 4, 6], longDay: 6,
  kept: [], unavailable: [], pain: 'none', medicalOk: true, guide: 'yes', longestMinutes: 240, altitudeExperience: 'several',
  gear: true, climbPlaces: ['stairs'], relief: 'some', packKg: 8,
};
const BASE: Baseline = { weeklyMinutes: 200, longestWalk: 120, types: [] };
const TODAY = '2027-03-24';
const build = (a: ProgramAnswers) => buildPlan(a, BASE, TODAY);
const PLAN = build(ANSWERS) as Plan;
const TYPE: Partial<Record<SessionKind, number>> = { endurance: 56, climb: 68, legs: 70, long: 37 };

const follow = (until: string, plan = PLAN): CorrectedSession[] =>
  plan.weeks
    .flatMap((week) => plannedSessions(plan, ANSWERS, week))
    .filter((s) => s.day < until)
    .map((s) => {
      const [y, m, d] = s.day.split('-').map(Number);
      const start = new Date(y, m - 1, d, 9).getTime();
      return { id: s.id, start, end: start + s.minutes * 60_000, exerciseType: TYPE[s.kind]!, origin: 'test', ...(s.climbM !== null && { elevationM: s.climbM }) };
    });

function propose(today: string, extra: Partial<AdjustInputs> = {}, list = follow(today)) {
  const strength = list.filter((s) => s.exerciseType === 70).map((s) => ({ id: s.id, sessionId: s.id, date: '', exercise: 'squat', loadKg: 50, reps: 5, skipped: false }) as StrengthEntry);
  const periods = extra.periods ?? [];
  const view = programWeekView(PLAN, ANSWERS, { activities: list, periods, links: new Map(), moves: new Map(), strength, zones: new Map(), efforts: new Map() }, today, today)!;
  return proposeAdjustment({ plan: PLAN, answers: ANSWERS, view, activities: list, periods, alerts: [], log: [], ...extra }, today);
}
const weekOf = (plan: Plan, monday: string) => plan.weeks.find((x) => x.monday === monday)!;

describe('heures au-delà de ma limite', () => {
  it('le plan aurait besoin de plus : il dit combien, jamais plus que la hausse permise', () => {
    const hours = extraHours(ANSWERS, build);
    expect(hours).toBe(8);
    const longer = build({ ...ANSWERS, hours: 8 }) as Plan;
    expect(longestOuting(longer)).toBeGreaterThan(longestOuting(PLAN));
    // Peu de semaines : la hausse de 10 % ne permet pas d'aller aussi haut.
    const soon = { ...ANSWERS, date: '2027-06-01' };
    expect(extraHours(soon, build)).toBeLessThan(8);
  });

  it('limite suffisante, ou volume qui ne l’atteint jamais : rien', () => {
    expect(extraHours({ ...ANSWERS, hours: 8 }, build)).toBeNull();
    expect(extraHours({ ...ANSWERS, date: '2027-04-12' }, build)).toBeNull();
  });

  it('en cours de route : proposé quand je tiens le plan au maximum, puis pas avant 4 semaines', () => {
    const today = '2027-05-12';
    const p = propose(today);
    expect(p).toMatchObject({ kind: 'more-hours', from: '2027-05-17' });
    expect(p!.answers.hours).toBeGreaterThan(4);
    expect(weekOf(p!.plan, '2027-06-07').level).toBeGreaterThan(240);
    expect(propose(today, { log: [{ week: '2027-05-03', kind: 'more-hours', applied: false }] })).toBeNull();
    expect(propose('2027-04-14')).toBeNull();
  });
});

describe('suite recalculée', () => {
  it('sans changement, le plan reste le même', () => {
    for (const i of [1, 5, 10, 16, 23]) {
      const from = PLAN.weeks[i].monday;
      const walks = PLAN.weeks.slice(0, i).map((x) => ({ day: addDays(x.monday, 6), minutes: x.longMinutes }));
      const same = rebuildPlan(PLAN, ANSWERS, from, { walks });
      expect(same.weeks.map((x) => [x.monday, x.phase, x.light])).toEqual(PLAN.weeks.map((x) => [x.monday, x.phase, x.light]));
      expect(same.weeks.slice(0, i)).toEqual(PLAN.weeks.slice(0, i));
      same.weeks.forEach((x, k) => expect(Math.abs(x.level - PLAN.weeks[k].level)).toBeLessThan(1));
    }
  });

  it('semaine plus légère : la date et les phases ne bougent pas, la suivante est 4 semaines après', () => {
    const p = propose('2027-04-07', { alerts: [{ rule: 'hrv-low', date: '2027-04-06' }] })!;
    expect(p.kind).toBe('lighten');
    expect(p.after.minutes).toBeLessThan(p.before.minutes);
    expect(p.after.light).toBe(true);
    expect(p.plan.phases).toEqual(PLAN.phases);
    const lights = p.plan.weeks.filter((x) => x.light).map((x) => x.monday);
    expect(daysBetween(lights[0], lights[1])).toBe(28);
  });

  it('déjà légère, alerte ancienne ou d’un autre sujet : rien', () => {
    expect(PLAN.weeks[3].light).toBe(true);
    expect(propose('2027-04-14', { alerts: [{ rule: 'hrv-low', date: '2027-04-13' }] })).toBeNull();
    expect(propose('2027-04-07', { alerts: [{ rule: 'hrv-low', date: '2027-04-01' }] })).toBeNull();
    expect(propose('2027-04-07', { alerts: [{ rule: 'protein-low', date: '2027-04-06' }] })).toBeNull();
  });
});

describe('reprise et retard', () => {
  const sick: Period = { id: 'p', type: 'sick', start: '2027-05-03', end: '2027-05-16' };

  it('après deux semaines d’arrêt : volume à 70 %, puis hausse progressive ; une seule fois', () => {
    const p = propose('2027-05-18', { periods: [sick] }, follow('2027-05-03'))!;
    expect(p).toMatchObject({ kind: 'resume', days: 14, from: '2027-05-24' });
    expect(p.after.level).toBeCloseTo(weekOf(PLAN, '2027-05-17').level * 0.7, 0);
    const levels = p.plan.weeks.filter((x) => x.monday >= p.from).map((x) => x.level);
    levels.slice(1).forEach((x, i) => expect(x).toBeLessThanOrEqual(levels[i] * 1.1 + 1e-6));
    expect(propose('2027-05-24', { periods: [sick], log: [{ week: '2027-05-17', kind: 'resume', applied: false }] }, follow('2027-05-03'))?.kind).not.toBe('resume');
  });

  it('période en cours ou courte : pas de reprise', () => {
    expect(propose('2027-05-10', { periods: [{ ...sick, end: null }] })).toBeNull();
    expect(propose('2027-05-06', { periods: [{ ...sick, end: '2027-05-04' }] })?.kind).not.toBe('resume');
  });

  it('retard important : la suite repart de ce que je fais, avec des étapes plus courtes', () => {
    const p = propose('2027-05-05', {}, [])!;
    expect(p.kind).toBe('late');
    expect(p.after.minutes).toBeLessThan(p.before.minutes);
    expect(changedMilestones(PLAN, p.plan).length).toBeGreaterThan(0);
  });

  it('au plus une proposition par semaine', () => {
    expect(propose('2027-05-05', { log: [{ week: '2027-05-03', kind: 'late', applied: false }] }, [])).toBeNull();
  });
});
