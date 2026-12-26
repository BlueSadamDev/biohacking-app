// Objectifs « Course » et « Force » (lot 7, étape 6 ; fiches L20 à L22). Données fictives.

import type { CorrectedSession } from './activityCorrection';
import { addDays } from './dates';
import {
  bestOneRm,
  buildPlan,
  completeAnswers,
  feasibility,
  milestoneState,
  prepItems,
  programBaseline,
  targetPace,
  weekSessions,
  type Baseline,
  type Plan,
  type ProgramAnswers,
  type ProgramDraft,
  type RaceAnswers,
  type StrengthAnswers,
} from './program';
import { proposeAdjustment } from './programAdjust';
import { judge, plannedSessions, programWeekView, type PlannedSession, type ProgramWeekInputs, type SessionFacts } from './programWeek';
import { SETTINGS } from './settings';
import type { StrengthEntry } from './strength';
import { gainText, goalFacts, milestoneText, phaseAim, reasonText } from './texts/program';
import { textProblems } from './texts/guard';
import { howText, KIND_TEXT, matchText, plannedDetail, setsText } from './texts/programWeek';

const TODAY = '2027-03-24';
const P = SETTINGS.program;
const COMMON: ProgramDraft = { hours: 5, weekdays: [2, 4, 6, 0], longDay: 0, pain: 'none', medicalOk: true };
const RACE: ProgramDraft = { ...COMMON, goal: 'race', name: 'Course fictive', date: '2027-08-22', distance: 'half', aim: 'easy', runs: 3, longestRunMinutes: 60, alreadyDone: true };
const LIFT: ProgramDraft = { ...COMMON, goal: 'strength', date: '2027-06-20', exercise: 'squat', currentKg: 100, targetKg: 110, experience: 'some', sessions: 2, equipment: 'gym' };
const BASE: Baseline = { weeklyMinutes: 150, longestWalk: 90, types: [], longestRun: 50 };
const race = (d: ProgramDraft = {}) => completeAnswers({ ...RACE, ...d }) as RaceAnswers;
const lift = (d: ProgramDraft = {}) => completeAnswers({ ...LIFT, ...d }) as StrengthAnswers;
const plan = (a: ProgramAnswers, base = BASE) => buildPlan(a, base, TODAY) as Plan;
const all = (a: ProgramAnswers, p = plan(a)) => p.weeks.map((w) => ({ week: w, sessions: plannedSessions(p, a, w) }));

let n = 0;
function activity(day: string, minutes: number, exerciseType: number, distanceM?: number): CorrectedSession {
  const [y, m, d] = day.split('-').map(Number);
  const start = new Date(y, m - 1, d, 10).getTime();
  const watch = distanceM === undefined ? undefined : { ids: ['x'], type: 56, distanceM, elevationM: null, avgHr: null, packKg: null };
  return { id: `a${n++}`, start, end: start + minutes * 60_000, exerciseType, origin: 'test', ...(watch && { watch }) };
}
const set = (date: string, loadKg: number, reps: number, exercise: StrengthEntry['exercise'] = 'squat', sessionId: string | null = null): StrengthEntry => ({ id: n++, sessionId, date, exercise, loadKg, reps, skipped: false }) as unknown as StrengthEntry;

describe('réponses', () => {
  it('chaque objectif a ses questions ; les réponses d’un autre objectif ne restent pas', () => {
    expect(completeAnswers({ ...RACE, exercise: 'squat', altitudeM: 4000 })).toMatchObject({ goal: 'race', distance: 'half' });
    expect(race({ exercise: 'squat', altitudeM: 4000 })).not.toHaveProperty('altitudeM');
    expect(completeAnswers({ ...RACE, runs: undefined })).toBeNull();
    expect(completeAnswers({ ...LIFT, equipment: undefined })).toBeNull();
  });
  it('trail : distance et montée demandées, jamais de temps ; temps visé : durée demandée', () => {
    expect(completeAnswers({ ...RACE, distance: 'trail' })).toBeNull();
    expect(race({ distance: 'trail', trailKm: 30, trailClimbM: 1500, aim: 'time' }).aim).toBe('easy');
    expect(completeAnswers({ ...RACE, aim: 'time' })).toBeNull();
    expect(targetPace(race({ distance: '10k', aim: 'time', targetMinutes: 50 }))).toBe(300);
  });
  it('force : le nom vient de l’exercice, la charge visée dépasse celle d’aujourd’hui', () => {
    expect(lift({ targetKg: 112.5, longDay: undefined }).name).toBe('Squat 112,5 kg');
    expect(completeAnswers({ ...LIFT, targetKg: 100 })).toBeNull();
  });
});

