// Tests de la masse grasse et du tour de taille (lot 6, étape 3), sur des mesures FICTIVES.

import { addDays } from './dates';
import { fatTrend, parseBodyFat, parseWaist, waistTrend, type BodyMeasure } from './bodyMeasures';

const TODAY = '2026-12-21';
const fat = (daysAgo: number, value: number): BodyMeasure => ({ kind: 'body_fat', date: addDays(TODAY, -daysAgo), value });
const waist = (daysAgo: number, value: number): BodyMeasure => ({ kind: 'waist', date: addDays(TODAY, -daysAgo), value });

describe('saisies', () => {
  it('masse grasse de 3 à 60 %, une décimale, virgule ou point', () => {
    expect(parseBodyFat('17,4')).toBe(17.4);
    expect(parseBodyFat('17.44')).toBe(17.4);
    expect(parseBodyFat('')).toBeNull();
    expect(parseBodyFat('2.9')).toBe('invalid');
    expect(parseBodyFat('60.1')).toBe('invalid');
    expect(parseBodyFat('abc')).toBe('invalid');
  });

  it('tour de taille de 40 à 200 cm', () => {
    expect(parseWaist('86,5')).toBe(86.5);
    expect(parseWaist('39')).toBe('invalid');
    expect(parseWaist('201')).toBe('invalid');
    expect(parseWaist('')).toBeNull();
  });
});

describe('tendance de la masse grasse', () => {
  it('demande au moins 4 saisies sur 14 jours', () => {
    expect(fatTrend([fat(0, 17), fat(3, 17), fat(6, 17)], TODAY)).toEqual({ state: 'not-enough', count: 3, required: 4 });
    // Une saisie de plus de 14 jours ne compte pas.
    expect(fatTrend([fat(0, 17), fat(3, 17), fat(6, 17), fat(14, 17)], TODAY)).toMatchObject({ state: 'not-enough', count: 3 });
    expect(fatTrend([fat(0, 17), fat(3, 17), fat(6, 17), fat(13, 17)], TODAY)).toMatchObject({ state: 'ok', count: 4 });
  });

  it('moyenne des saisies des 14 derniers jours', () => {
    const t = fatTrend([fat(0, 16), fat(4, 17), fat(8, 18), fat(12, 17)], TODAY);
    expect(t).toMatchObject({ state: 'ok', average: 17, change: null, direction: null });
  });

  it('une variation de moins d’1 point n’est jamais un changement', () => {
    const now = [fat(0, 17.2), fat(3, 17.0), fat(6, 16.8), fat(9, 17.0)];
    const before = [fat(15, 17.6), fat(18, 17.8), fat(21, 17.4), fat(24, 17.6)];
    const t = fatTrend([...now, ...before], TODAY);
    expect(t).toMatchObject({ state: 'ok', direction: 'stable' });
    if (t.state === 'ok') expect(Math.abs(t.change as number)).toBeLessThan(1);
  });

  it('une baisse d’au moins 1 point en 4 semaines est un changement', () => {
    const now = [fat(0, 16), fat(3, 16), fat(6, 16), fat(9, 16)];
    const before = [fat(15, 17.5), fat(18, 17.5), fat(21, 17.5), fat(24, 17.5)];
    const t = fatTrend([...now, ...before], TODAY);
    expect(t).toMatchObject({ state: 'ok', direction: 'down', change: -1.5 });
    const up = fatTrend([...before.map((m) => ({ ...m, value: 16 })), ...now.map((m) => ({ ...m, value: 17.5 }))], TODAY);
    expect(up).toMatchObject({ direction: 'up', change: 1.5 });
  });

  it('sans assez de saisies avant, la variation n’est pas calculable', () => {
    const t = fatTrend([fat(0, 16), fat(3, 16), fat(6, 16), fat(9, 16), fat(15, 18)], TODAY);
    expect(t).toMatchObject({ state: 'ok', change: null, direction: null });
  });

  it('la courbe est lissée et vide sans au moins 2 saisies', () => {
    const t = fatTrend([fat(0, 16), fat(3, 16), fat(6, 16), fat(9, 16)], TODAY);
    if (t.state !== 'ok') throw new Error('attendu');
    expect(t.curve).toHaveLength(56);
    expect(t.curve[55]).toEqual({ date: TODAY, value: 16 });
    expect(t.curve[0].value).toBeNull();
  });
});

describe('tour de taille', () => {
  it('sans mesure : rappel dû, rien à comparer', () => {
    expect(waistTrend([], TODAY)).toEqual({ last: null, ageDays: null, reminderDue: true, change: null, direction: null, months: [] });
  });

  it('rappel seulement quand la dernière mesure a plus de 30 jours', () => {
    expect(waistTrend([waist(30, 86)], TODAY).reminderDue).toBe(false);
    expect(waistTrend([waist(31, 86)], TODAY)).toMatchObject({ reminderDue: true, ageDays: 31 });
    expect(waistTrend([waist(2, 86)], TODAY)).toMatchObject({ reminderDue: false, last: { value: 86 } });
  });

  it('variation sur environ un mois : changement à partir d’1 cm', () => {
    const t = waistTrend([waist(30, 88), waist(2, 86)], TODAY);
    // Dernière mesure il y a 2 jours ; comparaison avec celle d'il y a 30 jours (28 jours avant la dernière).
    expect(t).toMatchObject({ change: -2, direction: 'down' });
    expect(waistTrend([waist(30, 86.6), waist(2, 86)], TODAY)).toMatchObject({ direction: 'stable' });
    expect(waistTrend([waist(30, 86), waist(2, 87)], TODAY)).toMatchObject({ change: 1, direction: 'up' });
  });

  it('pas de variation sans mesure d’il y a environ un mois', () => {
    expect(waistTrend([waist(10, 88), waist(2, 86)], TODAY)).toMatchObject({ change: null, direction: null });
    expect(waistTrend([waist(80, 90), waist(2, 86)], TODAY)).toMatchObject({ change: null });
  });

  it('un point par mois (la dernière mesure du mois), 6 mois au plus', () => {
    const many = [10, 40, 70, 100, 130, 160, 190, 220].map((d, i) => waist(d, 90 - i));
    const t = waistTrend([...many, waist(1, 80)], TODAY);
    expect(t.months).toHaveLength(6);
    expect(t.months[t.months.length - 1]).toEqual({ month: '2026-12', value: 80 });
  });
});
