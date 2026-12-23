// Lignes de l'accueil (refonte, étape 2). Données FICTIVES.

import { COACH_EFFORT_TARGET } from '../__fixtures__/coach';
import { experiment } from '../__fixtures__/experiments';
import type { EffortTarget } from '../effortTarget';
import type { HomeExperiment } from '../experimentView';
import type { ExperimentKind } from '../experiments';
import { nutritionDayView, type DayNutrition } from '../nutrition';
import type { SleepPrep } from '../sleepPrep';
import { textProblems } from './guard';
import { alertRow, bedRow, effortRow, experimentRow, proteinRow, type HomeRow } from './home';

type Ok = Extract<EffortTarget, { state: 'ok' }>;
const ok = (over: Partial<Ok> = {}): Ok => ({ ...(COACH_EFFORT_TARGET as Ok), ...over });
const today = (kind: ExperimentKind, arm: 'with' | 'without'): HomeExperiment => ({
  state: 'today',
  experiment: experiment(kind),
  arm,
  day: 5,
  total: 20,
});

describe('ligne Effort', () => {
  it.each<[string, EffortTarget, HomeRow]>([
    ['fourchette', ok(), { title: 'Effort conseillé', value: '25 à 40 min', detail: 'En effort modéré' }],
    ['plafond seul', ok({ low: 0, minutesLow: 0, minutesHigh: 30 }), { title: 'Effort conseillé', value: '30 min au plus', detail: 'En effort modéré' }],
    ['minutes égales', ok({ minutesLow: 30, minutesHigh: 30 }), { title: 'Effort conseillé', value: '30 min', detail: 'En effort modéré' }],
    ['minutes inconnues', ok({ low: 60, high: 90, minutesLow: null, minutesHigh: null }), { title: 'Effort', value: 'Charge 60 à 90' }],
    ['presque rien', ok({ low: 0, high: 5, minutesLow: 0, minutesHigh: 0 }), { title: 'Effort', value: 'Très léger' }],
    ['semaine très chargée', ok({ low: 0, high: 0 }), { title: 'Effort', value: 'Repos', detail: 'Derniers jours chargés' }],
    ['cible dépassée', ok({ progress: 'above' }), { title: 'Effort', value: 'Repos', detail: 'Cible du jour dépassée' }],
    ['cible atteinte', ok({ progress: 'within' }), { title: 'Effort', value: 'C’est fait', done: true }],
    ['calibration', { state: 'calibrating', days: 12, required: 28 }, { title: 'Effort', value: 'Calibration 12 / 28' }],
    ['nuit absente', { state: 'no-score' }, { title: 'Effort', value: 'Après ta nuit' }],
    ['charge non fiable', { state: 'not-measured' }, { title: 'Effort', value: 'Pas assez mesuré' }],
    ['profil incomplet', { state: 'profile-missing', missing: ['sex'] }, { title: 'Effort', value: 'À compléter' }],
    ['période', { state: 'period', type: 'travel' }, { title: 'Effort', value: 'En pause' }],
  ])('%s', (_name, target, row) => {
    expect(effortRow(target)).toEqual(row);
  });

  it('masquée tant que la cible n’est pas calculée', () => {
    expect(effortRow(null)).toBeNull();
  });
});

describe('ligne Expérience', () => {
  it('consigne du jour sans « Aujourd’hui », et le rappel seulement avant son heure', () => {
    expect(experimentRow(today('caffeine', 'without'), 810, 600)).toEqual({
      title: 'Aucune caféine après 14\u00a0h',
      detail: 'Expérience · jour 5 sur 20 · rappel\u00a0à\u00a013\u00a0h\u00a030',
    });
    expect(experimentRow(today('caffeine', 'without'), 810, 811)?.detail).toBe('Expérience · jour 5 sur 20');
  });

  it('chaque consigne commence par une majuscule, sans astérisque', () => {
    for (const kind of ['caffeine', 'alcohol', 'late-meal', 'screen', 'late-session'] as const) {
      for (const arm of ['with', 'without'] as const) {
        const title = experimentRow(today(kind, arm), null, 0)!.title;
        expect(title).toMatch(/^[A-ZÀ-Ý]/);
        expect(title).not.toMatch(/\*|\.$|^Aujourd/);
        expect(textProblems(title)).toEqual([]);
      }
    }
  });

  it('autres états', () => {
    const exp = experiment();
    expect(experimentRow(null, null, 0)).toBeNull();
    expect(experimentRow({ state: 'not-started', experiment: exp }, null, 0)?.value).toBe('Commence demain');
    expect(experimentRow({ state: 'waiting', experiment: exp }, null, 0)?.detail).toBe('Résultat après ta dernière nuit');
    expect(experimentRow({ state: 'finished', experiment: exp }, null, 0)?.value).toBe('Résultat prêt');
    expect(
      experimentRow(
        { state: 'paused', experiment: exp, period: { id: 'p', type: 'travel', start: '2026-10-02', end: null }, pauseDays: 1, longPause: false },
        null,
        0,
      )?.value,
    ).toBe('En pause');
  });
});

describe('lignes Coucher, Protéines et Alerte', () => {
  it('coucher : l’heure, ou « Pas encore connu »', () => {
    const prep = { advice: { state: 'ok', bedMinutes: 1370 } } as SleepPrep;
    expect(bedRow(prep)?.value).toBe('22 h 50');
    expect(bedRow({ advice: { state: 'none' } } as SleepPrep)?.value).toBe('Pas encore connu');
    expect(bedRow(null)).toBeNull();
  });

  it('protéines : valeur sur cible, cochée si atteinte ; sans cible ; sans repas', () => {
    const day = (proteinG: number | null) =>
      new Map([['2026-12-19', { date: '2026-12-19', meals: 3, energyKcal: 2000, proteinG, carbsG: 200, fatG: 60 } as unknown as DayNutrition]]);
    const view = (g: number | null, target: number | null) => nutritionDayView(day(g), '2026-12-19', target, null);
    expect(proteinRow(view(100, 137))).toEqual({ title: 'Protéines d’hier', value: '100 / 137 g', done: false });
    expect(proteinRow(view(140, 137))?.done).toBe(true);
    expect(proteinRow(view(115, null))?.value).toBe('115 g');
    expect(proteinRow(view(null, 137))?.value).toBe('—');
    expect(proteinRow(nutritionDayView(new Map(), '2026-12-19', 137, null))?.value).toBe('Aucun repas');
  });

  it('alerte : titre et niveau en toutes lettres', () => {
    expect(alertRow({ title: 'Coucher irrégulier', level: 'watch', theme: 'recovery' })).toEqual({
      title: 'Coucher irrégulier',
      detail: 'À surveiller · Récupération',
    });
  });
});

describe('effort commencé : ce qui reste', () => {
  const started = (done: number) => {
    const t = ok({ low: 60, high: 90, done, progress: 'below', capped: false });
    if (t.state !== 'ok') return t;
    return { ...t, detail: { ...t.detail, rawLow: 60, rawHigh: 90, rawDone: done, perModerateMinute: 1.25 } };
  };

  it('dit les minutes restantes et ce qui est déjà fait', () => {
    expect(effortRow(started(55))).toEqual({ title: 'Presque', value: '5 à 30 min', detail: 'Déjà fait : 55 sur 60 à 90' });
    expect(effortRow(started(10))).toMatchObject({ title: 'À faire encore', value: '40 à 65 min' });
  });
});
