// Données fictives (le 12 mars 2027 est un vendredi).
import { inWindow, isBraceletSilent, missingProtein, remainingSessions } from './reminders';

const at = (day: number, hour: number, minute = 0) => new Date(2027, 2, day, hour, minute);
const HOUR = 60 * 60 * 1000;

describe('inWindow', () => {
  const time = { hour: 12, minute: 30 };
  it('n’envoie ni avant l’heure, ni 3 h après', () => {
    expect(inWindow(at(12, 12, 29), time, 5)).toBe(false);
    expect(inWindow(at(12, 12, 30), time, 5)).toBe(true);
    expect(inWindow(at(12, 15, 30), time, 5)).toBe(true);
    expect(inWindow(at(12, 15, 31), time, 5)).toBe(false);
    expect(inWindow(at(13, 13), time, 5)).toBe(false);
  });
});

describe('isBraceletSilent', () => {
  const now = at(12, 10);
  const t = now.getTime();
  it('demande 24 h sans donnée et une synchro récente', () => {
    expect(isBraceletSilent(t - 25 * HOUR, t - HOUR, now, null)).toBe(true);
    expect(isBraceletSilent(t - 23 * HOUR, t - HOUR, now, null)).toBe(false);
    expect(isBraceletSilent(t - 25 * HOUR, t - 5 * HOUR, now, null)).toBe(false);
    expect(isBraceletSilent(null, t, now, null)).toBe(false);
  });
  it('ne répète qu’après 3 jours', () => {
    expect(isBraceletSilent(t - 80 * HOUR, t, now, '2027-03-10')).toBe(false);
    expect(isBraceletSilent(t - 80 * HOUR, t, now, '2027-03-09')).toBe(true);
  });
});

describe('missingProtein', () => {
  it('arrondit à 5 g et se tait sous 30 g, sans repas ou sans cible', () => {
    expect(missingProtein(98, 2, 140)).toBe(40);
    expect(missingProtein(115, 2, 140)).toBeNull();
    expect(missingProtein(0, 0, 140)).toBeNull();
    expect(missingProtein(50, 1, null)).toBeNull();
  });
});

describe('remainingSessions', () => {
  const s = (kind: string, more = {}) => ({ kind, activity: null, match: null, passed: false, ...more });
  it('ne compte ni les séances faites, ni reportées, ni passées', () => {
    const list = [
      s('long'),
      s('easy', { match: { verdict: 'equivalent' } }),
      s('easy', { movedAway: true }),
      s('easy', { passed: true }),
      s('easy', { match: { verdict: 'other' } }),
    ];
    expect(remainingSessions(list)).toEqual({ count: 2, long: true });
  });
});
