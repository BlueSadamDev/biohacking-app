// Semaine du programme : séances placées, activités proches, cibles et verdict. Données fictives.

import type { CorrectedSession } from './activityCorrection';
import { addDays, daysBetween, startOfWeek } from './dates';
import { buildPlan, type Baseline, type Plan, type SummitAnswers } from './program';
import {
  hardInARow,
  isServed,
  judge,
  moveDays,
  moveSession,
  packFor,
  plannedSessions,
  programVerdict,
  extraWarning,
  programWeekView,
  rebalanceChoices,
  stillPlanned,
  weekFocus,
  weekState,
  type PlannedSession,
  type ProgramWeekInputs,
  type SessionFacts,
} from './programWeek';
import type { Replacement } from './programReplace';
import { weekCount } from './texts/programWeek';
import type { StrengthEntry } from './strength';

const ANSWERS: SummitAnswers = {
  name: 'Sommet fictif', date: '2027-09-13', altitudeM: 4000, days: 2, climbM: 1000, hours: 6, weekdays: [2, 3, 4, 6], longDay: 6,
  kept: [], unavailable: [], pain: 'none', medicalOk: true, guide: 'yes', longestMinutes: 240, altitudeExperience: 'several',
  gear: true, climbPlaces: ['stairs'], relief: 'some', packKg: 8,
};
const BASE: Baseline = { weeklyMinutes: 240, longestWalk: 120, types: [] };
const PLAN = buildPlan(ANSWERS, BASE, '2027-03-24') as Plan;
const FIRST = PLAN.weeks[0];
const NONE: SessionFacts = { zones: null, rpe: null, legs: null };

let count = 0;
const activity = (day: string, minutes: number, exerciseType: number, elevationM?: number): CorrectedSession => {
  const [y, m, d] = day.split('-').map(Number);
  const start = new Date(y, m - 1, d, 18).getTime();
  return { id: `a${count++}`, start, end: start + minutes * 60_000, exerciseType, origin: 'test', ...(elevationM !== undefined && { elevationM }) };
};
const planned = (extra: Partial<PlannedSession>): PlannedSession => ({
  id: 'x', kind: 'endurance', day: '2027-03-31', minutes: 50, climbM: null, packKg: null, fixed: null, ...extra,
});
const sets = (sessionId: string, exercise: StrengthEntry['exercise'], date = '2027-04-01'): StrengthEntry =>
  ({ id: `${sessionId}-${exercise}`, sessionId, date, exercise, loadKg: 50, reps: 5, skipped: false }) as StrengthEntry;

