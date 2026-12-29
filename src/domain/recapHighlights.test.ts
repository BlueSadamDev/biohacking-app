// Données fictives.
import { addDays } from './dates';
import type { NightValue } from './nightly';
import { lightFatigue, strengthRecord, weekSucceeded } from './recapHighlights';
import type { StrengthEntry } from './strength';

const DATE = '2027-03-15';
const night = (date: string, lnRmssd: number, restingHr: number) => ({ date, lnRmssd, restingHr }) as NightValue;
const usual = Array.from({ length: 40 }, (_, i) => night(addDays(DATE, -(i + 1)), 4 + (i % 2) * 0.1, 50));

describe('lightFatigue', () => {
  it('demande les deux signaux la même nuit', () => {
    expect(lightFatigue([...usual, night(DATE, 3.8, 54)], DATE, [])).toBe(true);
    expect(lightFatigue([...usual, night(DATE, 4.05, 54)], DATE, [])).toBe(false);
    expect(lightFatigue([...usual, night(DATE, 3.8, 51)], DATE, [])).toBe(false);
  });
  it('se tait quand une alerte le dit déjà', () => {
    expect(lightFatigue([...usual, night(DATE, 3.8, 54)], DATE, ['hrv-low'])).toBe(false);
    expect(lightFatigue([...usual, night(DATE, 3.8, 54)], DATE, ['protein-low'])).toBe(true);
  });
});

const set = (date: string, loadKg: number): StrengthEntry => ({
  id: date + loadKg,
  sessionId: null,
  date,
  exercise: 'squat',
  loadKg,
  reps: 5,
  skipped: false,
  createdMs: 0,
});

describe('strengthRecord', () => {
  it('compare la saisie d’hier aux précédentes (au moins deux)', () => {
    const before = [set('2027-03-01', 80), set('2027-03-08', 82)];
    expect(strengthRecord([...before, set('2027-03-14', 85)], DATE)).toBe('squat');
    expect(strengthRecord([...before, set('2027-03-14', 82)], DATE)).toBeNull();
    expect(strengthRecord([before[0], set('2027-03-14', 85)], DATE)).toBeNull();
    expect(strengthRecord([...before, set('2027-03-13', 85)], DATE)).toBeNull();
  });
});

describe('weekSucceeded', () => {
  it('demande que chaque séance prévue ait servi', () => {
    const ok = { match: { verdict: 'equivalent' } };
    expect(weekSucceeded([ok, { match: null, movedAway: true }])).toBe(true);
    expect(weekSucceeded([ok, { match: null }])).toBe(false);
    expect(weekSucceeded([ok, { match: { verdict: 'other' } }])).toBe(false);
    expect(weekSucceeded([])).toBe(false);
  });
});
