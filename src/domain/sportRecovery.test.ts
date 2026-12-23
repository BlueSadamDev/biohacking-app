// Récupération par sport (lot 6b) : données fictives dont on connaît la vérité.

import { series } from './__fixtures__/nights';
import { addDays } from './dates';
import { sportRecovery } from './sportRecovery';
import { SPORT_RECOVERY } from './texts/sportRecovery';
import type { ExerciseSession } from './load';

const TODAY = '2026-12-20';

const session = (day: string, exerciseType: number): ExerciseSession => {
  const start = new Date(`${day}T10:00:00`).getTime();
  return { id: `${day}-${exerciseType}`, exerciseType, start, end: start + 45 * 60_000, origin: 'fictif' } as ExerciseSession;
};

/** Une séance tous les `every` jours ; `drop(k)` : baisse de la HRV (ms) la k-ième nuit après. */
function data(days: number[], drop: (offset: number) => number, type = 56) {
  const sessionDays = days.map((ago) => addDays(TODAY, -ago));
  const nights = series(TODAY, 250, (i) => {
    const date = addDays(TODAY, i - 249);
    const offset = [1, 2, 3].find((k) => sessionDays.includes(addDays(date, -k)));
    return { hrvMs: 50 + (i % 2 ? 2 : -2) - (offset ? drop(offset) : 0), restingHr: 55 };
  });
  return { nights, sessions: sessionDays.map((d) => session(d, type)) };
}

const WEEKLY = Array.from({ length: 10 }, (_, i) => 7 * (i + 1));
const run = (d: ReturnType<typeof data>) => sportRecovery(d.nights, d.sessions, [], TODAY);

describe('récupération par sport', () => {
  it('compte les jours pour revenir dans la norme', () => {
    const [result] = run(data(WEEKLY, (k) => (k === 1 ? 10 : 0)));
    expect(result).toMatchObject({ sport: 'run', sessions: 10, status: 'ready', days: 2 });
    if (result.status !== 'ready') return;
    expect(SPORT_RECOVERY.finding([result])).toBe('Après une course, ta HRV revient dans ta norme en *2 jours*.');
    expect(SPORT_RECOVERY.action([result])).toBe('*Laisse au moins 2 jours entre deux courses dures.*');
  });

  it('une nuit, ou plus de 3 jours', () => {
    expect(run(data(WEEKLY, () => 0))[0]).toMatchObject({ status: 'ready', days: 1 });
    expect(run(data(WEEKLY, () => 10))[0]).toMatchObject({ status: 'ready', days: null });
  });

  it('attend 6 séances, puis des nuits sans autre séance', () => {
    expect(run(data(WEEKLY.slice(0, 5), () => 0))[0]).toMatchObject({ status: 'waiting', reason: 'sessions', sessions: 5 });
    const daily = data(Array.from({ length: 20 }, (_, i) => 2 * (i + 1)), () => 0);
    expect(run(daily)[0]).toMatchObject({ status: 'waiting', reason: 'nights' });
    expect(run(daily)[0].nights.map((n) => n.nights > 0)).toEqual([true, true, false]);
  });

  it('écarte les périodes, les vieilles séances et les jours à deux sports', () => {
    const d = data(WEEKLY, () => 0);
    const periods = [{ id: 'p', type: 'sick' as const, label: null, start: addDays(TODAY, -35), end: TODAY }];
    expect(sportRecovery(d.nights, d.sessions, periods, TODAY)[0]).toMatchObject({ sessions: 5 });
    expect(run(data([200, 207], () => 0))).toEqual([]);
    const both = [...d.sessions, ...WEEKLY.map((ago) => session(addDays(TODAY, -ago), 70))];
    expect(sportRecovery(d.nights, both, [], TODAY).map((s) => [s.sport, s.status])).toEqual([
      ['run', 'waiting'],
      ['strength', 'waiting'],
    ]);
  });
});