it('résumé : un temps visé de moins d’une heure s’écrit en minutes', () => {
  expect(goalFacts(race({ distance: '10k', aim: 'time', targetMinutes: 50 }))).toContainEqual(['But', 'Finir en 50 min']);
});

describe('avis', () => {
  const verdict = (a: ProgramAnswers, weeks: number) => feasibility(a, weeks);
  it('course : semaines et heures selon la distance', () => {
    expect(verdict(race({ distance: '10k', hours: 2.5 }), 8).verdict).toBe('realistic');
    expect(verdict(race({ distance: '10k' }), 5)).toEqual({ verdict: 'unlikely', limits: ['weeks'] });
    expect(verdict(race({ hours: 3 }), 12)).toEqual({ verdict: 'tight', limits: ['hours'] });
    expect(verdict(race({ distance: 'marathon' }), 14).verdict).toBe('tight');
    expect(verdict(race({ distance: 'trail', trailKm: 30, trailClimbM: 0 }), 14).verdict).toBe('tight');
    expect(verdict(race({ distance: 'trail', trailKm: 15, trailClimbM: 500 }), 14).verdict).toBe('realistic');
  });
  it('course : douleur aux jambes, ou temps visé pour une première fois', () => {
    expect(verdict(race({ pain: 'knee' }), 20)).toEqual({ verdict: 'tight', limits: ['pain'] });
    expect(verdict(race({ aim: 'time', targetMinutes: 110, alreadyDone: false }), 20).limits).toEqual(['first']);
    expect(verdict(race({ alreadyDone: false }), 20).verdict).toBe('realistic');
  });
  it('force : hausse visée, moitié moins après 3 ans, matériel et douleur', () => {
    expect(verdict(lift(), 12).verdict).toBe('realistic');
    expect(verdict(lift({ targetKg: 120 }), 12)).toEqual({ verdict: 'tight', limits: ['gain'] });
    expect(verdict(lift({ targetKg: 121 }), 12).verdict).toBe('unlikely');
    expect(verdict(lift({ experience: 'long' }), 12).verdict).toBe('tight');
    expect(verdict(lift({ equipment: 'body' }), 12)).toEqual({ verdict: 'unlikely', limits: ['equipment'] });
    expect(verdict(lift({ pain: 'back' }), 12).limits).toEqual(['pain']);
    expect(verdict(lift({ pain: 'shoulder' }), 12).verdict).toBe('realistic');
  });
});