describe('séances prévues', () => {
  it('première semaine : quatre séances sur mes jours, la longue le samedi', () => {
    const list = plannedSessions(PLAN, ANSWERS, FIRST);
    expect(list.map((s) => s.kind).sort()).toEqual(['climb', 'endurance', 'legs', 'long']);
    expect(list.map((s) => s.day)).toEqual(['2027-03-30', '2027-03-31', '2027-04-01', '2027-04-03']);
    expect(list.at(-1)?.kind).toBe('long');
    // La montée et la force ne se suivent pas.
    expect(list[1].kind).toBe('endurance');
  });

  it('toutes les semaines : durée du plan respectée, jours distincts, identifiants uniques', () => {
    for (const extra of [{}, { hours: 3 }, { weekdays: [0, 1, 2, 3, 4, 5, 6], longDay: 0, hours: 10 }, { weekdays: [6, 0], longDay: 0 }, { pain: 'knee' as const, relief: 'many' as const }]) {
      const a = { ...ANSWERS, ...extra };
      const plan = buildPlan(a, BASE, '2027-03-24') as Plan;
      for (const week of plan.weeks) {
        const list = plannedSessions(plan, a, week);
        expect(new Set(list.map((s) => s.id)).size).toBe(list.length);
        expect(new Set(list.map((s) => s.day)).size).toBe(list.length);
        expect(list.every((s) => startOfWeek(s.day) === week.monday)).toBe(true);
        expect(list.reduce((sum, s) => sum + s.minutes, 0)).toBeLessThanOrEqual(week.minutes + 10);
        expect(list.every((s) => s.minutes >= 30)).toBe(true);
        expect(list.some((s) => s.kind === 'long')).toBe(true);
      }
    }
  });

  it('deux jours d’affilée : deux sorties, qui valident l’étape', () => {
    const m = PLAN.milestones.find((x) => x.kind === 'two-days');
    const week = PLAN.weeks.find((x) => addDays(x.monday, 6) === m?.by);
    const longs = week ? plannedSessions(PLAN, ANSWERS, week).filter((s) => s.kind === 'long') : [];
    expect(longs).toHaveLength(2);
    expect(daysBetween(longs[0].day, longs[1].day)).toBe(1);
    expect(longs.every((s) => s.fixed === 'relief' && s.minutes === m?.minutes && s.climbM === m?.climbM)).toBe(true);
  });

  it('récupération connue : la séance exigeante suivante attend plus longtemps', () => {
    const a = { ...ANSWERS, weekdays: [1, 2, 3, 4, 5, 6], climbPlaces: [] };
    const dayOfLegs = (legs: number) => {
      const plan = buildPlan(a, { ...BASE, recovery: { legs } }, '2027-03-24') as Plan;
      const list = plannedSessions(plan, a, plan.weeks[0]);
      const long = list.find((s) => s.kind === 'long') as PlannedSession;
      return daysBetween((list.find((s) => s.kind === 'legs') as PlannedSession).day, long.day);
    };
    expect(dayOfLegs(4)).toBeGreaterThanOrEqual(4);
  });

  it('semaine indisponible : rien ; sac : du quart au poids du jour J', () => {
    expect(plannedSessions(PLAN, ANSWERS, { ...FIRST, unavailable: true, minutes: 0, longMinutes: 0 })).toEqual([]);
    expect([packFor('foundation', 8), packFor('development', 8), packFor('specific', 8), packFor('specific', null)]).toEqual([null, 2, 8, null]);
  });
});

describe('activité proche', () => {
  const easy: SessionFacts = { ...NONE, zones: [10, 35, 5, 0, 0] };
  const hard: SessionFacts = { ...NONE, zones: [2, 10, 20, 15, 3] };

  it('endurance douce : durée, intensité, type', () => {
    const p = planned({});
    expect(judge(activity('2027-03-31', 45, 56), p, easy)).toEqual({ verdict: 'equivalent', reason: 'served' });
    expect(judge(activity('2027-03-31', 45, 56), p, hard)).toEqual({ verdict: 'partial', reason: 'intense' });
    expect(judge(activity('2027-03-31', 25, 56), p, easy)).toEqual({ verdict: 'partial', reason: 'short' });
    expect(judge(activity('2027-03-31', 15, 56), p, easy)).toEqual({ verdict: 'other', reason: 'too-short' });
    expect(judge(activity('2027-03-31', 55, 1001), p, hard)).toEqual({ verdict: 'partial', reason: 'near-type' });
    expect(judge(activity('2027-03-31', 50, 83), p, easy)).toEqual({ verdict: 'other', reason: 'other-type' });
  });

  it('sans fréquence cardiaque : la note d’effort, sinon à compléter', () => {
    const run = activity('2027-03-31', 45, 56);
    expect(judge(run, planned({}), { ...NONE, rpe: 3 }).verdict).toBe('equivalent');
    expect(judge(run, planned({}), { ...NONE, rpe: 8 })).toEqual({ verdict: 'partial', reason: 'intense' });
    expect(judge(run, planned({}), NONE)).toEqual({ verdict: 'incomplete', reason: 'no-effort' });
  });

  it('montée : escaliers, marche qui monte vraiment, randonnée sans montée connue', () => {
    const p = planned({ kind: 'climb' });
    expect(judge(activity('2027-03-31', 50, 68), p, NONE).verdict).toBe('equivalent');
    expect(judge(activity('2027-03-31', 60, 79, 300), p, NONE).verdict).toBe('equivalent');
    expect(judge(activity('2027-03-31', 60, 79, 20), p, NONE).verdict).toBe('partial');
    expect(judge(activity('2027-03-31', 60, 37), p, NONE)).toEqual({ verdict: 'incomplete', reason: 'no-climb' });
  });

  it('sortie en relief : rien ne la remplace, et la montée compte', () => {
    const p = planned({ kind: 'long', minutes: 180, climbM: 600, fixed: 'relief' });
    expect(judge(activity('2027-03-31', 180, 37, 600), p, NONE).verdict).toBe('equivalent');
    expect(judge(activity('2027-03-31', 180, 37, 200), p, NONE)).toEqual({ verdict: 'partial', reason: 'low-climb' });
    expect(judge(activity('2027-03-31', 180, 37), p, NONE)).toEqual({ verdict: 'incomplete', reason: 'no-climb' });
    expect(judge(activity('2027-03-31', 180, 1002, 600), p, NONE)).toEqual({ verdict: 'other', reason: 'relief-only' });
    expect(judge(activity('2027-03-31', 180, 56), { ...p, fixed: null, climbM: null }, NONE).verdict).toBe('equivalent');
  });

  it('force des jambes : il faut un squat ou un soulevé de terre', () => {
    const p = planned({ kind: 'legs', minutes: 45 });
    const gym = activity('2027-04-01', 60, 70);
    expect(judge(gym, p, NONE)).toEqual({ verdict: 'incomplete', reason: 'no-sets' });
    expect(judge(gym, p, { ...NONE, legs: true }).verdict).toBe('equivalent');
    expect(judge(gym, p, { ...NONE, legs: false }).verdict).toBe('other');
  });
});

