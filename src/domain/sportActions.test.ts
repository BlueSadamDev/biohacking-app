import { series } from './__fixtures__/nights';
import { activity, dailyLoad, plan, reviewData, weekly } from './__fixtures__/reviews';
import { set, weeklySets } from './__fixtures__/strength';
import { addDays } from './dates';
import type { DayNutrition } from './nutrition';
import type { ReviewData } from './reviewData';
import { checkAction, findImprovements, ruleKey, type Topic } from './sportActions';
import { improvementText } from './texts/sportReview';

// Lundi 3 mai → dimanche 30 mai 2027 : les 4 semaines regardées à la fin de mai.
const MONDAY = '2027-05-03';
const END = '2027-05-31';
const WINDOW = { from: MONDAY, to: '2027-05-30' };
const RUN = 56;
const ZONE2 = { sessionsPerWeek: 3, zone2TargetMinutes: 120, sleepNeedMinutes: 480 };

const all = (o: Partial<ReviewData>, skip: string[] = []) => findImprovements(reviewData(o), END, [], (k) => skip.includes(k));
const ofTopic = (topic: Topic, o: Partial<ReviewData>, skip: string[] = []) => all(o, skip).find((f) => f.topic === topic);
const lifting = weekly(MONDAY, 4, [0, 2, 4], (d) => activity(d));
const nutrition = (proteinG: number) =>
  new Map<string, DayNutrition>([...Array(28)].map((_, i) => [addDays(MONDAY, i), { date: addDays(MONDAY, i), energyKcal: 2000, proteinG, carbsG: null, fatG: null, meals: 3, origins: [] }]));
/** Squat bloqué à 100 kg × 5 depuis 14 semaines, une à trois fois par semaine. */
const stuckSquat = (reps = 5) => [...weeklySets('2027-05-26', 'squat', 14, () => 100, reps), ...weeklySets('2027-05-28', 'squat', 4, () => 90, reps)];

describe('charge et récupération', () => {
  it('trop de charge : passe devant, et rien ne demande d’en faire plus', () => {
    const found = all({ loads: dailyLoad('2027-01-01', END, 50, 130), sessions: lifting, user: ZONE2 });
    expect(found[0].rule).toEqual({ rule: 'load-high' });
    expect(found.some((f) => f.more)).toBe(false);
  });
  it('charge basse : une séance modérée, sauf avec un programme', () => {
    const loads = dailyLoad('2027-01-01', END, 60, 10);
    expect(ofTopic('load', { loads })?.rule.rule).toBe('load-low');
    expect(ofTopic('load', { loads, planned: [] })).toBeUndefined();
  });
  it('récupération en baisse et HRV sous la norme : un jour léger', () => {
    const nights = series(END, 90, (i) => (i > 82 ? { hrvMs: 30, restingHr: 64, asleepMinutes: 380 } : { hrvMs: 50 + (i % 5), restingHr: 55 }));
    expect(ofTopic('load', { nights })?.rule.rule).toBe('recovery-low');
  });
  it('séances trop proches pour ma récupération', () => {
    const recovery = [{ sport: 'strength' as const, sessions: 20, nights: [], status: 'ready' as const, days: 3, certainty: 'forte' as const }];
    expect(ofTopic('load', { recovery, sessions: lifting })?.rule).toEqual({ rule: 'hard-gap', sport: 'strength', days: 3 });
  });
});

describe('programme : sortie longue et régularité', () => {
  const week = (w: number, long: boolean, o = {}) => [
    plan(addDays(MONDAY, 7 * w + 1), true),
    plan(addDays(MONDAY, 7 * w + 5), true),
    plan(addDays(MONDAY, 7 * w + 6), long, { long: true, minutes: 120, doneMinutes: long ? 120 : null, ...o }),
  ];
  it('la sortie longue saute le dimanche : la passer au jour le plus régulier', () => {
    const planned = [...week(0, true), ...week(1, false), ...week(2, true), ...week(3, false)];
    const f = ofTopic('long', { planned })!;
    expect(f.rule).toEqual({ rule: 'move-day', long: true, from: 0, to: 2, missed: 2, weeks: 4 });
    expect(improvementText(f.rule, f.check).action).toBe('Passe ta sortie longue au *mardi*, et celle du mardi au dimanche.');
  });
  it('sortie longue trop courte : repartir de la plus longue récente', () => {
    const planned = [0, 1, 2, 3].flatMap((w) => week(w, true, { doneMinutes: 60 }));
    const sessions = weekly(MONDAY, 4, [6], (d) => activity(d, 60, { type: 79 }));
    expect(ofTopic('long', { planned, sessions })?.rule).toEqual({ rule: 'long-shorter', minutes: 75, times: 4 });
  });
  it('séances manquées après des nuits courtes', () => {
    const planned = [0, 1, 2, 3].flatMap((w) => [plan(addDays(MONDAY, 7 * w + w), false), plan(addDays(MONDAY, 7 * w + 5), true)]);
    const missed = planned.filter((p) => !p.done).map((p) => p.date);
    const nights = series(END, 90).map((n) => ({ ...n, asleepMinutes: missed.includes(n.date) ? 360 : 480 }));
    expect(ofTopic('regularity', { planned, nights })?.rule).toEqual({ rule: 'short-nights', missed: 4, short: 4 });
  });
});

