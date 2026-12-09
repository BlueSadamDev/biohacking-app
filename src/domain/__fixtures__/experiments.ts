// Données FICTIVES pour les tests des expériences (lot 5e). Aucune vraie donnée de santé.

import { addDays } from '../dates';
import { drawPlan, type DayAnswer, type Experiment, type ExperimentKind } from '../experiments';
import type { NightValue } from '../nightly';
import { normalSample, seededRandom } from '../stats';
import { night } from './nights';

export const START = '2026-10-01';

export function experiment(kind: ExperimentKind = 'caffeine', overrides: Partial<Experiment> = {}): Experiment {
  return {
    id: 'exp-test',
    kind,
    hour: kind === 'caffeine' ? 14 : null,
    seed: 12345,
    start: START,
    plannedDays: kind === 'late-session' ? 42 : 20,
    extended: false,
    extendedFrom: null,
    status: 'running',
    end: null,
    result: null,
    ...overrides,
  };
}

/**
 * Nuits fictives : 60 nuits avant le début (norme), puis une nuit par jour d'expérience. Les nuits qui suivent un
 * jour « avec » ont `effect` minutes de sommeil en plus (négatif : en moins). Bruit normal de `noise` minutes.
 */
export function experimentNights(
  exp: Experiment,
  options: { effect?: number; noise?: number; days?: number; noiseSeed?: number; hrvEffect?: number } = {},
): NightValue[] {
  const { effect = 0, noise = 20, days = 20, noiseSeed = 7, hrvEffect = 0 } = options;
  const random = seededRandom(noiseSeed);
  const plan = drawPlan(exp.seed, days);
  const nights: NightValue[] = [];
  for (let i = -60; i <= days; i++) {
    const date = addDays(exp.start, i);
    // La nuit datée J + 1 suit le jour J : son « bras » est celui du jour J (rang i - 1).
    const arm = i >= 1 ? plan[i - 1] : null;
    const shift = arm === 'with' ? effect : 0;
    const hrvShift = arm === 'with' ? hrvEffect : 0;
    nights.push(
      night(date, {
        asleepMinutes: Math.round(450 + shift + normalSample(random, 0, noise)),
        hrvMs: 50 + hrvShift + normalSample(random, 0, 4),
      }),
    );
  }
  return nights;
}

/** Toutes les consignes suivies, du début au jour `days - 1`. */
export function allFollowed(start: string = START, days = 20): Map<string, DayAnswer> {
  const answers = new Map<string, DayAnswer>();
  for (let i = 0; i < days; i++) answers.set(addDays(start, i), { followed: true, source: 'manual' });
  return answers;
}