describe('plan de course', () => {
  it('sortie longue : +10 % au plus par rapport aux 30 derniers jours, jamais au-delà de la durée visée', () => {
    const { weeks } = plan(race({ distance: 'marathon' }));
    const longs = weeks.map((w) => w.longMinutes);
    longs.forEach((m, i) => {
      const recent = i === 0 ? [BASE.longestRun!] : [BASE.longestRun!, ...longs.slice(Math.max(0, i - 4), i)];
      // Les durées affichées sont arrondies aux 5 minutes du dessous : la vraie durée précédente est jusqu'à 5 minutes plus longue.
      expect(m).toBeLessThan((Math.max(...recent) + 5) * 1.1);
      expect(m).toBeLessThanOrEqual(P.race.longTargetMinutes.marathon);
    });
  });
  it('séances : les courses choisies, une intense au plus, 75 % du temps en douceur', () => {
    expect(weekSessions(race({ aim: 'finish' }), 'specific')).toEqual(['run', 'run', 'legs', 'long']);
    expect(weekSessions(race(), 'development')).not.toContain('intensity');
    expect(weekSessions(race(), 'specific')).toEqual(['run', 'intensity', 'legs', 'long']);
    expect(weekSessions(race({ runs: 2, aim: 'time', targetMinutes: 110 }), 'specific')).not.toContain('intensity');
    expect(weekSessions(race({ pain: 'knee' }), 'specific')).toEqual(['run', 'run', 'endurance', 'long']);
    const a = race({ aim: 'time', targetMinutes: 110 });
    const intense = all(a).filter(({ week, sessions }) => !week.light && week.minutes >= 150 && sessions.some((s) => s.kind === 'intensity'));
    expect(intense.length).toBeGreaterThan(0);
    for (const { week, sessions } of intense) {
      const minutes = sessions.filter((s) => s.kind === 'intensity').reduce((sum, s) => sum + s.minutes, 0);
      expect(minutes).toBeLessThanOrEqual(week.minutes * 0.25 + 5);
    }
  });
  it('aucune séance de course plus longue que la sortie longue, même avec beaucoup d’autres sports au départ', () => {
    const a = race({ distance: '10k' });
    for (const { week, sessions } of all(a, plan(a, { ...BASE, weeklyMinutes: 300 }))) {
      for (const s of sessions.filter((x) => x.kind === 'run' || x.kind === 'intensity')) expect(s.minutes).toBeLessThanOrEqual(Math.max(30, week.longMinutes));
    }
  });
  it('aucune séance le jour de l’épreuve ni après ; semaine sous ma limite d’heures', () => {
    for (const a of [race(), lift(), race({ date: '2027-08-18' })]) {
      for (const { week, sessions } of all(a)) {
        expect(sessions.every((s) => s.day < a.date)).toBe(true);
        expect(week.minutes).toBeLessThanOrEqual(a.hours * 60);
      }
    }
  });
  it('trail : dénivelé dans les sorties longues de la phase spécifique', () => {
    const a = race({ distance: 'trail', trailKm: 30, trailClimbM: 1500 });
    const specific = all(a).filter((x) => x.week.phase === 'specific' && !x.week.light);
    for (const { sessions } of specific) expect(sessions.find((s) => s.kind === 'long')!.climbM).toBeGreaterThan(0);
    expect(all(race()).every(({ sessions }) => sessions.every((s) => s.climbM === null))).toBe(true);
  });
  it('étapes : une course par phase, et l’allure visée vérifiée avec la distance de la montre', () => {
    const a = race({ distance: '10k', aim: 'time', targetMinutes: 50 });
    const steps = plan(a).milestones;
    expect(steps.map((m) => m.id)).toEqual(['foundation-run', 'development-run', 'specific-pace', 'specific-run']);
    const pace = steps[2];
    expect(milestoneText(pace)).toBe('Course de 5 km à 5 min 00 au km');
    const state = (list: CorrectedSession[], today = pace.by) => milestoneState(pace, addDays(pace.by, -20), list, today);
    expect(state([activity(pace.by, 25, 56, 5000)])).toBe('done');
    expect(state([activity(pace.by, 28, 56, 5000)])).toBe('todo');
    expect(state([activity(pace.by, 25, 56)])).toBe('no-distance');
    expect(state([], addDays(pace.by, 1))).toBe('missed');
    const long = steps[0];
    expect(milestoneState(long, addDays(long.by, -20), [activity(long.by, 200, 37)], long.by)).toBe('todo');
    expect(milestoneState(long, addDays(long.by, -20), [activity(long.by, long.minutes, 56)], long.by)).toBe('done');
  });
});