describe('sans programme : régularité', () => {
  it('pas de jour fixe : garder les deux plus fréquents', () => {
    const sessions = [0, 1, 7, 9, 16, 19].map((d) => activity(addDays(MONDAY, d)));
    expect(ofTopic('regularity', { sessions })?.rule).toEqual({ rule: 'fixed-days', days: [1, 3] });
  });
  it('des jours fixes mais trop peu de séances : une séance de moins', () => {
    const sessions = weekly(MONDAY, 4, [0, 3], (d) => activity(d));
    expect(ofTopic('regularity', { sessions })?.rule).toEqual({ rule: 'fewer-sessions', missed: 4, weeks: 4, target: 2 });
    expect(ofTopic('regularity', { sessions: lifting })).toBeUndefined();
  });
  it('sortie longue absente ou montée inconnue, si l’endurance domine', () => {
    const runs = weekly(MONDAY, 4, [0, 2, 4], (d) => activity(d, 50, { type: RUN }));
    expect(ofTopic('long', { sessions: runs })?.rule).toEqual({ rule: 'long-missing', minutes: 55 });
    const hikes = weekly(MONDAY, 4, [6], (d) => activity(d, 120, { type: 37 }));
    expect(ofTopic('long', { sessions: hikes })?.rule).toEqual({ rule: 'climb-unknown', times: 4 });
    expect(ofTopic('long', { sessions: lifting })).toBeUndefined();
  });
});

describe('endurance', () => {
  const run = (zones: [number, number, number, number, number] | null) => weekly(MONDAY, 4, [0, 2], (d) => activity(d, 60, { type: RUN, zones }));
  it('sans fréquence cardiaque, rien d’autre n’est jugé', () => {
    expect(ofTopic('endurance', { sessions: run(null), user: ZONE2 })?.rule).toEqual({ rule: 'heart-rate', without: 8, total: 8 });
  });
  it('trop intense : rester sous le haut de la zone 2', () => {
    expect(ofTopic('endurance', { sessions: run([0, 20, 40, 0, 0]), user: ZONE2 })?.rule).toEqual({ rule: 'slow-down', hardPercent: 67, bpm: 133 });
  });
  it('pas assez : ajouter ce qui manque, un jour libre ; jamais avec un programme', () => {
    const sessions = run([25, 35, 0, 0, 0]);
    expect(ofTopic('endurance', { sessions, user: ZONE2 }, ['long-missing'])?.rule).toEqual({ rule: 'add-outing', minutes: 50, day: 6, missed: 4, weeks: 4 });
    expect(ofTopic('endurance', { sessions, user: ZONE2, planned: [] })).toBeUndefined();
  });
  it('un seul ajout de temps à la fois', () => {
    const found = all({ sessions: run([25, 35, 0, 0, 0]), user: ZONE2 });
    expect(found.filter((f) => f.ease === 2)).toHaveLength(1);
  });
  it('cible tenue, allure stable, charge normale : une sortie plus intense, sauf expérience en cours', () => {
    const data = reviewData({ sessions: run([0, 60, 0, 0, 0]), user: ZONE2, loads: dailyLoad('2027-01-01', END, 50) });
    const stable = [{ key: 'run', minutes: 1, measure: 'pace' as const, verdict: 'stable' as const, before: 360, after: 360, missing: { now: 0, before: 0 }, toConfirm: false }];
    const rules = (d: ReviewData) => findImprovements(d, END, stable).map((f) => f.rule.rule);
    expect(rules(data)).toContain('add-intense');
    expect(rules({ ...data, experiment: 'late-session' })).not.toContain('add-intense');
  });
});

describe('force', () => {
  it('séries rarement notées', () => {
    expect(ofTopic('strength', { sessions: lifting, strength: [set(MONDAY, 'squat', 100, 5)] })?.rule).toEqual({ rule: 'log-sets', logged: 1, sessions: 12 });
  });
  it('exercice trop rare', () => {
    const strength = weeklySets('2027-05-26', 'squat', 14, () => 100).filter((_, i) => i !== 12);
    expect(ofTopic('strength', { strength })?.rule).toEqual({ rule: 'lift-often', exercise: 'squat', times: 3, weeks: 4 });
  });
  it('puis protéines, sommeil, et enfin les séries', () => {
    const strength = stuckSquat();
    const meals = new Map([...Array(28)].map((_, i) => [addDays(MONDAY, i), [10, 40, 40].map((proteinG, k) => ({ start: k, proteinG, records: 1 }))]));
    expect(ofTopic('strength', { strength, nutrition: nutrition(90), meals })?.rule).toEqual({ rule: 'protein', exercise: 'squat', below: 7, meal: 'first' });
    const tired = series(END, 90, () => ({ asleepMinutes: 420 }));
    expect(ofTopic('strength', { strength, nights: tired, nutrition: nutrition(150) })?.rule).toEqual({ rule: 'sleep', exercise: 'squat', missing: 60 });
    // 116,7 kg de 1RM : séries courtes → 3 × 8 ; séries longues → 4 × 5.
    expect(ofTopic('strength', { strength })?.rule).toMatchObject({ rule: 'change-sets', sets: 3, reps: 8, kg: 87.5 });
    expect(ofTopic('strength', { strength: stuckSquat(10) })?.rule).toMatchObject({ rule: 'change-sets', sets: 4, reps: 5 });
  });
  it('une ligne écartée laisse la place à la suivante', () => {
    const o = { strength: stuckSquat(), nutrition: nutrition(90) };
    // La piste des protéines a été écartée, pas vérifiée : le constat ne dit pas qu'elles vont bien.
    expect(ofTopic('strength', o, ['protein:squat'])?.rule).toMatchObject({ rule: 'change-sets', ruledOut: false });
    expect(ofTopic('strength', { ...o, nutrition: nutrition(150), loads: dailyLoad('2027-01-01', END, 50) })?.rule).toMatchObject({ ruledOut: true });
  });
});

