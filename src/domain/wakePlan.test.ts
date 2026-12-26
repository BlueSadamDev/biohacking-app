// Heures de lever choisies : priorité, réglage par pas et effet sur l'heure de coucher. Données fictives.

import { bedtimeAdvice, type SleepDebt, type Typical } from './sleepPrep';
import { SETTINGS } from './settings';
import { bedtimeNotificationBody, nightDetail } from './texts/sleepPrep';
import { chosenWake, shiftWake, type WakePlan } from './wakePlan';

// 2026-12-25 est un vendredi.
const plan: WakePlan = { week: { 5: 7 * 60 }, dates: { '2026-12-25': 9 * 60 } };

const typical: Typical = { state: 'ok', dayType: 'work', nights: 14, wakeMinutes: 7 * 60, bedMinutes: 23 * 60 };
const unknown: Typical = { state: 'insufficient', dayType: 'work', nights: 2 };
const noDebt: SleepDebt = { state: 'ok', minutes: 0, measured: 7, nights: [] };
const advise = (chosen: number | null, t: Typical = typical) => bedtimeAdvice(t, noDebt, 7.5 * 60, SETTINGS, chosen);

describe('lever choisi', () => {
  it('l’exception passe avant le semainier, qui passe avant les habitudes', () => {
    expect(chosenWake(plan, '2026-12-25')).toBe(540);
    expect(chosenWake(plan, '2027-01-01')).toBe(420);
    expect(chosenWake(plan, '2026-12-26')).toBeNull();
  });

  it('se règle par quarts d’heure, dans les bornes, depuis l’habitude ou 7 h', () => {
    expect(shiftWake(null, 1, null)).toBe(420);
    expect(shiftWake(null, -1, 6 * 60 + 52)).toBe(6 * 60 + 45);
    expect(shiftWake(420, 1, null)).toBe(435);
    expect(shiftWake(3 * 60, -1, null)).toBe(3 * 60);
    expect(shiftWake(14 * 60, 1, null)).toBe(14 * 60);
  });

  it('déplace l’heure de coucher, d’une heure au plus de l’habitude dans les deux sens', () => {
    expect(advise(null)).toMatchObject({ bedMinutes: 23 * 60 + 15, chosen: false });
    expect(advise(6 * 60 + 30)).toMatchObject({ bedMinutes: 22 * 60 + 45, chosen: true, limited: false });
    expect(advise(5 * 60)).toMatchObject({ bedMinutes: 22 * 60, limited: true });
    expect(advise(11 * 60)).toMatchObject({ bedMinutes: 0, limitedLate: true });
  });

  it('donne une heure même sans habitude connue', () => {
    expect(advise(null, unknown).state).toBe('none');
    expect(advise(7 * 60, unknown)).toMatchObject({ state: 'ok', bedMinutes: 23 * 60 + 15, usualBedMinutes: null });
  });

  it('le dit à l’écran et dans le rappel', () => {
    const advice = advise(6 * 60 + 30);
    if (advice.state !== 'ok') throw new Error('heure attendue');
    expect(bedtimeNotificationBody(advice)).toBe('Couche-toi vers 22 h 45 pour un lever à 6 h 30.');
    const detail = nightDetail({ today: '2026-12-24', needMinutes: 450, period: false, debt: noDebt, typical, advice });
    expect(detail.rows[0]).toEqual({ label: 'Lever choisi demain', value: '6 h 30' });
  });
});
