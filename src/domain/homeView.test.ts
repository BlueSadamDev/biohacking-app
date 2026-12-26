// Moment de l'accueil (refonte, étape 2). Données FICTIVES.

import { homeMoment } from './homeView';
import type { SleepPrep } from './sleepPrep';

const prep: SleepPrep = {
  today: '2026-12-20',
  needMinutes: 450,
  period: false,
  debt: { state: 'insufficient', measured: 0, nights: [] },
  typical: { state: 'ok', dayType: 'work', nights: 14, wakeMinutes: 425, bedMinutes: 1390 },
  advice: { state: 'ok', bedMinutes: 1370, wakeMinutes: 425, needMinutes: 450, catchUpMinutes: 0, limited: false, limitedLate: false, chosen: false, usualBedMinutes: 1390 },
};

describe('accueil du jour ou du soir', () => {
  it('bascule à 18 h quand une heure de coucher est conseillée', () => {
    expect(homeMoment(17, prep)).toBe('day');
    expect(homeMoment(18, prep)).toBe('evening');
    expect(homeMoment(23, prep)).toBe('evening');
    expect(homeMoment(1, prep)).toBe('day');
  });

  it('reste celui du jour sans heure conseillée ou pendant une période', () => {
    expect(homeMoment(20, null)).toBe('day');
    expect(homeMoment(20, { ...prep, advice: { state: 'none' } })).toBe('day');
    expect(homeMoment(20, { ...prep, period: true })).toBe('day');
  });
});
