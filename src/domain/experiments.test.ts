// Expériences (lot 5e, F11) : tirage, calendrier, consigne suivie, jours retirés, résultat. Données fictives.

import { addDays } from './dates';
import {
  caffeineLimit,
  canExtend,
  certaintyOf,
  deduceFollowed,
  drawPlan,
  evaluateDays,
  experimentProgress,
  experimentResult,
  experimentSchedule,
  hoursBeforeBedtime,
  hrvSmallestChange,
  nextCaffeineHour,
  type AdherenceInputs,
  type DayAnswer,
  type ExperimentResult,
} from './experiments';
import { allFollowed, experiment, experimentNights, START } from './__fixtures__/experiments';
import { at, night } from './__fixtures__/nights';
import type { Period } from './periods';
import { permutationTest, stratifiedPermutationTest } from './stats';

const TODAY = addDays(START, 21);

describe('tirage au sort', () => {
  it('redonne le même tirage pour la même graine, et un autre pour une autre graine', () => {
    expect(drawPlan(42, 20)).toEqual(drawPlan(42, 20));
    expect(drawPlan(42, 20)).not.toEqual(drawPlan(43, 20));
  });

  it('met 2 jours « avec » et 2 « sans » dans chaque bloc de 4', () => {
    for (const seed of [1, 2, 3, 99, 12345]) {
      const plan = drawPlan(seed, 20);
      for (let b = 0; b < 20; b += 4) expect(plan.slice(b, b + 4).filter((a) => a === 'with')).toHaveLength(2);
    }
  });

  it('prolonge sans changer les 20 premiers jours, avec un dernier bloc de 2 (1 avec, 1 sans)', () => {
    const plan30 = drawPlan(7, 30);
    expect(plan30.slice(0, 20)).toEqual(drawPlan(7, 20));
    expect(plan30.slice(28).sort()).toEqual(['with', 'without']);
    expect(plan30.filter((a) => a === 'with')).toHaveLength(15);
  });
});

describe('calendrier', () => {
  it('donne une consigne par jour et dit celle d’aujourd’hui', () => {
    const exp = experiment();
    const s = experimentSchedule(exp, [], addDays(START, 8));
    expect(s.days).toHaveLength(9);
    expect(s.assigned).toBe(9);
    expect(s.todayArm).toBe(drawPlan(exp.seed, 20)[8]);
    expect(s.paused).toBe(false);
  });

  it('met en pause pendant une période et reporte les jours prévus après', () => {
    const exp = experiment();
    const periods: Period[] = [{ id: 'p', type: 'travel', start: addDays(START, 3), end: addDays(START, 5) }];
    const s = experimentSchedule(exp, periods, addDays(START, 9));
    expect(s.days.slice(3, 6).map((d) => d.arm)).toEqual([null, null, null]);
    expect(s.days[6].index).toBe(3);
    expect(s.assigned).toBe(7);
    const during = experimentSchedule(exp, periods, addDays(START, 4));
    expect(during.paused).toBe(true);
    expect(during.todayArm).toBeNull();
    expect(during.pauseDays).toBe(2);
  });

  it('propose d’arrêter après plus de 14 jours de pause', () => {
    const exp = experiment();
    const periods: Period[] = [{ id: 'p', type: 'sick', start: addDays(START, 2), end: null }];
    expect(experimentSchedule(exp, periods, addDays(START, 15)).longPause).toBe(false);
    expect(experimentSchedule(exp, periods, addDays(START, 16)).longPause).toBe(true);
  });

  it('s’arrête à la date d’arrêt et au nombre de jours prévus', () => {
    const stopped = experimentSchedule(experiment('caffeine', { status: 'stopped', end: addDays(START, 6) }), [], addDays(START, 30));
    expect(stopped.days).toHaveLength(7);
    expect(stopped.todayArm).toBeNull();
    const done = experimentSchedule(experiment(), [], addDays(START, 40));
    expect(done.assigned).toBe(20);
    expect(done.allAssigned).toBe(true);
    expect(experimentSchedule(experiment('caffeine', { extended: true }), [], addDays(START, 40)).assigned).toBe(30);
  });

  it('prolongée après coup : aucune consigne entre la fin prévue et le premier jour de la prolongation', () => {
    const exp = experiment('caffeine', { extended: true, extendedFrom: addDays(START, 25) });
    const s = experimentSchedule(exp, [], addDays(START, 40));
    expect(s.assigned).toBe(30);
    expect(s.days.map((d) => d.date)).not.toContain(addDays(START, 22));
    expect(s.days[20].date).toBe(addDays(START, 25));
    expect(s.days[20].index).toBe(20);
  });
});

