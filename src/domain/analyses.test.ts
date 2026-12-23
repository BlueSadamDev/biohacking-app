// Analyses calculées en silence (lot 5b, étape 4) : données fictives dont on connaît la vérité.

import { series } from './__fixtures__/nights';
import {
  alcoholCaffeineAnalysis,
  fitnessCertainty,
  fitnessFatigueAnalysis,
  intenseSessionEnds,
  lateIntenseSession,
  lateIntenseSessionAnalysis,
  lateMealAnalysis,
  maintenanceAnalysis,
  runAnalyses,
  daylengthAnalysis,
  scoreValidationAnalysis,
  screenBedtimeAnalysis,
  type AnalysisInputs,
} from './analyses';
import { cityById, dayLengthMinutes } from './daylight';
import { addDays } from './dates';
import { discoveriesOfDay } from './discoveries';
import { insightsOf } from './insights';
import type { BehaviorLog } from './journal';
import type { DayNutrition } from './nutrition';
import { normalSample, seededRandom } from './stats';
import { adjustmentNote, LINKED } from './texts/insights';

const TODAY = '2026-12-01';

/** 100 nuits fictives ; l'alcool du jour J change la HRV de la nuit J+1 de `effect` ms. */
function inputs(effect: number, knownDays = 95): AnalysisInputs {
  const random = seededRandom(4);
  const alcoholDays = new Set<string>();
  const log: BehaviorLog = new Map();
  for (let i = 1; i <= knownDays; i++) {
    const day = addDays(TODAY, -i);
    const yes = random() < 0.3;
    if (yes) alcoholDays.add(day);
    log.set(day, new Map([['alcohol', yes]]));
  }
  const nights = series(TODAY, 100, (i) => {
    const date = addDays(TODAY, i - 99);
    const drank = alcoholDays.has(addDays(date, -1));
    return { hrvMs: 50 + (drank ? effect : 0) + normalSample(random, 0, 5), restingHr: 55 + normalSample(random, 0, 1.5) };
  });
  return {
    nights,
    dailyLoad: null,
    loadBlocked: 'profile',
    nutrition: new Map(),
    weights: new Map(),
    behaviorLog: log,
    energy: new Map(),
    strength: [],
    sessions: [],
    samples: [],
    hrMax: null,
    periods: [],
    today: TODAY,
  };
}

describe('alcool à conditions égales (L4)', () => {
  it('retrouve un effet simulé de −8 ms, dans la fourchette, et la certitude suit', () => {
    const result = alcoholCaffeineAnalysis(inputs(-8));
    expect(result.status).toBe('computed');
    const hrv = result.estimates.find((e) => e.key === 'alcoholHrv')!;
    expect(hrv.low).toBeLessThanOrEqual(-8);
    expect(hrv.high).toBeGreaterThanOrEqual(-8);
    expect(hrv.estimate).toBeLessThan(-4);
    expect(hrv.certainty).not.toBe('faible');
    expect(hrv.unexpected).toBe(false);
  });

  it('trop peu de jours notés : en attente, n jours sur N', () => {
    const result = alcoholCaffeineAnalysis(inputs(-8, 20));
    expect(result).toMatchObject({ status: 'waiting', days: 20, required: 30, estimates: [] });
  });

  it('assez de jours mais trop peu de jours « oui » : dit ce qui manque', () => {
    const base = inputs(0);
    const log: BehaviorLog = new Map();
    for (let i = 1; i <= 60; i++) log.set(addDays(TODAY, -i), new Map([['alcohol', i <= 2]]));
    expect(alcoholCaffeineAnalysis({ ...base, behaviorLog: log })).toMatchObject({
      status: 'waiting',
      days: 60,
      missing: { kind: 'yes', have: 2, need: 5 },
    });
  });

  it('pas encore assez de jours : rien d’autre n’est signalé comme manquant', () => {
    expect(alcoholCaffeineAnalysis(inputs(-8, 20)).missing).toBeUndefined();
  });

  it('garde-fou : un sens inattendu (l’alcool qui monte la HRV) demande deux fois plus de jours', () => {
    const result = alcoholCaffeineAnalysis(inputs(+10, 45));
    expect(result.unexpected).toBe(true);
    expect(result.status).toBe('waiting');
    expect(result.required).toBe(60);
  });
});

