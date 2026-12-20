// Tests de la préparation de la nuit (lot 6, étape 1), sur des nuits FICTIVES.
// Dimanche 20 décembre 2026 : « ce soir » précède un lundi (jour travaillé).

import { night } from './__fixtures__/nights';
import { addDays } from './dates';
import type { NightValue } from './nightly';
import type { Period } from './periods';
import { SETTINGS } from './settings';
import {
  bedtimeAdvice,
  bedtimeReminderAt,
  buildSleepPrep,
  dayTypeOf,
  sleepDebt,
  typicalNights,
  type SleepDebt,
  type Typical,
} from './sleepPrep';

const TODAY = '2026-12-20';
const NEED = 450;

/** Nuit fictive qui finit à `wake` (heures décimales) et dure `asleep` minutes. */
function nightAt(date: string, wake: [number, number], asleep: number): NightValue {
  const base = night(date, { asleepMinutes: asleep });
  const [y, m, d] = date.split('-').map(Number);
  const end = new Date(y, m - 1, d, wake[0], wake[1]).getTime();
  return { ...base, sleep: { ...base.sleep, start: end - asleep * 60000, end } };
}

/** Les `count` nuits qui finissent le `last`, avec les durées données (la plus ancienne d'abord). */
function week(last: string, durations: (number | null)[]): NightValue[] {
  const out: NightValue[] = [];
  durations.forEach((asleep, i) => {
    if (asleep !== null) out.push(nightAt(addDays(last, i - durations.length + 1), [7, 0], asleep));
  });
  return out;
}

describe('dette de sommeil', () => {
  it('additionne besoin moins durée dormie sur les 7 dernières nuits', () => {
    // 6 h × 7 nuits : 90 min de manque chaque nuit.
    const debt = sleepDebt(week(TODAY, Array(7).fill(360)), TODAY, [], NEED);
    expect(debt).toMatchObject({ state: 'ok', minutes: 630, measured: 7 });
  });

  it('une nuit longue rembourse d’autant', () => {
    const debt = sleepDebt(week(TODAY, [360, 360, 360, 360, 360, 360, 540]), TODAY, [], NEED);
    // 6 × 90 − 90 = 450.
    expect(debt).toMatchObject({ state: 'ok', minutes: 450 });
  });

  it('ne descend jamais sous 0', () => {
    const debt = sleepDebt(week(TODAY, Array(7).fill(540)), TODAY, [], NEED);
    expect(debt).toMatchObject({ state: 'ok', minutes: 0 });
  });

  it('n’est pas calculable avec moins de 5 nuits mesurées', () => {
    const four = sleepDebt(week(TODAY, [null, null, null, 360, 360, 360, 360]), TODAY, [], NEED);
    expect(four).toMatchObject({ state: 'insufficient', measured: 4 });
    const five = sleepDebt(week(TODAY, [null, null, 360, 360, 360, 360, 360]), TODAY, [], NEED);
    expect(five).toMatchObject({ state: 'ok', minutes: 450, measured: 5 });
  });

  it('compte les nuits sans données pour rien et garde les 7 nuits dans l’ordre', () => {
    const debt = sleepDebt(week(TODAY, [null, 400, 400, 400, 400, 400, 400]), TODAY, [], NEED);
    expect(debt.nights.map((n) => n.date)[0]).toBe('2026-12-14');
    expect(debt.nights[0].deltaMinutes).toBeNull();
    expect(debt.nights[6].deltaMinutes).toBe(50);
  });

  it('compte les nuits des jours étiquetés, en les signalant', () => {
    const periods: Period[] = [{ id: 'p', type: 'sick', start: '2026-12-18', end: null }];
    const debt = sleepDebt(week(TODAY, Array(7).fill(360)), TODAY, periods, NEED);
    expect(debt).toMatchObject({ state: 'ok', minutes: 630 });
    expect(debt.nights.filter((n) => n.tagged).map((n) => n.date)).toEqual(['2026-12-18', '2026-12-19', '2026-12-20']);
  });

  it('suit le sommeil visé choisi', () => {
    const debt = sleepDebt(week(TODAY, Array(7).fill(360)), TODAY, [], 480);
    expect(debt).toMatchObject({ minutes: 840 });
  });
});

describe('types de jour', () => {
  it('lundi au vendredi : jour travaillé ; samedi et dimanche : jour libre', () => {
    expect(dayTypeOf('2026-12-21')).toBe('work'); // lundi
    expect(dayTypeOf('2026-12-25')).toBe('work'); // vendredi
    expect(dayTypeOf('2026-12-26')).toBe('free'); // samedi
    expect(dayTypeOf('2026-12-27')).toBe('free'); // dimanche
  });
});