describe('consigne suivie, déduite des données', () => {
  const log = (day: string, entries: Record<string, boolean>) => new Map([[day, new Map(Object.entries(entries))]]);
  const base: AdherenceInputs = { behaviorLog: new Map(), screenMinutes: new Map(), intenseEnds: [], nights: [] };
  const D = '2026-10-05';

  it('caféine à 14 h : d’après « Caféine après 14 h »', () => {
    const yes = { ...base, behaviorLog: log(D, { caffeine: true }) };
    const no = { ...base, behaviorLog: log(D, { caffeine: false }) };
    expect(deduceFollowed('caffeine', 14, 'with', D, yes)).toBe(true);
    expect(deduceFollowed('caffeine', 14, 'without', D, yes)).toBe(false);
    expect(deduceFollowed('caffeine', 14, 'without', D, no)).toBe(true);
    expect(deduceFollowed('caffeine', 14, 'with', D, base)).toBeNull();
  });

  it('caféine à une autre heure : seulement ce qui se déduit sûrement', () => {
    const yes = { ...base, behaviorLog: log(D, { caffeine: true }) };
    const no = { ...base, behaviorLog: log(D, { caffeine: false }) };
    expect(deduceFollowed('caffeine', 16, 'without', D, no)).toBe(true);
    expect(deduceFollowed('caffeine', 16, 'with', D, no)).toBe(false);
    expect(deduceFollowed('caffeine', 16, 'with', D, yes)).toBeNull();
    expect(deduceFollowed('caffeine', 12, 'without', D, yes)).toBe(false);
    expect(deduceFollowed('caffeine', 12, 'with', D, yes)).toBeNull();
  });

  it('alcool et dernier repas : d’après le journal', () => {
    expect(deduceFollowed('alcohol', null, 'with', D, { ...base, behaviorLog: log(D, { alcohol: false }) })).toBe(false);
    expect(deduceFollowed('alcohol', null, 'without', D, { ...base, behaviorLog: log(D, { alcohol: false }) })).toBe(true);
    expect(deduceFollowed('late-meal', null, 'with', D, { ...base, behaviorLog: log(D, { 'late-meal': true }) })).toBe(true);
  });

  it('écran du soir : « sans » suivi jusqu’à 5 minutes d’écran', () => {
    const screen = (m: number) => ({ ...base, screenMinutes: new Map([[D, m]]) });
    expect(deduceFollowed('screen', null, 'without', D, screen(3))).toBe(true);
    expect(deduceFollowed('screen', null, 'without', D, screen(30))).toBe(false);
    expect(deduceFollowed('screen', null, 'with', D, screen(90))).toBe(true);
    expect(deduceFollowed('screen', null, 'with', D, base)).toBeNull();
  });

  it('séance intense tardive : heure de fin comparée au coucher', () => {
    // Nuit du 6 : coucher à 23 h le 5 (7 h 30 de sommeil finies à 7 h, soit 23 h 30 ; on prend 450 min).
    const n = night('2026-10-06');
    const bed = n.sleep.start;
    const inputs = (end: number) => ({ ...base, nights: [n], intenseEnds: [end] });
    expect(deduceFollowed('late-session', null, 'with', D, inputs(bed - 30 * 60_000))).toBe(true);
    expect(deduceFollowed('late-session', null, 'without', D, inputs(bed - 30 * 60_000))).toBe(false);
    expect(deduceFollowed('late-session', null, 'without', D, inputs(bed - 4 * 3600_000))).toBe(true);
    expect(deduceFollowed('late-session', null, 'with', D, inputs(bed - 2 * 3600_000))).toBe(false);
    expect(deduceFollowed('late-session', null, 'with', D, { ...base, nights: [n], intenseEnds: [] })).toBeNull();
  });
});