describe('semaine en cours', () => {
  const facts = () => ({ ...NONE, rpe: 3, legs: true });
  const state = (list: CorrectedSession[], links = new Map<string, string | null>(), today = '2027-04-02') =>
    weekState(PLAN, ANSWERS, FIRST, list, facts, links, today);
  const endurance = () => plannedSessions(PLAN, ANSWERS, FIRST).find((s) => s.kind === 'endurance') as PlannedSession;

  it('même but d’abord, puis même jour ; une activité ne sert qu’une fois', () => {
    const stairs = activity('2027-03-31', 90, 68);
    const run = activity('2027-03-30', 90, 56);
    const s = state([stairs, run]);
    expect(s.sessions.find((x) => x.kind === 'climb')?.activity).toBe(stairs);
    expect(s.sessions.find((x) => x.kind === 'endurance')?.activity).toBe(run);
    expect(s.others).toEqual([]);
  });

  it('trop loin dans la semaine, trop courte ou d’une autre semaine : pas rattachée', () => {
    const late = activity('2027-04-04', 60, 8);
    const s = state([late, activity('2027-03-31', 10, 56), activity('2027-04-06', 60, 56)]);
    expect(s.sessions.every((x) => x.activity?.id !== late.id || x.kind === 'long')).toBe(true);
    expect(state([activity('2027-03-31', 10, 56)]).others).toEqual([]);
  });

  it('mon rattachement l’emporte, « aucune » aussi', () => {
    const run = activity('2027-03-31', 90, 56);
    const legsId = `${FIRST.monday}-legs`;
    expect(state([run], new Map([[run.id, legsId]])).sessions.find((x) => x.id === legsId)).toMatchObject({ activity: run, match: { verdict: 'other' } });
    const none = state([run], new Map([[run.id, null]]));
    expect(none.sessions.some((x) => x.activity)).toBe(false);
    expect(none.others).toEqual([run]);
  });

  it('la sortie longue d’abord, puis la prochaine séance, puis semaine faite', () => {
    expect(weekFocus(state([]))).toMatchObject({ state: 'long' });
    const long = activity('2027-04-03', 180, 37);
    expect(weekFocus(state([long], undefined, '2027-03-30'))).toMatchObject({ state: 'next', session: { day: '2027-03-30' } });
    expect(weekFocus(state([long], undefined, '2027-04-04'))).toEqual({ state: 'done' });
    expect(isServed(state([long]).sessions.at(-1)!)).toBe(true);
    expect(endurance().day).toBe('2027-03-31');
  });
});