describe('heure de réveil prévue et coucher habituel', () => {
  // 30 nuits : semaine réveil 7 h 05, week-end réveil 9 h 30.
  const nights: NightValue[] = Array.from({ length: 30 }, (_, i) => {
    const date = addDays(TODAY, i - 29);
    const free = dayTypeOf(date) === 'free';
    return nightAt(date, free ? [9, 30] : [7, 5], 450);
  });

  it('prend la médiane des nuits du même type que demain', () => {
    const t = typicalNights(nights, TODAY, '2026-12-21', []);
    expect(t).toMatchObject({ state: 'ok', dayType: 'work', nights: 14, wakeMinutes: 7 * 60 + 5, bedMinutes: 23 * 60 + 35 });
    const free = typicalNights(nights, TODAY, '2026-12-26', []);
    expect(free).toMatchObject({ state: 'ok', dayType: 'free', wakeMinutes: 9 * 60 + 30, bedMinutes: 2 * 60 });
  });

  it('écarte les jours étiquetés', () => {
    const periods: Period[] = [{ id: 'p', type: 'travel', start: '2026-12-01', end: '2026-12-18' }];
    const t = typicalNights(nights, TODAY, '2026-12-21', periods);
    // Du 1er au 18 décembre, tout est étiqueté : il reste les 6 nuits de semaine du 21 au 30 novembre.
    expect(t).toMatchObject({ state: 'ok', nights: 6 });
    const none = typicalNights(nights.slice(-6), TODAY, '2026-12-21', [{ id: 'q', type: 'sick', start: '2026-12-01', end: null }]);
    expect(none).toEqual({ state: 'insufficient', dayType: 'work', nights: 0 });
  });

  it('demande au moins 5 nuits du même type', () => {
    const few = typicalNights(nights.slice(-5), TODAY, '2026-12-21', []);
    expect(few).toMatchObject({ state: 'insufficient', dayType: 'work' });
  });

  it('ignore les nuits décalées', () => {
    const shifted = nights.map((n) => ({ ...n, late: true }));
    expect(typicalNights(shifted, TODAY, '2026-12-21', []).state).toBe('insufficient');
  });

  it('range les couchers après minuit avec ceux d’avant minuit', () => {
    const mixed = Array.from({ length: 6 }, (_, i) => nightAt(addDays('2026-12-18', -i), [7, 0], i % 2 === 0 ? 420 : 360));
    // Couchers : 0 h 00 (7 h − 7 h) et 1 h 00 (7 h − 6 h) : la médiane reste entre minuit et 1 h.
    const t = typicalNights(mixed, '2026-12-18', '2026-12-21', []);
    expect(t.state).toBe('ok');
    if (t.state === 'ok') expect(t.bedMinutes).toBeGreaterThanOrEqual(0);
    if (t.state === 'ok') expect(t.bedMinutes).toBeLessThanOrEqual(60);
  });
});

