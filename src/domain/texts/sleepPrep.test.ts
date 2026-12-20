// Textes de la nuit (lot 6, étape 1) : variantes de la carte, ligne du récap, notification. Données FICTIVES.

import { night } from '../__fixtures__/nights';
import { addDays } from '../dates';
import type { NightValue } from '../nightly';
import { buildSleepPrep, type SleepPrep } from '../sleepPrep';
import { plainText } from './markup';
import { bedtimeNotificationBody, bedtimeRecapLine, nightCardText, sleepPrepCheckLines } from './sleepPrep';

const TODAY = '2026-12-20';

function nights(count: number, asleep: number, wake: [number, number] = [7, 5]): NightValue[] {
  return Array.from({ length: count }, (_, i) => {
    const date = addDays(TODAY, i - count + 1);
    const base = night(date, { asleepMinutes: asleep });
    const [y, m, d] = date.split('-').map(Number);
    const end = new Date(y, m - 1, d, wake[0], wake[1]).getTime();
    return { ...base, sleep: { ...base.sleep, start: end - asleep * 60000, end } };
  });
}

/** 30 nuits de 7 h 30, dont les 7 dernières durent `recent` minutes (la dette vient de la dernière semaine). */
function withShortWeek(recent: number): NightValue[] {
  return [...nights(30, 450).slice(0, 23), ...nights(7, recent)];
}

const prepOf = (list: NightValue[]): SleepPrep => buildSleepPrep(list, TODAY, [], 450);

describe('carte « Ta nuit »', () => {
  it('avec dette : heure, dette en heures et minutes, raison', () => {
    // 6 h 30 pendant la dernière semaine : dette de 7 h, rattrapage plafonné à 30 min.
    const card = nightCardText(prepOf(withShortWeek(390)));
    expect(plainText(card.constat)).toMatch(/^Couche-toi vers \d+ h( \d{2})? ce soir\.$/);
    expect(card.detail).toContain('Il te manque 7 h de sommeil sur tes 7 dernières nuits.');
    expect(card.detail).toContain('Demain, tu te lèves vers 7 h 05');
    expect(card.detail).toContain('tes 7 h 30 visées et 30 min de rattrapage');
    expect(card.bars).toBe(true);
    expect(card.detail).not.toMatch(/%/);
  });

  it('dette nulle', () => {
    const card = nightCardText(prepOf(nights(30, 450)));
    expect(plainText(card.constat)).toBe('Ta dette de sommeil est rattrapée.');
    expect(card.detail).toContain('pour garder tes 7 h 30 visées.');
  });

  it('pas d’heure de lever connue (3 nuits dont 1 de semaine) : nuits retenues et pas de barres', () => {
    const card = nightCardText(prepOf(nights(3, 450)));
    expect(plainText(card.constat)).toContain('il faut 5 nuits de semaine');
    expect(card.detail).toBe('1 nuit de semaine retenue. Porte le bracelet la nuit.');
    expect(card.bars).toBe(false);
  });

  it('dette non calculable mais heure connue : pas de rattrapage', () => {
    const list = nights(30, 450).filter((n) => n.date < '2026-12-17');
    const card = nightCardText(prepOf(list));
    expect(card.detail).toContain('Pas de dette calculable : il manque des nuits cette semaine.');
    expect(card.detail).not.toContain('rattrapage');
  });

  it('heure limitée : la raison l’explique', () => {
    // Coucher habituel tard (réveil 11 h, 6 h dormies : coucher 5 h) mais besoin long : l'heure voulue est plus de 1 h avant.
    const card = nightCardText(prepOf(nights(30, 360, [11, 0])));
    expect(card.detail).toContain('Plus tôt, ton coucher deviendrait irrégulier');
  });
});

describe('récap et notification', () => {
  it('ligne du récap avec et sans dette', () => {
    expect(bedtimeRecapLine(prepOf(withShortWeek(390)))).toMatch(/^Ce soir : couche-toi vers \d+ h( \d{2})? \(dette de 7 h\)\.$/);
    expect(bedtimeRecapLine(prepOf(nights(30, 450)))).toMatch(/^Ce soir : couche-toi vers \d+ h( \d{2})?\.$/);
    expect(bedtimeRecapLine(prepOf(nights(2, 450)))).toBeNull();
  });

  it('notification : rattrapage de la dette ou garder le sommeil visé', () => {
    const withDebt = prepOf(withShortWeek(390)).advice;
    const noDebt = prepOf(nights(30, 450)).advice;
    if (withDebt.state !== 'ok' || noDebt.state !== 'ok') throw new Error('heure attendue');
    expect(bedtimeNotificationBody(withDebt)).toMatch(/pour rattraper ta dette de sommeil\.$/);
    expect(bedtimeNotificationBody(noDebt)).toMatch(/pour garder tes 7 h 30\.$/);
  });
});

describe('carte « Nuit » de Contrôle des données', () => {
  it('détaille la dette nuit par nuit, le réveil prévu, le rattrapage et l’heure conseillée', () => {
    const lines = sleepPrepCheckLines(prepOf(withShortWeek(390)));
    expect(lines[0]).toBe('Sommeil visé : 7 h 30.');
    expect(lines[1]).toBe('Nuits mesurées : 7 sur 7.');
    expect(lines[2]).toBe('2026-12-14 : 6 h 30 dormies, manque 1 h.');
    expect(lines).toContain('Dette de sommeil : 7 h.');
    expect(lines.some((l) => l.startsWith('Heure de réveil prévue demain : 7 h 05 (médiane de 14 nuits de semaine'))).toBe(true);
    expect(lines.some((l) => l.startsWith('Rattrapage compris : 30 min.'))).toBe(true);
    expect(lines[lines.length - 1]).toMatch(/^Heure conseillée : \d+ h( \d{2})?/);
  });

  it('dit pourquoi il n’y a ni dette ni heure', () => {
    const lines = sleepPrepCheckLines(prepOf(nights(3, 450)));
    expect(lines).toContain('Dette non calculable : 3 nuits mesurées, 5 requises.');
    expect(lines.some((l) => l.startsWith('Pas d’heure de réveil : 1 nuits de semaine retenues, 5 requises.'))).toBe(true);
    expect(lines[lines.length - 1]).toBe('Pas d’heure conseillée.');
    expect(sleepPrepCheckLines(null)).toEqual(['Pas encore de calcul de la nuit.']);
  });
});