describe('cibles et verdict', () => {
  const inputs = (activities: CorrectedSession[], extra: Partial<ProgramWeekInputs> = {}): ProgramWeekInputs => ({
    activities, periods: [], links: new Map(), moves: new Map(), strength: activities.filter((a) => a.exerciseType === 70).map((a) => sets(a.id, 'squat')),
    zones: new Map(), efforts: new Map(), ...extra,
  });
  const TYPE: Record<string, number> = { endurance: 56, climb: 68, legs: 70, long: 37 };
  /** Tout le plan fait jusqu'à ce jour, sauf les semaines listées. */
  const follow = (until: string, skip: string[] = []) =>
    PLAN.weeks
      .filter((week) => !skip.includes(week.monday))
      .flatMap((week) => plannedSessions(PLAN, ANSWERS, week))
      .filter((s) => s.day < until)
      .map((s) => activity(s.day, s.minutes, TYPE[s.kind], s.climbM ?? undefined));
  const view = (today: string, list: CorrectedSession[], extra?: Partial<ProgramWeekInputs>) => programWeekView(PLAN, ANSWERS, inputs(list, extra), today, today)!;

  it('plan suivi : dans les temps toute la durée, semaines toutes régulières', () => {
    for (let i = 1; i < PLAN.weeks.length; i++) {
      const today = PLAN.weeks[i].monday;
      const v = view(today, follow(today));
      expect(v.verdict).toBe('on-track');
      expect(v.targets.regular).toEqual({ value: i, target: i });
    }
  });

  it('trop tôt : pas de verdict ni de semaines régulières', () => {
    const v = view('2027-04-01', []);
    expect(v.verdict).toBeNull();
    expect(v.targets.regular).toBeNull();
    expect(v.targets.longest?.value).toBe(0);
  });

  it('une semaine manquée : un peu en retard ; rien de fait : à revoir', () => {
    const today = '2027-04-26';
    expect(view(today, follow(today, ['2027-04-05', '2027-04-12'])).verdict).toBe('late');
    expect(view(today, []).verdict).toBe('review');
  });

  it('période : rien n’est compté en retard', () => {
    const today = '2027-04-26';
    const periods = [{ id: 'p', type: 'sick' as const, start: '2027-04-05', end: '2027-04-18' }];
    expect(view(today, follow(today, ['2027-04-05', '2027-04-12']), { periods }).verdict).toBe('on-track');
    expect(view('2027-04-10', [], { periods }).paused).toBe(true);
  });

  it('étape manquée puis faite plus tard : plus en retard', () => {
    const by = PLAN.milestones[0].by;
    const today = addDays(by, 1);
    const short = follow(today).map((s) => (s.exerciseType === 37 ? { ...s, end: s.start + 60 * 60_000 } : s));
    expect(programVerdict(PLAN, [], short, [], today)).toBe('late');
    const later = addDays(by, 5);
    expect(programVerdict(PLAN, [], [...short, activity(addDays(by, 4), PLAN.milestones[0].minutes, 79)], [], later)).toBe('on-track');
  });

  it('cibles de la phase : semaine, plus longue sortie, montée', () => {
    const start = PLAN.phases[1].start;
    const list = [activity(start, 60, 8), activity(addDays(start, 1), 100, 37, 250), activity(addDays(start, 2), 60, 70)];
    const { targets } = view(addDays(start, 3), list);
    expect(targets.endurance?.value).toBe(160);
    expect(targets.longest?.value).toBe(100);
    expect(targets.climb?.value).toBe(250);
    expect(targets.legs).toBeNull();
    expect(targets.climb?.target).toBe(Math.max(...PLAN.milestones.filter((m) => m.phase === 'development').map((m) => m.climbM ?? 0)));
  });
});