describe('jours retirés', () => {
  it('retire chaque jour avec sa raison et attend la nuit d’aujourd’hui', () => {
    const exp = experiment();
    const nights = experimentNights(exp).filter((n) => n.date !== addDays(START, 6));
    const answers: Map<string, DayAnswer> = allFollowed(START, 10);
    answers.set(addDays(START, 1), { followed: false, source: 'manual' });
    answers.delete(addDays(START, 2));
    const periods: Period[] = [{ id: 'p', type: 'other', start: addDays(START, 4), end: addDays(START, 4) }];
    const today = addDays(START, 9);
    const schedule = experimentSchedule(exp, periods, today);
    const evals = evaluateDays(exp, schedule, { nights, periods, answers, intenseEnds: null, today });
    const by = new Map(evals.map((e) => [e.date, e]));
    expect(by.get(addDays(START, 1))?.removed).toBe('not-followed');
    expect(by.get(addDays(START, 2))?.removed).toBe('unknown');
    // Le jour 3 a une consigne, mais sa nuit (datée du jour 4) est étiquetée.
    expect(by.get(addDays(START, 3))?.removed).toBe('period');
    expect(by.has(addDays(START, 4))).toBe(false);
    expect(by.get(addDays(START, 5))?.removed).toBe('no-measure');
    expect(by.get(today)?.pending).toBe(true);
    expect(by.get(addDays(START, 0))?.used).toBe(true);
  });

  it('séance intense tardive : un jour sans séance intense ne compte pas, mais consomme sa consigne', () => {
    const exp = experiment('late-session');
    const nights = experimentNights(exp);
    const today = addDays(START, 5);
    const end = at(2026, 10, 2, 22);
    const progress = experimentProgress(exp, { nights, periods: [], answers: allFollowed(), intenseEnds: [end], today });
    const removed = progress.evaluations.filter((e) => e.removed === 'no-session').map((e) => e.date);
    expect(removed).toEqual([START, addDays(START, 2), addDays(START, 3), addDays(START, 4)]);
    expect(progress.schedule.assigned).toBe(6);
  });
});