describe('les autres analyses attendent leurs données', () => {
  it('forme / fatigue : bloquée sans charge (profil incomplet ou charge non fiable)', () => {
    expect(fitnessFatigueAnalysis(inputs(0))).toMatchObject({ status: 'waiting', blocked: 'profile', required: 60 });
  });
  it('validation du score : en attente sans énergie notée', () => {
    expect(scoreValidationAnalysis(inputs(0))).toMatchObject({ status: 'waiting', days: 0, required: 30 });
  });
  it('séance intense tardive : bloquée sans FC max', () => {
    expect(lateIntenseSessionAnalysis(inputs(0))).toMatchObject({ status: 'waiting', blocked: 'profile' });
  });
  it('les huit analyses, dans l’ordre de la liste fermée', () => {
    expect(runAnalyses(inputs(0)).map((r) => r.id)).toEqual([
      'fitness-fatigue',
      'maintenance',
      'score-validation',
      'alcohol-caffeine',
      'late-meal',
      'late-intense-session',
      'screen-bedtime',
      'daylength',
    ]);
  });
});

describe('calories de maintien (L12)', () => {
  const day = (i: number) => addDays(TODAY, -i);
  const meals = (kcal: number, count = 3): DayNutrition => ({
    date: '',
    energyKcal: kcal,
    proteinG: null,
    carbsG: null,
    fatG: null,
    meals: count,
    origins: [],
  });

  it('poids stable et 2 500 kcal par jour : maintien autour de 2 500 kcal, en fourchette', () => {
    const base = inputs(0);
    const nutrition = new Map(Array.from({ length: 28 }, (_, i) => [day(i + 1), { ...meals(2500), date: day(i + 1) }]));
    const weights = new Map(
      Array.from({ length: 28 }, (_, i) => [day(i + 1), { date: day(i + 1), kg: 75 + (i % 2 ? 0.2 : -0.2), source: 'manual' as const, origin: 'x' }]),
    );
    const result = maintenanceAnalysis({ ...base, nutrition, weights });
    expect(result.status).toBe('computed');
    const [e] = result.estimates;
    expect(e.low).toBeLessThanOrEqual(2500);
    expect(e.high).toBeGreaterThanOrEqual(2500);
    expect(Math.abs(e.estimate - 2500)).toBeLessThan(150);
  });

  it('jours à saisie incomplète exclus (un seul repas, ou moins de la moitié de la médiane)', () => {
    const base = inputs(0);
    const nutrition = new Map([
      ...Array.from({ length: 15 }, (_, i) => [day(i + 1), { ...meals(2500), date: day(i + 1) }] as const),
      ...Array.from({ length: 6 }, (_, i) => [day(i + 16), { ...meals(2500, 1), date: day(i + 16) }] as const),
      ...Array.from({ length: 6 }, (_, i) => [day(i + 22), { ...meals(900), date: day(i + 22) }] as const),
    ]);
    expect(maintenanceAnalysis({ ...base, nutrition })).toMatchObject({ status: 'waiting', days: 15, required: 21 });
  });

  it('assez de jours mais moins de 8 pesées : en attente, et dit qu’il manque des pesées', () => {
    const base = inputs(0);
    const nutrition = new Map(Array.from({ length: 28 }, (_, i) => [day(i + 1), { ...meals(2500), date: day(i + 1) }]));
    const weights = new Map(
      Array.from({ length: 3 }, (_, i) => [day(i + 1), { date: day(i + 1), kg: 75, source: 'manual' as const, origin: 'x' }]),
    );
    expect(maintenanceAnalysis({ ...base, nutrition, weights })).toMatchObject({
      status: 'waiting',
      days: 28,
      missing: { kind: 'weighings', have: 3, need: 8 },
    });
  });
});