describe('plan de force', () => {
  it('1RM attendu : jamais en baisse, atteint la charge visée ; étapes en pas de 2,5 kg', () => {
    const p = plan(lift({ targetKg: 111 }));
    const kg = p.weeks.map((w) => w.oneRm!);
    kg.forEach((v, i) => expect(v).toBeGreaterThanOrEqual(kg[i - 1] ?? 100));
    expect(kg.at(-1)).toBeCloseTo(111);
    const steps = p.milestones.map((m) => m.kg!);
    expect(steps.at(-1)).toBe(111);
    steps.slice(0, -1).forEach((v) => expect(v % 2.5).toBe(0));
  });
  it('séries de la phase, plus légères la deuxième fois, moins nombreuses en semaine légère', () => {
    const weeks = all(lift());
    const lifts = (x: (typeof weeks)[number]) => x.sessions.filter((s) => s.kind === 'strength');
    expect(lifts(weeks[0]).map((s) => s.sets)).toEqual([{ sets: 3, reps: 8, kg: 70 }, { sets: 3, reps: 8, kg: 62.5 }]);
    expect(setsText(lifts(weeks[0])[0])).toBe('squat 3 × 8 à 70 kg');
    const light = weeks.find((x) => x.week.light)!;
    expect(lifts(light)[0].sets!.sets).toBeLessThan(3);
    expect(weekSessions(lift())).toEqual(['strength', 'strength', 'endurance', 'endurance']);
  });
  it('sans barre : ni charge ni étape ; douleur : exercice retiré', () => {
    const body = lift({ equipment: 'body' });
    expect(plan(body).milestones).toEqual([]);
    expect(all(body)[0].sessions[0].sets).toEqual({ sets: 3, reps: 8, kg: null });
    expect(all(lift({ pain: 'back' }))[0].sessions[0].sets).toBeUndefined();
  });
  it('étape atteinte avec mes séries saisies', () => {
    const [m] = plan(lift()).milestones;
    const state = (entries: StrengthEntry[]) => milestoneState(m, '2027-03-29', [], m.by, entries);
    expect(state([set('2027-04-10', 95, 3)])).toBe('done');
    expect(state([set('2027-04-10', 80, 3)])).toBe('todo');
    expect(state([set('2027-04-10', 95, 3, 'deadlift')])).toBe('todo');
    expect(state([set('2027-03-10', 95, 3)])).toBe('todo');
    expect(bestOneRm([], 'squat', '2027-03-01', '2027-04-01')).toBe(0);
  });
});

describe('activités proches', () => {
  const facts = (x: Partial<SessionFacts> = {}): SessionFacts => ({ zones: null, rpe: null, legs: null, exercises: null, ...x }) as SessionFacts;
  const planned = (x: Partial<PlannedSession>): PlannedSession => ({ id: 'p', day: '2027-04-06', kind: 'run', minutes: 40, climbM: null, packKg: null, fixed: null, ...x });
  const v = (type: number, x: Partial<PlannedSession>, f?: Partial<SessionFacts>) => judge(activity('2027-04-06', 45, type), planned(x), facts(f)).verdict;
  it('course facile : le vélo compte en partie', () => {
    expect(v(56, {}, { rpe: 3 })).toBe('equivalent');
    expect(v(8, {}, { rpe: 3 })).toBe('partial');
    expect(v(70, {}, { rpe: 3 })).toBe('other');
    expect(v(37, { kind: 'long', run: true })).toBe('partial');
  });
  it('séance intense : zones 4 et 5, sinon la note d’effort', () => {
    const x = { kind: 'intensity' } as const;
    expect(v(56, x, { zones: [10, 10, 10, 10, 0] })).toBe('equivalent');
    expect(v(56, x, { zones: [20, 10, 5, 4, 0] })).toBe('partial');
    expect(v(56, x, { zones: [40, 0, 0, 0, 0], rpe: 9 })).toBe('other');
    expect(v(56, x, { rpe: 8 })).toBe('equivalent');
    expect(v(56, x, { rpe: 5 })).toBe('partial');
    expect(v(56, x, { rpe: 2 })).toBe('other');
    expect(v(56, x)).toBe('incomplete');
    expect(v(8, x, { rpe: 8 })).toBe('partial');
  });
  it('musculation : l’exercice visé doit être noté', () => {
    const x = { kind: 'strength', exercise: 'squat' } as const;
    expect(v(70, x)).toBe('incomplete');
    expect(v(70, x, { exercises: ['squat'] })).toBe('equivalent');
    expect(v(70, x, { exercises: ['bench'] })).toBe('partial');
    expect(v(70, { kind: 'strength' })).toBe('equivalent');
    expect(v(56, x, { rpe: 3 })).toBe('other');
  });
});

