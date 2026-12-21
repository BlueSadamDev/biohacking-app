// Tests du tri des pesées (lot 6, étape 3 ; fiche M3), sur des pesées et des nuits FICTIVES.

import { at, night } from './__fixtures__/nights';
import type { WeightEntry } from './daily';
import type { NightValue } from './nightly';
import { reviewWeighings, summarizeWeighings } from './weighings';

const zepp = (day: number, hour: number, minute: number, kg = 78): WeightEntry => ({
  time: at(2026, 12, day, hour, minute),
  kg,
  source: 'health_connect',
  origin: 'com.huami.watch.hmwatchmanager',
});
const manual = (day: number, hour: number, kg = 78): WeightEntry => ({
  time: at(2026, 12, day, hour, 0),
  kg,
  source: 'manual',
  origin: 'saisie manuelle',
});
const meal = (day: number, hour: number, minute = 0) => at(2026, 12, day, hour, minute);

/** Nuit fictive du 20 décembre : réveil à 7 h (la nuit fictive finit toujours à 7 h). */
const NIGHTS: NightValue[] = [night('2026-12-20'), night('2026-12-19')];

describe('tri des pesées', () => {
  it('garde une pesée Zepp prise dans les 2 heures après le réveil, avant le premier repas', () => {
    const r = reviewWeighings([zepp(20, 7, 30)], NIGHTS, [meal(20, 8, 15)]);
    expect(r.kept).toHaveLength(1);
    expect(r.discarded).toEqual([]);
  });

  it('écarte une pesée Zepp prise plus de 2 heures après le réveil', () => {
    const r = reviewWeighings([zepp(20, 9, 1), zepp(19, 9, 0)], NIGHTS, []);
    expect(r.discarded.map((d) => [d.entry.time, d.reason])).toEqual([[at(2026, 12, 20, 9, 1), 'late']]);
    expect(r.kept.map((e) => e.time)).toEqual([at(2026, 12, 19, 9, 0)]);
  });

  it('écarte une pesée Zepp prise après le premier repas (motif « après le repas » avant « tard »)', () => {
    const r = reviewWeighings([zepp(20, 7, 40), zepp(20, 12, 0)], NIGHTS, [meal(20, 7, 30)]);
    expect(r.discarded.map((d) => d.reason)).toEqual(['after-meal', 'after-meal']);
    expect(r.kept).toEqual([]);
  });

  it('un repas d’un autre jour n’écarte rien', () => {
    const r = reviewWeighings([zepp(20, 7, 40)], NIGHTS, [meal(19, 7, 0), meal(21, 6, 0)]);
    expect(r.kept).toHaveLength(1);
  });

  it('la saisie du journal fait toujours foi, même tard ou après un repas', () => {
    const r = reviewWeighings([manual(20, 15)], NIGHTS, [meal(20, 8)]);
    expect(r.kept).toHaveLength(1);
    expect(r.discarded).toEqual([]);
  });

  it('sans heure de réveil connue : gardée et signalée non vérifiée ; écartée seulement après un repas', () => {
    const kept = reviewWeighings([zepp(18, 7, 30)], NIGHTS, []);
    expect(kept.kept).toHaveLength(1);
    expect(kept.unverified).toBe(1);
    const dropped = reviewWeighings([zepp(18, 9, 30)], NIGHTS, [meal(18, 8)]);
    expect(dropped.discarded.map((d) => d.reason)).toEqual(['after-meal']);
  });

  it('une pesée avant le réveil reste valable', () => {
    expect(reviewWeighings([zepp(20, 5, 0)], NIGHTS, []).kept).toHaveLength(1);
  });
});

describe('résumé de la période', () => {
  it('compte les jours pesés et les pesées écartées sur 14 jours, par motif', () => {
    const entries = [zepp(20, 7, 30), zepp(19, 7, 30), zepp(19, 8, 0), zepp(18, 12, 0), manual(17, 8), zepp(1, 7, 0)];
    const review = reviewWeighings(entries, NIGHTS, [meal(18, 9)]);
    const s = summarizeWeighings(review, '2026-12-21');
    expect(s).toMatchObject({ days: 3, periodDays: 14, discarded: { late: 0, 'after-meal': 1 } });
    // Jours pesés : les 20, 19 (deux pesées, un jour) et 17 ; le 18 est écarté ; le 1er décembre est hors des 14 jours.
  });
});
