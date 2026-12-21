// Textes des repas protéinés (lot 6, étape 2) : constat, détail, action, légende, Contrôle des données.

import { at } from '../__fixtures__/nights';
import type { Meal } from '../nutrition';
import { proteinMeals, type ProteinMeals } from '../proteinMeals';
import { plainText } from './markup';
import {
  PROTEIN_MEALS,
  proteinMealsAction,
  proteinMealsCheckLines,
  proteinMealsConstat,
  proteinMealsDetail,
  proteinMealsLegend,
} from './proteinMeals';

const rec = (hour: number, minute: number, proteinG: number | null, day = 19): Meal => ({
  start: at(2026, 12, day, hour, minute),
  energyKcal: 100,
  proteinG,
  carbsG: 10,
  fatG: 5,
  origin: 'exemple.suivi.macro',
});
const D = '2026-12-19';

function ok(meals: Meal[]): Extract<ProteinMeals, { state: 'ok' }> {
  const r = proteinMeals(meals, D, 78.4);
  if (r.state !== 'ok') throw new Error('attendu');
  return r;
}

// 2 repas protéinés sur 4 ; le goûter de 16 h (12 g) est le plus pauvre.
const FOUR = [rec(8, 0, 18), rec(12, 30, 45), rec(16, 0, 12), rec(20, 0, 40), rec(12, 0, 40, 18)];

describe('repas protéinés : textes', () => {
  it('constat, seuil, repère et moyenne', () => {
    const r = ok(FOUR);
    expect(plainText(proteinMealsConstat(r))).toBe('Hier, 2 repas sur 4 t’ont apporté assez de protéines.');
    expect(proteinMealsDetail(r)).toBe(
      'Un repas compte à partir de 31 g (0,4 g par kg de ton poids). Repère : 3 repas par jour. Sur 7 jours : 1,5 repas par jour en moyenne.',
    );
    expect(proteinMealsLegend(r)).toBe('Pointillés : 31 g. Repas regroupés quand ils sont écrits à moins de 45 min d’écart.');
  });

  it('action : le repas le plus pauvre, avec ce qui manque à 5 g près', () => {
    expect(plainText(proteinMealsAction(ok(FOUR)))).toBe('Ajoute environ 20 g de protéines à ton repas de 16 h.');
    expect(plainText(proteinMealsAction(ok([rec(8, 0, 5), rec(13, 0, 35), rec(20, 0, 33)])))).toBe(
      'Ajoute environ 25 g de protéines à ton premier repas.',
    );
    expect(plainText(proteinMealsAction(ok([rec(8, 0, 35), rec(13, 0, 33), rec(20, 0, 5)])))).toContain('dernier repas');
  });

  it('repère atteint : bien réparties ; trop peu de repas : un repas à ajouter', () => {
    expect(plainText(proteinMealsAction(ok([rec(8, 0, 35), rec(13, 0, 40), rec(20, 0, 45)])))).toBe('Tes protéines sont bien réparties.');
    expect(plainText(proteinMealsAction(ok([rec(8, 0, 35), rec(13, 0, 40)])))).toBe('Ajoute un repas avec assez de protéines dans ta journée.');
  });

  it('constat quand aucun repas n’atteint le seuil, ou un seul repas', () => {
    expect(plainText(proteinMealsConstat(ok([rec(8, 0, 10), rec(13, 0, 12)])))).toBe('Hier, aucun de tes 2 repas ne t’a apporté assez de protéines.');
    expect(plainText(proteinMealsConstat(ok([rec(8, 0, 10)])))).toBe('Hier, ton seul repas ne t’a pas apporté assez de protéines.');
    expect(plainText(proteinMealsConstat(ok([rec(8, 0, 40)])))).toBe('Hier, 1 repas sur 1 t’a apporté assez de protéines.');
  });

  it('jamais de couleur ni de promesse : la dernière ligne rappelle que c’est un repère', () => {
    expect(PROTEIN_MEALS.verdict).toBe('Un repère, pas un verdict : c’est surtout ton total du jour qui compte.');
  });

  it('Contrôle des données : poids, seuil, chaque repas, résumé et repas le plus pauvre', () => {
    const lines = proteinMealsCheckLines(ok(FOUR));
    expect(lines[0]).toBe('Poids moyen 7 jours : 78,4 kg ; seuil d’un repas protéiné : 31 g (0,4 g par kg).');
    expect(lines).toContain('Repas de 16 h : 12 g (1 enregistrement), sous le seuil.');
    expect(lines).toContain('Repas protéinés : 2 sur 4 (repère 3), moyenne 1,5 sur 7 jours.');
    expect(lines[lines.length - 1]).toBe('Repas le plus pauvre : repas de 16 h, il manque 20 g (arrondi à 5 g).');
    expect(proteinMealsCheckLines(null)).toEqual(['Pas encore de calcul des repas.']);
    expect(proteinMealsCheckLines({ state: 'no-meals', date: D })).toEqual(['2026-12-19 : aucun repas Suivi macro.']);
  });
});