describe('suivi et ajustements', () => {
  const TYPE: Record<string, number> = { strength: 70, endurance: 8, run: 56, intensity: 56, long: 56, legs: 70 };
  const inputs = (activities: CorrectedSession[], strength: StrengthEntry[], efforts: [string, number][] = []): ProgramWeekInputs => ({
    activities, periods: [], links: new Map(), moves: new Map(), strength, zones: new Map(), efforts: new Map(efforts),
  });
  function followed(a: ProgramAnswers, p: Plan, until: string, load = 1) {
    const activities: CorrectedSession[] = [];
    const strength: StrengthEntry[] = [];
    for (const w of p.weeks) {
      for (const s of plannedSessions(p, a, w).filter((x) => x.day < until)) {
        const done = activity(s.day, s.minutes, TYPE[s.kind]);
        activities.push(done);
        if (s.exercise) strength.push(set(s.day, (w.oneRm! * load) / 1.1, 3, s.exercise, done.id));
      }
    }
    return inputs(activities, strength);
  }
  it('force : charges suivies, dans les temps et cibles de la phase', () => {
    const a = lift();
    const p = plan(a);
    const day = p.weeks[5].monday;
    const view = programWeekView(p, a, followed(a, p, day), day, day)!;
    expect(view.verdict).toBe('on-track');
    expect(view.targets.strength).toEqual({ value: 0, target: 2 });
    expect(view.targets.lift!.target).toBe(105);
  });
  it('force : en retard, la suite repart de ma charge réelle', () => {
    const a = lift();
    const p = plan(a);
    const today = p.weeks[8].monday;
    const data = followed(a, p, today, 0.92);
    const view = programWeekView(p, a, data, today, today)!;
    expect(view.verdict).not.toBe('on-track');
    const found = proposeAdjustment({ plan: p, answers: a, view, activities: data.activities, periods: [], alerts: [], log: [], strength: data.strength }, today);
    expect(found?.kind).toBe('late');
    expect(found!.plan.weeks.at(-1)!.oneRm).toBeLessThan(110);
  });
  it('course : plan suivi, dans les temps ; les marches n’avancent pas la sortie longue', () => {
    const a = race();
    const p = plan(a);
    const day = p.weeks[8].monday;
    const good = followed(a, p, day);
    expect(programWeekView(p, a, good, day, day)!.verdict).toBe('on-track');
    const walks = { ...good, activities: good.activities.map((x) => ({ ...x, exerciseType: 79 })) };
    expect(programWeekView(p, a, walks, day, day)!.targets.longest?.value ?? 0).toBe(0);
  });
});

it('point de départ : plus longue course et séances par semaine', () => {
  const list = Array.from({ length: 28 }, (_, i) => addDays(TODAY, -i)).flatMap((d, i) => (i % 7 < 2 ? [activity(d, 40, 56)] : i % 7 === 3 ? [activity(d, 50, 70)] : []));
  const b = programBaseline([...list, activity(addDays(TODAY, -45), 80, 56)], [], TODAY);
  expect(b).toMatchObject({ longestRun: 40, longestRecentRun: 80, runsPerWeek: 2, strengthPerWeek: 1 });
});

it('« À préparer » : selon l’objectif', () => {
  expect(prepItems(race())).toEqual(['entry', 'shoes', 'doctor']);
  expect(prepItems(race({ distance: 'marathon' }))).toContain('fuel');
  expect(prepItems(lift())).toEqual(['safety', 'doctor']);
});

it('textes : charte respectée pour chaque objectif', () => {
  const people = [race(), race({ distance: 'trail', trailKm: 30, trailClimbM: 1500 }), race({ aim: 'time', targetMinutes: 110 }), lift(), lift({ equipment: 'body' }), lift({ targetKg: 130, hours: 1 })];
  const texts = people.flatMap((a) => {
    const p = plan(a);
    const f = feasibility(a, p.weeks.length);
    const sessions = p.weeks.flatMap((w) => plannedSessions(p, a, w));
    return [
      reasonText(a, p.weeks.length, f.limits),
      gainText(f, a.goal) ?? '',
      ...goalFacts(a).flat(),
      ...p.phases.map((x) => phaseAim(x.key, a)),
      ...p.milestones.map(milestoneText),
      ...sessions.flatMap((s) => [KIND_TEXT[s.kind], howText(s), plannedDetail({ ...s, activity: null, match: null, passed: false } as never)]),
      ...sessions.slice(0, 5).map((s) => matchText(activity(s.day, 40, 56), { ...s } as never, { verdict: 'incomplete', reason: s.kind === 'strength' ? 'no-sets' : 'no-effort' } as never)),
    ];
  });
  expect(texts.filter((t) => textProblems(t).length)).toEqual([]);
  expect(reasonText(lift({ targetKg: 130 }), 12, ['gain'])).toBe('*30 kg de plus* : ce point laisse peu de marge pour atteindre cette charge.');
});