describe('équilibre', () => {
  it('ni musculation, ni endurance, ou un seul sport', () => {
    const ride = (d: string) => activity(d, 60, { type: 8 });
    expect(ofTopic('balance', { sessions: weekly(MONDAY, 4, [0, 2, 4], ride) }, ['long-missing'])?.rule.rule).toBe('no-strength');
    expect(ofTopic('balance', { sessions: lifting })?.rule.rule).toBe('no-endurance');
    const mostly = [...weekly(MONDAY, 4, [0, 2, 4], ride), activity('2027-05-08', 45)];
    expect(ofTopic('balance', { sessions: mostly })?.rule).toEqual({ rule: 'one-sport', sport: 'ride', percent: 94 });
    expect(ofTopic('balance', { sessions: lifting, planned: [] })).toBeUndefined();
  });
});

it('semaines de période : ni jugées, ni comptées', () => {
  const periods = [{ id: 'p', type: 'travel' as never, start: MONDAY, end: '2027-05-16' }];
  expect(all({ periods, sessions: [activity('2027-05-20')] })).toEqual([]);
});

it('semaines sans données (bracelet non porté) : ni ratées, ni comptées', () => {
  const nights = series('2027-05-05', 90);
  expect(all({ nights, sessions: [] })).toEqual([]);
});

describe('vérification des actions', () => {
  const check = (o: Partial<ReviewData>, c: Parameters<typeof checkAction>[1], r = WINDOW) => checkAction(reviewData(o), c, r);
  it('compte les semaines réussies', () => {
    const c = { check: 'sessions', target: 3 } as const;
    expect(check({ sessions: lifting }, c)).toEqual({ result: 'done', value: 4, outOf: 4 });
    expect(check({ sessions: lifting.slice(0, 6) }, c)).toEqual({ result: 'partly', value: 2, outOf: 4 });
    expect(check({ sessions: lifting.slice(0, 3) }, c)).toEqual({ result: 'not-yet', value: 1, outOf: 4 });
  });
  it('une semaine de période ne compte pas comme un échec', () => {
    const periods = [{ id: 'p', type: 'travel' as never, start: '2027-05-24', end: '2027-05-30' }];
    expect(check({ sessions: lifting.slice(0, 9), periods }, { check: 'sessions', target: 3 })).toEqual({ result: 'done', value: 3, outOf: 3 });
  });
  it('sans données, impossible à vérifier', () => {
    expect(check({}, { check: 'protein' }).result).toBe('unknown');
    expect(check({}, { check: 'one-rm', exercise: 'squat', fromKg: 100, goalKg: 102.5 }).result).toBe('unknown');
    expect(check({}, { check: 'load-max', ratio: 1.3 }).result).toBe('unknown');
  });
  it('protéines, 1RM, charge et sortie longue', () => {
    expect(check({ nutrition: nutrition(130) }, { check: 'protein' })).toEqual({ result: 'done', value: 28, outOf: 28 });
    const squat = { check: 'one-rm', exercise: 'squat', fromKg: 100, goalKg: 102.5 } as const;
    expect(check({ strength: [set('2027-05-10', 'squat', 101, 1)] }, squat)).toMatchObject({ result: 'partly', value: 101 });
    expect(check({ loads: dailyLoad('2027-01-01', '2027-05-30', 50) }, { check: 'load-max', ratio: 1.3 }).result).toBe('done');
    const planned = [0, 1, 2, 3].map((w) => plan(addDays(MONDAY, 7 * w + 5), w > 0, { long: true }));
    expect(check({ planned }, { check: 'long-done' })).toEqual({ result: 'done', value: 3, outOf: 4 });
  });
});

it('identifie la ligne par exercice', () => {
  expect(ruleKey({ rule: 'lift-often', exercise: 'bench', times: 1, weeks: 4 })).toBe('lift-often:bench');
  expect(ruleKey({ rule: 'load-high' })).toBe('load-high');
});
