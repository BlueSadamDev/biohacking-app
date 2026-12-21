// Tests des repas protéinés (lot 6, étape 2) sur des repas FICTIFS. Poids moyen fictif : 78,4 kg (seuil 31 g).

import { at } from './__fixtures__/nights';
import type { Meal } from './nutrition';
import { groupMealsByDay, proteinMealThreshold, proteinMeals } from './proteinMeals';
import { SETTINGS } from './settings';

const ORIGIN = 'exemple.suivi.macro';
const rec = (day: number, hour: number, minute: number, proteinG: number | null): Meal => ({
  start: at(2026, 12, day, hour, minute),
  energyKcal: 100,
  proteinG,
  carbsG: 10,
  fatG: 5,
  origin: ORIGIN,
});

/** Hier (19 décembre) : petit-déjeuner 8 h (2 aliments), déjeuner 12 h 30 (3 aliments), goûter 16 h, dîner 20 h. */
const YESTERDAY: Meal[] = [
  rec(19, 8, 0, 10),
  rec(19, 8, 10, 8),
  rec(19, 12, 30, 20),
  rec(19, 12, 40, 15),
  rec(19, 12, 50, 10),
  rec(19, 16, 0, 12),
  rec(19, 20, 0, 40),
];
const D = '2026-12-19';

describe('regroupement des repas', () => {
  it('regroupe les enregistrements à moins de 45 min d’écart et additionne les protéines', () => {
    const meals = groupMealsByDay(YESTERDAY).get(D)!;
    expect(meals.map((m) => [m.proteinG, m.records])).toEqual([[18, 2], [45, 3], [12, 1], [40, 1]]);
  });

  it('suit l’écart d’enregistrement en enregistrement, pas depuis le premier', () => {
    const chain = [rec(19, 8, 0, 5), rec(19, 8, 40, 5), rec(19, 9, 20, 5), rec(19, 10, 5, 5)];
    expect(groupMealsByDay(chain).get(D)!.map((m) => m.records)).toEqual([3, 1]);
  });

  it('un repas sans aucune valeur de protéines reste sans valeur', () => {
    const meals = groupMealsByDay([rec(19, 8, 0, null), rec(19, 8, 5, null), rec(19, 13, 0, 30)]).get(D)!;
    expect(meals.map((m) => m.proteinG)).toEqual([null, 30]);
  });
});

describe('seuil d’un repas protéiné', () => {
  it('0,4 g par kg, arrondi au gramme', () => {
    expect(proteinMealThreshold(78.4)).toBe(31);
    expect(proteinMealThreshold(70)).toBe(28);
  });
});

describe('repas protéinés du jour', () => {
  it('compte les repas au seuil ou au-dessus (le seuil affiché décide)', () => {
    const r = proteinMeals(YESTERDAY, D, 78.4);
    expect(r).toMatchObject({ state: 'ok', thresholdG: 31, count: 2, benchmark: 3, reached: false });
    if (r.state === 'ok') expect(r.meals.map((m) => m.protein)).toEqual([false, true, false, true]);
    const exact = proteinMeals([rec(19, 12, 0, 31)], D, 78.4);
    expect(exact).toMatchObject({ state: 'ok', count: 1 });
  });

  it('vise le repas le plus pauvre et arrondit ce qui manque à 5 g', () => {
    const r = proteinMeals(YESTERDAY, D, 78.4);
    if (r.state !== 'ok') throw new Error('attendu');
    // Goûter de 16 h : 12 g, il manque 19 g, arrondi à 20 g. C'est un repas du milieu.
    expect(r.poorest).toEqual({ position: 'middle', minuteOfDay: 16 * 60, proteinG: 12, missingG: 20 });
  });

  it('désigne le premier ou le dernier repas quand c’est le plus pauvre', () => {
    const first = proteinMeals([rec(19, 8, 0, 5), rec(19, 13, 0, 35), rec(19, 20, 0, 33)], D, 78.4);
    const last = proteinMeals([rec(19, 8, 0, 35), rec(19, 13, 0, 33), rec(19, 20, 0, 5)], D, 78.4);
    expect(first).toMatchObject({ poorest: { position: 'first', missingG: 25 } });
    expect(last).toMatchObject({ poorest: { position: 'last', missingG: 25 } });
  });

  it('au moins un cran de 5 g, et rien quand le repère est atteint', () => {
    const near = proteinMeals([rec(19, 8, 0, 30), rec(19, 13, 0, 40)], D, 78.4);
    expect(near).toMatchObject({ poorest: { missingG: 5 } });
    const spread = proteinMeals([rec(19, 8, 0, 35), rec(19, 13, 0, 40), rec(19, 20, 0, 45)], D, 78.4);
    expect(spread).toMatchObject({ state: 'ok', count: 3, reached: true, poorest: null });
  });

  it('ne cible pas un repas qui atteint déjà le seuil (trop peu de repas)', () => {
    const r = proteinMeals([rec(19, 8, 0, 35), rec(19, 13, 0, 40)], D, 78.4);
    expect(r).toMatchObject({ state: 'ok', count: 2, reached: false, poorest: { missingG: 0 } });
  });

  it('moyenne sur 7 jours : seulement les jours avec repas', () => {
    const week = [
      ...YESTERDAY, // 2 repas protéinés
      rec(18, 12, 0, 40), // 1
      rec(17, 12, 0, 40),
      rec(17, 20, 0, 40),
      rec(17, 8, 0, 35), // 3
      // 16 décembre : aucun repas, ne compte pas
      rec(12, 12, 0, 40), // hors des 7 jours
    ];
    const r = proteinMeals(week, D, 78.4);
    expect(r).toMatchObject({ state: 'ok', weekAverage: 2 });
  });

  it('ignore les repas sans valeur dans le repas le plus pauvre', () => {
    const r = proteinMeals([rec(19, 8, 0, null), rec(19, 13, 0, 20)], D, 78.4);
    expect(r).toMatchObject({ state: 'ok', count: 0, poorest: { position: 'last', proteinG: 20 } });
  });

  it('pas calculable : sans pesée, ou sans repas', () => {
    expect(proteinMeals(YESTERDAY, D, null)).toEqual({ state: 'no-weight', date: D });
    expect(proteinMeals(YESTERDAY, '2026-12-18', 78.4)).toEqual({ state: 'no-meals', date: '2026-12-18' });
    expect(proteinMeals([], D, 78.4)).toEqual({ state: 'no-meals', date: D });
    expect(proteinMeals([], D, null)).toEqual({ state: 'no-meals', date: D });
  });
});

it('les réglages de départ suivent le cahier des charges', () => {
  const n = SETTINGS.nutrition;
  expect([n.proteinMealGPerKg, n.proteinMealsPerDay, n.mealGapMinutes]).toEqual([0.4, 3, 45]);
});