describe('mon organisation', () => {
  const a = { ...ANSWERS, weekdays: [1, 2, 3, 4, 6, 0], weekendEndurance: true };

  it('week-end gardé pour l’endurance : sortie longue et endurance le week-end, montée et force en semaine', () => {
    const plan = buildPlan(a, BASE, '2027-03-24') as Plan;
    for (const week of plan.weeks) {
      const list = plannedSessions(plan, a, week);
      const weekend = list.filter((s) => s.day >= addDays(week.monday, 5));
      expect(weekend.every((s) => s.kind === 'long' || s.kind === 'endurance')).toBe(true);
      if (list.filter((s) => s.kind === 'long').length === 1 && list.length > 1) expect(weekend.map((s) => s.kind).sort()).toEqual(['endurance', 'long']);
    }
  });

  it('jour long en semaine : il passe au week-end seulement si un jour y est disponible', () => {
    const day = (weekdays: number[]) => {
      const x = { ...a, weekdays, longDay: 3 };
      const plan = buildPlan(x, BASE, '2027-03-24') as Plan;
      return plannedSessions(plan, x, plan.weeks[0]).find((s) => s.kind === 'long')?.day;
    };
    expect(day([1, 3, 0])).toBe('2027-04-04');
    expect(day([1, 3, 5])).toBe('2027-03-31');
  });

  it('un changement ne vaut qu’à partir de sa date', () => {
    const plan = { ...PLAN, layouts: [...PLAN.layouts, { from: '2027-04-05', weekdays: [1, 3, 5, 0], longDay: 0 }] };
    expect(plannedSessions(plan, ANSWERS, plan.weeks[0])).toEqual(plannedSessions(PLAN, ANSWERS, FIRST));
    expect(plannedSessions(plan, ANSWERS, plan.weeks[1]).at(-1)).toMatchObject({ kind: 'long', day: '2027-04-11' });
  });
});

describe('séance remplacée (lot 9)', () => {
  const endurance = plannedSessions(PLAN, ANSWERS, FIRST).find((s) => s.kind === 'endurance') as PlannedSession;
  const replacements = new Map([[endurance.id, { type: 71, intense: false }]]);
  const state = (list: CorrectedSession[]) =>
    weekState(PLAN, ANSWERS, FIRST, list, () => ({ ...NONE, rpe: 3 }), new Map(), '2027-04-02', new Map(), undefined, replacements);
  const found = (list: CorrectedSession[]) => state(list).sessions.find((s) => s.id === endurance.id)!;

  it('prend l’activité choisie à la place, même si elle ne sert pas le but, et le dit', () => {
    const stretching = activity(endurance.day, 50, 71);
    expect(found([stretching])).toMatchObject({ activity: stretching, match: { verdict: 'other' }, replacement: { type: 71 } });
  });

  it('sans elle, la séance reste à faire', () => {
    expect(found([])).toMatchObject({ activity: null, replacement: { type: 71 } });
  });
});

describe('rééquilibrer la semaine (lot 9)', () => {
  const list = plannedSessions(PLAN, ANSWERS, FIRST);
  const legs = list.find((s) => s.kind === 'legs')!;
  const endurance = list.find((s) => s.kind === 'endurance')!;
  const bike = { type: 8, intense: false };
  const state = (replacement: Replacement, done: CorrectedSession[] = []) =>
    weekState(PLAN, ANSWERS, FIRST, done, () => ({ ...NONE, rpe: 3, legs: true }), new Map(), FIRST.monday, new Map(), undefined, new Map([[legs.id, replacement]]));

  it('propose un jour libre, puis l’endurance douce pas encore faite', () => {
    const choices = rebalanceChoices(PLAN, state(bike), legs.id, FIRST.monday);
    expect(choices).toEqual([{ target: endurance.id }]);
    // Lundi fait partie des jours : il devient le jour libre.
    const open = { ...PLAN, layouts: [{ ...PLAN.layouts[0], weekdays: [1, 2, 3, 4, 6] }] };
    expect(rebalanceChoices(open, state(bike), legs.id, FIRST.monday)[0]).toEqual({ day: FIRST.monday });
  });

  it('jour ajouté : le but n’est compté qu’une fois et l’activité va à la nouvelle séance', () => {
    const squat = activity(FIRST.monday, 45, 70);
    const after = state({ ...bike, rebalance: { day: FIRST.monday } }, [squat]);
    expect(after.sessions.find((s) => s.id === `${legs.id}-again`)).toMatchObject({ kind: 'legs', day: FIRST.monday, activity: squat });
    expect(after.sessions.find((s) => s.id === legs.id)).toMatchObject({ movedAway: true, activity: null });
    expect(stillPlanned(after.sessions)).toHaveLength(list.length);
  });

  it('endurance remplacée : elle devient la force des jambes, et rien d’autre n’est proposé', () => {
    const after = state({ ...bike, rebalance: { target: endurance.id } });
    expect(after.sessions.find((s) => s.id === endurance.id)).toMatchObject({ kind: 'legs', day: endurance.day, received: true });
    expect(rebalanceChoices(PLAN, after, endurance.id, FIRST.monday)).toEqual([]);
    expect(stillPlanned(after.sessions)).toHaveLength(list.length - 1);
  });
});

