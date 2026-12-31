// Données fictives. Semaine du lundi 8 mars 2027.
import type { Plan, SessionKind } from './program';
import { swapOffer, type SwapContext } from './programSwap';
import type { PlannedState, WeekState } from './programWeek';

const plan = { layouts: [{ from: '2027-01-04', weekdays: [1, 3, 4, 6], longDay: 6, weekendEndurance: false }] } as unknown as Plan;
const s = (id: string, kind: SessionKind, day: string, more: object = {}) =>
  ({ id, kind, day, minutes: 45, fixed: null, activity: null, ...more }) as unknown as PlannedState;
const week = (...sessions: PlannedState[]) => ({ week: { monday: '2027-03-08' }, sessions, others: [], extras: [] }) as unknown as WeekState;
const context: SwapContext = { today: '2027-03-10', night: 'low', paused: false, answered: false, strongPain: false };
const legs = s('legs', 'legs', '2027-03-10');
const easy = s('easy', 'endurance', '2027-03-11');
const long = s('long', 'long', '2027-03-13');

describe('séance du jour selon la forme', () => {
  it('propose d’échanger avec la séance douce qui suit', () => {
    expect(swapOffer(plan, week(legs, easy, long), context)?.target).toEqual({ day: '2027-03-11', easy });
  });

  it('ne propose rien sans nuit basse, pendant une période, après ma réponse ou pour une séance douce', () => {
    const state = week(legs, easy, long);
    for (const off of [{ night: 'mid' as const }, { paused: true }, { answered: true }, { strongPain: true }, { today: '2027-03-11' }]) {
      expect(swapOffer(plan, state, { ...context, ...off })).toBeNull();
    }
  });

  it('jamais deux séances exigeantes de suite ni jambes la veille de la sortie longue : conseil seul', () => {
    const hard = s('int', 'intensity', '2027-03-11');
    const late = s('easy', 'endurance', '2027-03-12');
    expect(swapOffer(plan, week(legs, hard, late, long), context)?.target).toBeNull();
  });

  it('une sortie en relief n’est jamais déplacée', () => {
    const relief = s('long', 'long', '2027-03-10', { fixed: 'relief' });
    expect(swapOffer(plan, week(relief, easy), context)).toEqual({ session: relief, target: null });
  });

  it('prend un jour libre parmi les miens', () => {
    expect(swapOffer(plan, week(legs), context)?.target).toEqual({ day: '2027-03-11', easy: null });
  });
});