describe('séance intense finie moins d’une heure avant le coucher (L3)', () => {
  const bed = new Date(2026, 10, 30, 23).getTime();
  const session = (endHour: number, endMin: number) => {
    const end = new Date(2026, 10, 30, endHour, endMin).getTime();
    return { id: `s${endHour}${endMin}`, start: end - 3_600_000, end, exerciseType: 56, origin: 'x' };
  };
  const hr = (s: { start: number; end: number }, bpm: number) =>
    Array.from({ length: 30 }, (_, i) => ({ time: s.start + i * 120_000, value: bpm, origin: 'x' }));

  it('intense (FC moyenne ≥ 70 % de la FC max) et finie moins d’une heure avant le coucher', () => {
    const late = session(22, 30);
    const ends = intenseSessionEnds([late], hr(late, 140), 190)!;
    expect(lateIntenseSession(ends, bed)).toBe(true);
  });
  it('modérée, ou finie plus tôt : non', () => {
    const late = session(22, 30);
    const early = session(21, 0);
    expect(lateIntenseSession(intenseSessionEnds([late], hr(late, 110), 190)!, bed)).toBe(false);
    expect(lateIntenseSession(intenseSessionEnds([early], hr(early, 150), 190)!, bed)).toBe(false);
  });
});

describe('forme / fatigue : certitude (lot 5c)', () => {
  it('fourchette qui couvre toutes les durées testées : faible, même avec une bonne prévision', () => {
    expect(fitnessCertainty(0.2, 3, { low: 1, high: 10 })).toBe('faible');
  });
  it('estimation au bord des durées testées (1 ou 10 jours) : faible', () => {
    expect(fitnessCertainty(0.2, 1, { low: 1, high: 2 })).toBe('faible');
    expect(fitnessCertainty(0.2, 10, { low: 9, high: 10 })).toBe('faible');
  });
  it('fourchette étroite à l’intérieur : la certitude suit le gain de prévision', () => {
    expect(fitnessCertainty(0.2, 3, { low: 2, high: 4 })).toBe('forte');
    expect(fitnessCertainty(0.1, 3, { low: 2, high: 6 })).toBe('moyenne');
    expect(fitnessCertainty(0.01, 3, { low: 2, high: 4 })).toBe('faible');
  });
  it('fourchette de 5 jours (au-delà du réglage de 4) : faible', () => {
    expect(fitnessCertainty(0.2, 4, { low: 2, high: 7 })).toBe('faible');
  });
});

describe('écran du soir → coucher (L9)', () => {
  /** 100 nuits : réveil à 7 h, chaque heure d'écran du soir J retarde le coucher de `perHour` min (nuit J + 1). */
  function screenInputs(perHour: number, answered = 90): AnalysisInputs {
    const random = seededRandom(9);
    const screenMinutes = new Map<string, number>();
    const hoursByDay = new Map<string, number>();
    for (let i = 1; i <= answered; i++) {
      const day = addDays(TODAY, -i);
      const minutes = [0, 30, 90, 150][Math.floor(random() * 4)];
      screenMinutes.set(day, minutes);
      hoursByDay.set(day, minutes / 60);
    }
    const nights = series(TODAY, 100, (i) => {
      const date = addDays(TODAY, i - 99);
      const hours = hoursByDay.get(addDays(date, -1)) ?? 0.5;
      return { asleepMinutes: Math.round(480 - perHour * hours + normalSample(random, 0, 5)) };
    });
    return { ...inputs(0), nights, screenMinutes };
  }

  it('retrouve un retard simulé de 25 min par heure d’écran, dans la fourchette', () => {
    const result = screenBedtimeAnalysis(screenInputs(25));
    expect(result.status).toBe('computed');
    const bed = result.estimates.find((e) => e.key === 'screenBedtime')!;
    expect(bed.low).toBeLessThanOrEqual(25);
    expect(bed.high).toBeGreaterThanOrEqual(25);
    expect(bed.estimate).toBeGreaterThan(13);
    expect(bed.unexpected).toBe(false);
  });

  it('trop peu de soirs avec une réponse : en attente, n sur 20', () => {
    expect(screenBedtimeAnalysis(screenInputs(25, 10))).toMatchObject({ status: 'waiting', days: 10, required: 20, estimates: [] });
  });

  it('sans aucune réponse : en attente à 0 jour', () => {
    expect(screenBedtimeAnalysis(inputs(0))).toMatchObject({ status: 'waiting', days: 0 });
  });
});