describe('heure de coucher conseillée', () => {
  const typical = (bed: number): Typical => ({ state: 'ok', dayType: 'work', nights: 14, wakeMinutes: 7 * 60 + 5, bedMinutes: bed });
  const debt = (minutes: number): SleepDebt => ({ state: 'ok', minutes, measured: 7, nights: [] });

  it('réveil prévu moins besoin, 15 min et rattrapage (au plus 30 min)', () => {
    // Dette de 130 min : un quart = 32,5 → plafonné à 30. 7 h 05 − 7 h 30 − 15 − 30 = 22 h 50.
    const a = bedtimeAdvice(typical(22 * 60 + 50), debt(130), NEED);
    expect(a).toMatchObject({ state: 'ok', bedMinutes: 22 * 60 + 50, catchUpMinutes: 30, limited: false });
  });

  it('prend un quart de la dette quand il est sous 30 min', () => {
    // Dette 60 min → 15 min. 7 h 05 − 7 h 30 − 15 − 15 = 23 h 05.
    const a = bedtimeAdvice(typical(23 * 60 + 30), debt(60), NEED);
    expect(a).toMatchObject({ bedMinutes: 23 * 60 + 5, catchUpMinutes: 15 });
  });

  it('sans dette : réveil moins besoin moins 15 min', () => {
    const a = bedtimeAdvice(typical(23 * 60 + 30), debt(0), NEED);
    expect(a).toMatchObject({ bedMinutes: 23 * 60 + 20, catchUpMinutes: 0, limited: false });
  });

  it('dette non calculable : pas de rattrapage', () => {
    const a = bedtimeAdvice(typical(23 * 60 + 30), { state: 'insufficient', measured: 3, nights: [] }, NEED);
    expect(a).toMatchObject({ bedMinutes: 23 * 60 + 20, catchUpMinutes: 0 });
  });

  it('jamais plus d’une heure avant le coucher habituel', () => {
    // Coucher habituel 0 h 30 : plancher 23 h 30. L'heure voulue (22 h 50) est limitée.
    const a = bedtimeAdvice(typical(30), debt(130), NEED);
    expect(a).toMatchObject({ state: 'ok', bedMinutes: 23 * 60 + 30, limited: true, usualBedMinutes: 30 });
    if (a.state === 'ok') expect(a.catchUpMinutes).toBeLessThan(30);
  });

  it('arrondit à 5 minutes', () => {
    const a = bedtimeAdvice({ state: 'ok', dayType: 'work', nights: 14, wakeMinutes: 7 * 60 + 2, bedMinutes: 23 * 60 + 30 }, debt(0), NEED);
    if (a.state === 'ok') expect(a.bedMinutes % 5).toBe(0);
  });

  it('passe minuit sans se tromper', () => {
    // Réveil 9 h 30, besoin 7 h 30, 15 min : coucher 1 h 45.
    const a = bedtimeAdvice({ state: 'ok', dayType: 'free', nights: 14, wakeMinutes: 9 * 60 + 30, bedMinutes: 2 * 60 }, debt(0), NEED);
    expect(a).toMatchObject({ bedMinutes: 1 * 60 + 45 });
  });

  it('aucune heure sans heure de réveil connue', () => {
    expect(bedtimeAdvice({ state: 'insufficient', dayType: 'work', nights: 3 }, debt(0), NEED)).toEqual({ state: 'none' });
  });
});

describe('rappel du coucher', () => {
  const nights: NightValue[] = Array.from({ length: 30 }, (_, i) => nightAt(addDays(TODAY, i - 29), [7, 0], 450));

  it('part 30 min avant l’heure conseillée de ce soir', () => {
    const prep = buildSleepPrep(nights, TODAY, [], NEED);
    expect(prep.advice.state).toBe('ok');
    const now = new Date(2026, 11, 20, 12, 0).getTime();
    const at = bedtimeReminderAt(prep, now);
    // Réveil 7 h − 7 h 30 − 15 min = 23 h 15 ; rappel à 22 h 45.
    expect(at).toBe(new Date(2026, 11, 20, 22, 45).getTime());
  });

  it('tombe le lendemain quand le coucher conseillé est après minuit', () => {
    const late = Array.from({ length: 30 }, (_, i) => nightAt(addDays(TODAY, i - 29), [9, 0], 450));
    const prep = buildSleepPrep(late, TODAY, [], NEED);
    // Réveil 9 h : coucher 1 h 15 ; rappel à 0 h 45, dans la nuit du 20 au 21.
    expect(bedtimeReminderAt(prep, new Date(2026, 11, 20, 12, 0).getTime())).toBe(new Date(2026, 11, 21, 0, 45).getTime());
  });

  it('pas de rappel déjà passé', () => {
    const prep = buildSleepPrep(nights, TODAY, [], NEED);
    expect(bedtimeReminderAt(prep, new Date(2026, 11, 20, 23, 0).getTime())).toBeNull();
  });

  it('pas de rappel pendant une période', () => {
    const periods: Period[] = [{ id: 'p', type: 'sick', start: '2026-12-20', end: null }];
    const prep = buildSleepPrep(nights, TODAY, periods, NEED);
    expect(prep.period).toBe(true);
    expect(bedtimeReminderAt(prep, new Date(2026, 11, 20, 12, 0).getTime())).toBeNull();
  });

  it('pas de rappel sans heure conseillée', () => {
    const prep = buildSleepPrep(nights.slice(-3), TODAY, [], NEED);
    expect(prep.advice.state).toBe('none');
    expect(bedtimeReminderAt(prep, new Date(2026, 11, 20, 12, 0).getTime())).toBeNull();
  });
});

it('les réglages de départ suivent le cahier des charges', () => {
  const p = SETTINGS.sleepPrep;
  expect([p.needDefaultMinutes, p.needMinMinutes, p.needMaxMinutes]).toEqual([450, 360, 600]);
  expect([p.debtNights, p.debtMinNights, p.typicalNights, p.typicalMinNights]).toEqual([7, 5, 14, 5]);
  expect([p.fallAsleepMinutes, p.catchUpMaxMinutes, p.maxEarlierThanUsualMinutes, p.roundMinutes, p.reminderLeadMinutes]).toEqual([15, 30, 60, 5, 30]);
});