describe('séance en plus', () => {
  const list = plannedSessions(PLAN, ANSWERS, FIRST);
  const long = list.find((s) => s.kind === 'long')!;
  const state = (done: CorrectedSession[], facts: Partial<SessionFacts> = {}) =>
    weekState(PLAN, ANSWERS, FIRST, done, () => ({ ...NONE, rpe: 3, ...facts }), new Map(), FIRST.monday);

  it('une activité qui ne sert aucune séance est comptée en plus', () => {
    const stretching = activity(FIRST.monday, 40, 71);
    const after = state([stretching]);
    expect(after.others).toEqual([stretching]);
    expect(weekCount(after)).toBe('1 en plus');
    expect(extraWarning(after)).toBeNull();
  });

  it('des jambes en plus la veille de la sortie longue sont signalées', () => {
    // Deux musculations le même jour : la seconde est en plus de la force des jambes.
    const day = addDays(long.day, -1);
    const after = state([activity(day, 45, 70), { ...activity(day, 30, 70), id: 'bis' }], { legs: true });
    expect(after.extras).toMatchObject([{ day, legs: true }]);
    expect(extraWarning(after)).toBe('legs-before-long');
  });

  it('une séance intense en plus qui dépasse le quart est signalée', () => {
    const run = activity(FIRST.monday, 240, 56);
    const after = weekState(PLAN, ANSWERS, FIRST, [run], () => ({ ...NONE, rpe: 8 }), new Map([[run.id, null]]), FIRST.monday);
    expect(extraWarning(after)).toBe('too-intense');
  });
});

describe('déplacer une séance', () => {
  const state = (list: CorrectedSession[] = [], moves = new Map<string, string>(), week = FIRST, today = '2027-03-31') =>
    weekState(PLAN, ANSWERS, week, list, () => ({ ...NONE, rpe: 3, legs: true }), new Map(), today, moves);

  it('sur un jour pris : les deux séances s’échangent ; sur un jour libre : une seule bouge', () => {
    const before = state();
    const long = before.sessions.find((s) => s.kind === 'long')!;
    const other = before.sessions.find((s) => s.day === '2027-04-01')!;
    const after = state([], new Map(moveSession(before, long.id, other.day)));
    expect(after.sessions.find((s) => s.id === long.id)?.day).toBe('2027-04-01');
    expect(after.sessions.find((s) => s.id === other.id)?.day).toBe('2027-04-03');
    expect(moveSession(before, long.id, '2027-04-04')).toEqual([[long.id, '2027-04-04']]);
  });

  it('jamais dans le passé, ni à la place d’une séance faite', () => {
    const run = activity('2027-03-31', 60, 56);
    const s = state([run], undefined, undefined, '2027-03-31');
    const long = s.sessions.find((x) => x.kind === 'long')!;
    expect(moveDays(s, long.id, '2027-03-31').map((x) => x.day)).toEqual(['2027-04-01', '2027-04-02', '2027-04-04']);
    expect(moveDays(s, s.sessions.find((x) => x.activity)!.id, '2027-03-31')).toEqual([]);
  });

  it('les deux jours d’affilée d’une étape restent ensemble', () => {
    const m = PLAN.milestones.find((x) => x.kind === 'two-days')!;
    const week = PLAN.weeks.find((x) => addDays(x.monday, 6) === m.by)!;
    const s = state([], undefined, week, week.monday);
    for (const x of s.sessions.filter((v) => v.kind === 'long')) expect(moveDays(s, x.id, week.monday)).toEqual([]);
    expect(moveDays(s, s.sessions[0].id, week.monday).some((d) => d.swapWith?.kind === 'long')).toBe(false);
  });

  it('signale deux séances exigeantes de suite', () => {
    expect(hardInARow([planned({ kind: 'legs', day: '2027-04-02' }), planned({ kind: 'long', day: '2027-04-03' })])).toBe(true);
    expect(hardInARow([planned({ kind: 'endurance', day: '2027-04-02' }), planned({ kind: 'long', day: '2027-04-03' })])).toBe(false);
  });
});