describe('durée du jour → sommeil (L13)', () => {
  /** Nuits de `count` jours se terminant à `today` ; le sommeil perd `perHour` min par heure de jour en plus. */
  function dayInputs(today: string, count: number, perHour: number, city?: AnalysisInputs['city']): AnalysisInputs {
    const random = seededRandom(3);
    const nights = series(today, count, (i) => {
      const date = addDays(today, i - count + 1);
      const hours = (dayLengthMinutes(date, city ?? cityById('paris')) ?? 720) / 60;
      return { asleepMinutes: Math.round(480 - perHour * (hours - 12) + normalSample(random, 0, 8)) };
    });
    return { ...inputs(0), nights, today, city };
  }

  it('assez de nuits sur une saison large : retrouve −10 min par heure de jour en plus', () => {
    const result = daylengthAnalysis(dayInputs('2026-12-01', 200, 10));
    expect(result.status).toBe('computed');
    const e = result.estimates[0];
    expect(e.key).toBe('daylengthSleep');
    expect(e.estimate).toBeLessThan(-5);
    expect(e.low).toBeLessThanOrEqual(-10);
    expect(e.high).toBeGreaterThanOrEqual(-10);
  });

  it('moins de 120 nuits : en attente, n sur 120', () => {
    expect(daylengthAnalysis(dayInputs('2026-12-01', 80, 10))).toMatchObject({ status: 'waiting', days: 80, required: 120, estimates: [] });
  });

  it('assez de nuits mais jours trop semblables (près de l’équateur) : bloquée, pas de résultat', () => {
    const equator = { id: 'x', name: 'x', lat: 0, lon: 0 };
    expect(daylengthAnalysis(dayInputs('2026-12-01', 150, 10, equator))).toMatchObject({ status: 'waiting', blocked: 'range', estimates: [] });
  });
});

describe('habitudes analysées ensemble (lot 6b)', () => {
  /** 95 jours notés ; `meal(drank, i)` : repas tardif du jour. Seul le repas tardif monte la FC de la nuit. */
  function twoHabits(meal: (drank: boolean, i: number) => boolean): AnalysisInputs {
    const random = seededRandom(7);
    const drank = new Set<string>();
    const late = new Set<string>();
    const log: BehaviorLog = new Map();
    for (let i = 1; i <= 95; i++) {
      const day = addDays(TODAY, -i);
      const a = random() < 0.35;
      const m = meal(a, i);
      if (a) drank.add(day);
      if (m) late.add(day);
      log.set(day, new Map([['alcohol', a], ['late-meal', m]]));
    }
    const nights = series(TODAY, 100, (i) => {
      const eve = addDays(TODAY, i - 100);
      return { hrvMs: 50 + normalSample(random, 0, 4), restingHr: 55 + (late.has(eve) ? 6 : 0) + normalSample(random, 0, 1) };
    });
    return { ...inputs(0), nights, behaviorLog: log };
  }

  it('tient compte de l’autre habitude : l’effet prêté à l’alcool s’efface, et la carte le dit', () => {
    // Repas tardif 6 soirs sur 10 avec alcool, 1 sur 10 sans.
    const random = seededRandom(11);
    const data = twoHabits((drank) => random() < (drank ? 0.6 : 0.1));
    const hr = alcoholCaffeineAnalysis(data).estimates.find((e) => e.key === 'alcoholNightHr')!;
    expect(hr.others).toEqual(['late-meal']);
    expect(Math.abs(hr.estimate)).toBeLessThan(Math.abs(hr.before!) * 0.75);
    expect(hr.linkedWith).toBeUndefined();
    expect(adjustmentNote(hr)).toContain('du repas tardif, l’effet de l’alcool');
  });

  it('presque toujours ensemble : inséparables, une seule carte, aucune découverte', () => {
    const data = twoHabits((drank, i) => (drank ? i % 10 !== 0 : false));
    const results = [alcoholCaffeineAnalysis(data), lateMealAnalysis(data)];
    expect(results[0].linked?.[0].habits).toEqual(['alcohol', 'late-meal']);
    expect(results[0].estimates.every((e) => e.linkedWith === 'late-meal' && e.others === undefined)).toBe(true);
    const shown = insightsOf(results);
    expect(shown.cards).toEqual([]);
    expect(shown.linked).toHaveLength(1);
    expect(shown.pending).toEqual([]);
    expect(discoveriesOfDay(results, new Map(), TODAY)).toEqual([]);
    expect(LINKED.title('alcohol', 'late-meal')).toBe('Alcool et repas tardif');
    expect(LINKED.finding('alcohol', 'late-meal')).toContain('L’alcool et le repas tardif');
  });
});
