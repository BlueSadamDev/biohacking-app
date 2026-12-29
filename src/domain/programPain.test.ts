// Données fictives.
import { withDayAdvice } from './dayAdvice';
import type { ActivePain } from './pain';
import type { MorningRecap } from './recap';
import { SETTINGS } from './settings';
import { DAY_ADVICE } from './texts/today';
import { programPain } from './programPain';
import type { SessionKind } from './program';

const pain = (zone: ActivePain['zone'], days = 1, level: ActivePain['level'] = 'light'): ActivePain => ({ zone, level, days, since: '2027-03-01' });
const session = (id: string, kind: SessionKind, day = '2027-03-10', more: object = {}) => ({ id, kind, day, fixed: null, activity: null, ...more });
const week = [
  session('endurance', 'endurance'),
  session('climb', 'climb', '2027-03-11'),
  session('long', 'long', '2027-03-13', { fixed: 'relief' }),
  session('bench', 'strength', '2027-03-12', { exercise: 'bench' }),
];
const run = (pains: ActivePain[]) => programPain(week, pains, '2027-03-10');

describe('programPain', () => {
  it('gêne légère et récente : signale sans proposer', () => {
    const r = run([pain('knee')]);
    expect([...r.flagged.keys()]).toEqual(['climb', 'long']);
    expect(r.replaceId).toBeNull();
    expect(r.skip).toBe(false);
  });
  it('forte ou depuis 3 jours : propose la première séance remplaçable, le reste est à laisser passer', () => {
    for (const p of [pain('knee', 1, 'strong'), pain('knee', 3)]) {
      expect(run([p]).replaceId).toBe('climb');
      expect(run([p]).skip).toBe(true);
    }
  });
  it('depuis 14 jours : en parler à un professionnel', () => {
    expect(run([pain('knee', 14)]).pains[0].stage).toBe('professional');
  });
  it('épaule : seulement la force concernée ; autre : aucune séance', () => {
    expect([...run([pain('shoulder')]).flagged.keys()]).toEqual(['bench']);
    expect(run([pain('other', 5)]).flagged.size).toBe(0);
  });
  it('ignore les séances faites, passées, ou remplacées sans impact', () => {
    const r = programPain(
      [
        session('done', 'climb', '2027-03-11', { activity: {} }),
        session('past', 'climb', '2027-03-09'),
        session('bike', 'climb', '2027-03-11', { replacement: { type: 8, intense: false } }),
      ],
      [pain('knee', 5)],
      '2027-03-10',
    );
    expect(r.flagged.size).toBe(0);
  });
});

describe('conseil du jour avec une gêne forte', () => {
  const recap = { recommendation: { zone: 'good', action: 'Vas-y', reason: 'Nuit solide.' } } as unknown as MorningRecap;
  it('devient prudent, seulement avec une gêne forte', () => {
    expect(withDayAdvice(recap, null).recommendation.action).toBe('Vas-y');
    expect(withDayAdvice(recap, null, SETTINGS, true).recommendation.action).toBe(DAY_ADVICE.actions.pain);
  });
});
