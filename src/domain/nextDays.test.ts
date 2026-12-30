// Données fictives. Les charges viennent du calcul habituel (FC des séances).
import { addDays } from './dates';
import type { LoadInputs } from './load';
import type { NightValue } from './nightly';
import { buildNextDays } from './nextDays';

const TODAY = '2027-03-10';
const at = (day: string, hour: number) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00`).getTime();

/** Une séance d'une heure tous les `every` jours sur `days` jours. */
function input(every: number, days = 56): LoadInputs {
  const sessions: LoadInputs['sessions'] = [];
  const samples: LoadInputs['samples'] = [];
  const nights: NightValue[] = [];
  for (let i = days; i >= 1; i--) {
    const day = addDays(TODAY, -i);
    nights.push({ date: day, restingHr: 50 } as NightValue);
    if (i % every) continue;
    const start = at(day, 18);
    sessions.push({ id: day, start, end: start + 3_600_000, exerciseType: 56, origin: 'test' });
    for (let m = 0; m <= 60; m++) samples.push({ time: start + m * 60_000, value: 140, origin: 'test' });
  }
  return { sessions, samples, nights, hrMax: 190, coefficient: 1.92, historyStart: addDays(TODAY, -days), today: TODAY };
}

const level = ['under', 'balanced', 'rising', 'high'];

describe('buildNextDays', () => {
  it('compare repos, séance douce et habituelle : plus j’en fais, plus la charge monte', () => {
    const r = buildNextDays(input(3), [], false);
    if (r.state !== 'ok') throw new Error(r.state);
    expect(r.rows.map((x) => x.choice)).toEqual(['rest', 'easy', 'usual']);
    const ranks = r.rows.map((x) => level.indexOf(x.status));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(r.program).toBeNull();
  });

  it('avec un programme chargé, dit où sera la charge dimanche', () => {
    const upcoming = [1, 2, 3, 4].map((i) => ({ day: addDays(TODAY, i), kind: 'intensity' as const, minutes: 120 }));
    const r = buildNextDays(input(3), upcoming, false);
    expect(r.state === 'ok' && r.program).toBe('high');
  });

  it('n’estime rien avec trop peu de séances, sans charge fiable ou pendant une période', () => {
    expect(buildNextDays(input(14), [], false).state).toBe('few-sessions');
    expect(buildNextDays({ ...input(3), coefficient: null }, [], false).state).toBe('no-data');
    expect(buildNextDays(input(3), [], true).state).toBe('paused');
  });
});
