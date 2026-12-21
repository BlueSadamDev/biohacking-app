// Textes de la composition corporelle : constat de tête, légendes, jamais « muscle » ni « gras » conclu.

import { fatTrend, waistTrend, type BodyMeasure } from '../bodyMeasures';
import { plainText } from './markup';
import { BODY_MEASURES, bodyConstat, fatNotEnough, fatValue, waistValue, weightLegend, weighingCheckLines } from './bodyMeasures';

const TODAY = '2026-12-21';
const waist = (date: string, value: number): BodyMeasure => ({ kind: 'waist', date, value });

describe('composition corporelle : textes', () => {
  it('constat du tour de taille seulement au-delà du seuil', () => {
    const w = waistTrend([waist('2026-11-20', 86), waist('2026-12-18', 84)], TODAY);
    const f = fatTrend([], TODAY);
    expect(plainText(bodyConstat(f, w) as string)).toBe('Ton tour de taille a baissé de 2 cm en un mois.');
    const small = waistTrend([waist('2026-11-20', 84.5), waist('2026-12-18', 84)], TODAY);
    expect(bodyConstat(f, small)).toBeNull();
  });

  it('ne conclut jamais muscle ou gras', () => {
    const w = waistTrend([waist('2026-11-20', 86), waist('2026-12-18', 84)], TODAY);
    const text = bodyConstat(fatTrend([], TODAY), w) as string;
    expect(text).not.toMatch(/muscle|gras/i);
  });

  it('légende du poids : écartées mentionnées seulement s’il y en a', () => {
    const none = { days: 9, discarded: { late: 0, 'after-meal': 0 }, unverified: 0, periodDays: 14 };
    expect(weightLegend(none)).toBe('Moyenne sur 7 jours. 9 pesées sur 14 jours.');
    const some = { ...none, discarded: { late: 0, 'after-meal': 2 } };
    expect(weightLegend(some)).toBe('Moyenne sur 7 jours. 9 pesées sur 14 jours, 2 écartées (prises après le premier repas).');
  });

  it('masse grasse et tour de taille', () => {
    expect(fatValue(fatTrend([], TODAY))).toBeNull();
    expect(fatNotEnough(2, 4)).toBe('Pas assez de mesures : 2 sur 4 en 14 jours.');
    expect(waistValue(waistTrend([waist('2026-12-12', 84.2)], TODAY))).toBe('84,2 cm · 12 déc.');
    expect(plainText(BODY_MEASURES.sheetProtocol)).toContain('au niveau du nombril');
  });

  it('lignes de Contrôle des données', () => {
    const s = { days: 9, discarded: { late: 1, 'after-meal': 2 }, unverified: 1, periodDays: 14 };
    const lines = weighingCheckLines(s, 5, 6);
    expect(lines).toHaveLength(5);
    expect(lines[2]).toContain('2 après le premier repas');
  });
});