describe('résultat', () => {
  const run = (effect: number, options: { answers?: Map<string, DayAnswer>; noiseSeed?: number; kind?: 'caffeine' | 'alcohol' } = {}) => {
    const exp = experiment(options.kind ?? 'caffeine');
    const nights = experimentNights(exp, { effect, noise: 15, noiseSeed: options.noiseSeed ?? 7 });
    return experimentResult(exp, { nights, periods: [], answers: options.answers ?? allFollowed(), intenseEnds: null, today: TODAY });
  };

  it('détecte un effet net : 45 minutes de sommeil en moins les jours « avec »', () => {
    const r = run(-45);
    expect(r.status).toBe('computed');
    if (r.status !== 'computed') return;
    expect(r.effect).toBeLessThan(-30);
    expect(r.high).toBeLessThan(0);
    expect(r.p).toBeLessThan(0.05);
    expect(r.certainty).toBe('strong');
    expect(r.unexpected).toBe(false);
    expect(r.withDays + r.withoutDays).toBe(20);
    expect(r.info.map((i) => i.metric)).toEqual(['hrv']);
  });

  it('ne voit pas d’effet là où il n’y en a pas', () => {
    for (const seed of [3, 11, 21]) {
      const r = run(0, { noiseSeed: seed });
      if (r.status !== 'computed') throw new Error('résultat attendu');
      expect(['no-effect', 'inconclusive']).toContain(r.certainty);
    }
  });

  it('dit « pas assez de jours » sous 6 jours valables dans un groupe', () => {
    const answers = allFollowed(START, 8);
    const r = run(-45, { answers });
    expect(r.status).toBe('not-enough');
    expect(canExtend(experiment(), r)).toBe(true);
    expect(canExtend(experiment('caffeine', { extended: true }), r)).toBe(false);
    expect(canExtend(experiment('late-session'), r)).toBe(false);
  });

  it('marque un résultat fragile quand plus d’un quart des consignes n’ont pas été suivies', () => {
    const answers = allFollowed();
    for (const i of [0, 1, 2, 3, 4, 5]) answers.set(addDays(START, i), { followed: false, source: 'manual' });
    const r = run(-45, { answers });
    if (r.status !== 'computed') throw new Error('résultat attendu');
    expect(r.removed['not-followed']).toBe(6);
    expect(r.fragile).toBe(true);
    const ok = run(-45);
    expect(ok.status === 'computed' && ok.fragile).toBe(false);
  });

  it('signale un résultat contraire à la recherche (caféine qui allonge la nuit)', () => {
    const r = run(45);
    if (r.status !== 'computed') throw new Error('résultat attendu');
    expect(['strong', 'probable']).toContain(r.certainty);
    expect(r.unexpected).toBe(true);
  });

  it('certitude en mots', () => {
    expect(certaintyOf(-30, -45, -15, 0.01, 15)).toBe('strong');
    expect(certaintyOf(-30, -60, 5, 0.1, 15)).toBe('probable');
    expect(certaintyOf(-2, -10, 8, 0.6, 15)).toBe('no-effect');
    expect(certaintyOf(-10, -40, 20, 0.5, 15)).toBe('inconclusive');
    // Effet trop petit pour compter, même avec une valeur p basse.
    expect(certaintyOf(-5, -8, -2, 0.01, 15)).toBe('no-effect');
  });
});

describe('outils', () => {
  it('le test par groupes donne le même résultat que le test simple avec un seul groupe', () => {
    const a = [1, 4, 2, 8, 5, 7];
    const b = [3, 3, 6, 1, 0, 2, 4];
    expect(stratifiedPermutationTest([{ study: a, reference: b }], { permutations: 300, seed: 5 })).toBe(
      permutationTest(a, b, { permutations: 300, seed: 5 }),
    );
  });

  it('plus petit changement de VFC : 3 % de la moyenne à défaut d’assez de nuits', () => {
    const nights = [night('2026-09-29', { hrvMs: 50 }), night('2026-09-30', { hrvMs: 50 })];
    expect(hrvSmallestChange(nights, START)).toBeCloseTo(1.5);
    expect(hrvSmallestChange([], START)).toBeNull();
  });

  it('heure limite de la caféine', () => {
    const noEffect: ExperimentResult = {
      status: 'computed', metric: 'sleep', effect: -2, withMean: -1, withoutMean: 1, low: -10, high: 6, p: 0.7, minEffect: 15, certainty: 'no-effect',
      unexpected: false, fragile: false, withDays: 10, withoutDays: 10, removed: { 'not-followed': 0, unknown: 0, period: 0, 'no-session': 0, 'no-measure': 0 }, info: [],
    };
    const shorter: ExperimentResult = { ...noEffect, effect: -30, low: -45, high: -15, p: 0.01, certainty: 'strong' };
    expect(nextCaffeineHour(14, noEffect)).toBe(16);
    expect(nextCaffeineHour(16, noEffect)).toBeNull();
    expect(nextCaffeineHour(14, shorter)).toBe(12);
    expect(nextCaffeineHour(14, null)).toBe(14);
    const done = [
      experiment('caffeine', { hour: 14, status: 'finished', result: noEffect }),
      experiment('caffeine', { hour: 16, status: 'finished', result: shorter }),
    ];
    expect(caffeineLimit(done)).toBe(14);
    // Coucher moyen à 23 h 30 (330 min après 18 h) : 9,5 h après une limite à 14 h.
    expect(hoursBeforeBedtime(14, 330)).toBe(9.5);
  });
});
