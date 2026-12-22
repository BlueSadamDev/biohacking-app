// Onglet Tendances (refonte, étape 3). Données FICTIVES.

import { experiment } from './__fixtures__/experiments';
import { series, type NightOptions } from './__fixtures__/nights';
import type { Period } from './periods';
import type { Metric } from './recap';
import { experimentsRow } from './texts/trends';
import { measureTrend, weightDirection } from './trends';

const TODAY = '2026-03-30';
/** 23 nuits de base puis 7 nuits récentes. */
const nights = (before: NightOptions, recent: NightOptions) => series(TODAY, 30, (i) => (i < 23 ? before : recent));

describe('mot de tendance : 7 jours comparés à 30', () => {
  it.each<[string, Metric, NightOptions, NightOptions, string]>([
    ['HRV : écart de moins de 3 %', 'hrv', { hrvMs: 50 }, { hrvMs: 51.5 }, 'stable'],
    ['HRV en hausse', 'hrv', { hrvMs: 50 }, { hrvMs: 56 }, 'up'],
    ['HRV en baisse', 'hrv', { hrvMs: 50 }, { hrvMs: 45 }, 'down'],
    ['FC au repos : moins de 1 bpm', 'restingHr', { restingHr: 55 }, { restingHr: 56 }, 'stable'],
    ['FC au repos en baisse', 'restingHr', { restingHr: 55 }, { restingHr: 52 }, 'down'],
    ['sommeil : moins de 20 min', 'sleep', { asleepMinutes: 420 }, { asleepMinutes: 440 }, 'stable'],
    ['sommeil en hausse', 'sleep', { asleepMinutes: 420 }, { asleepMinutes: 460 }, 'up'],
  ])('%s', (_name, metric, before, recent, expected) => {
    expect(measureTrend(nights(before, recent), metric, TODAY).direction).toBe(expected);
  });

  it('pas de mot sans assez de nuits, sur 7 jours ou sur 30', () => {
    expect(measureTrend(series(TODAY, 13), 'sleep', TODAY).direction).toBeNull();
    expect(measureTrend(series(TODAY, 14), 'sleep', TODAY).direction).toBe('stable');
    // Dernière nuit il y a 5 jours : 2 nuits seulement sur 7 jours.
    expect(measureTrend(series('2026-03-25', 40), 'sleep', TODAY).direction).toBeNull();
  });

  it('pas de mot si une période touche les 7 derniers jours ; une période plus ancienne est écartée du calcul', () => {
    const period = (start: string, end: string): Period => ({ id: 'p', type: 'sick', start, end, note: null }) as unknown as Period;
    const data = nights({ hrvMs: 50 }, { hrvMs: 40 });
    expect(measureTrend(data, 'hrv', TODAY, [period('2026-03-27', '2026-03-28')]).direction).toBeNull();
    const sick = series(TODAY, 30, (i) => ({ hrvMs: i >= 10 && i < 16 ? 20 : 50 }));
    expect(measureTrend(sick, 'hrv', TODAY).direction).toBe('up');
    expect(measureTrend(sick, 'hrv', TODAY, [period('2026-03-11', '2026-03-16')]).direction).toBe('stable');
  });

  it('courbe : 30 jours, un trou les jours sans mesure', () => {
    const { points, average } = measureTrend(series('2026-03-29', 5, () => ({ restingHr: 54 })), 'restingHr', TODAY);
    expect(points).toHaveLength(30);
    expect(points.slice(-7)).toEqual([null, 54, 54, 54, 54, 54, null]);
    expect(average).toBe(54);
    expect(measureTrend([], 'sleep', TODAY)).toMatchObject({ average: null, direction: null });
  });

  it('poids : le mot suit la règle existante sur 28 jours', () => {
    expect([null, 'loss', 'stable', 'slow-gain', 'fast-gain'].map((t) => weightDirection(t as never))).toEqual([null, 'down', 'stable', 'up', 'up']);
  });
});

describe('ligne « Mes expériences »', () => {
  it('dit où en est l’expérience, sans jamais donner son effet', () => {
    const e = experiment('caffeine');
    expect(experimentsRow(null)).toEqual({ title: 'Mes expériences' });
    expect(experimentsRow({ state: 'today', experiment: e, arm: 'with', day: 6, total: 20 }).value).toBe('Jour 6 sur 20');
    expect(experimentsRow({ state: 'finished', experiment: e }).value).toBe('Résultat prêt');
  });
});
