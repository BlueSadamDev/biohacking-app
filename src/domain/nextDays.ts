// « Les prochains jours » (lot 11, F18) : où sera la charge selon ce que je fais. Calculs purs.
// C'est un repère de charge : ni la récupération ni la VFC ne sont prévues.

import { addDays, startOfWeek } from './dates';
import {
  buildLoadSummary,
  dailyLoads,
  loadRatio,
  loadStatus,
  sessionLoads,
  type LoadInputs,
  type LoadStatus,
  type SessionLoad,
} from './load';
import type { SessionKind } from './program';
import { SETTINGS, type Settings } from './settings';

export type NextDayChoice = 'rest' | 'easy' | 'usual';

/** Séance du programme pas encore faite. */
export type UpcomingSession = { day: string; kind: SessionKind; minutes: number; intense?: boolean };

export type NextDays =
  | { state: 'paused' }
  | { state: 'no-data' }
  | { state: 'few-sessions'; required: number }
  | { state: 'ok'; rows: { choice: NextDayChoice; status: LoadStatus }[]; program: LoadStatus | null };

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Médiane de la moitié la moins élevée (la valeur du milieu comprise). */
const lowMedian = (values: number[]) => median([...values].sort((a, b) => a - b).slice(0, Math.ceil(values.length / 2)));

export function buildNextDays(
  input: LoadInputs,
  upcoming: readonly UpcomingSession[],
  paused: boolean,
  settings: Settings = SETTINGS,
): NextDays {
  if (paused) return { state: 'paused' };
  // Mêmes conditions que la carte de charge : sans charge fiable, rien n'est estimé.
  if (buildLoadSummary(input, settings).state !== 'ok' || input.hrMax === null || input.coefficient === null) return { state: 'no-data' };
  const { today, historyStart } = input;
  const loads = sessionLoads(input.sessions, input.samples, input.nights, input.hrMax, input.coefficient, settings, input.effort);
  const since = addDays(today, -(settings.load.chronicDays - 1));
  const measured = loads.filter(
    (l): l is SessionLoad & { trimp: number } => l.date >= since && l.date <= today && l.isSession && !l.estimated && l.trimp !== null && l.trimp > 0,
  );
  const required = settings.nextDays.minSessions;
  if (measured.length < required) return { state: 'few-sessions', required };

  const daily = dailyLoads(loads);
  let month = 0;
  for (let i = 0; i < settings.load.chronicDays; i++) month += daily.get(addDays(today, -i)) ?? 0;
  const average = month / settings.load.chronicDays;
  const statusOn = (projected: Map<string, number>, day: string): LoadStatus =>
    loadStatus(loadRatio(projected, day, settings, historyStart).ratio ?? 0, settings);

  const trimps = measured.map((l) => l.trimp);
  const choices: [NextDayChoice, number][] = [
    ['rest', 0],
    ['easy', lowMedian(trimps)],
    ['usual', median(trimps)],
  ];
  const horizon = settings.nextDays.horizonDays;
  const rows = choices.map(([choice, load]) => {
    const projected = new Map(daily);
    projected.set(addDays(today, 1), load);
    for (let i = 2; i <= horizon; i++) projected.set(addDays(today, i), average);
    return { choice, status: statusOn(projected, addDays(today, horizon)) };
  });

  // Programme : la charge dimanche si les séances prévues restantes sont faites.
  const sunday = addDays(startOfWeek(today), 6);
  const left = upcoming.filter((s) => s.day >= today && s.day <= sunday);
  let program: LoadStatus | null = null;
  if (today < sunday && left.length > 0) {
    const perMinute = measured.map((l) => l.trimp / l.durationMinutes);
    const projected = new Map(daily);
    for (const s of left) {
      const easy = s.intense === false || (s.intense === undefined && settings.nextDays.easyKinds.includes(s.kind));
      const load = s.minutes * (easy ? lowMedian(perMinute) : median(perMinute));
      projected.set(s.day, (projected.get(s.day) ?? 0) + load);
    }
    program = statusOn(projected, sunday);
  }
  return { state: 'ok', rows, program };
}
