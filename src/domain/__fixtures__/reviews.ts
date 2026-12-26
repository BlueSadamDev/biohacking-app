// Données FICTIVES pour les tests des bilans sportifs. Aucune vraie donnée de santé.

import type { SessionLoad } from '../load';
import type { PlannedFact, ReviewData, ReviewSession } from '../reviewData';
import type { ZoneMinutes } from '../zones';
import { addDays, daysBetween } from '../dates';
import { ORIGIN, series } from './nights';

export type ActivityOptions = { type?: number; bpm?: number | null; zones?: ZoneMinutes | null; km?: number; climbM?: number; packKg?: number; hour?: number };

/** Activité fictive : par défaut, 60 minutes de musculation, toute en zone 1. */
export function activity(date: string, minutes = 60, o: ActivityOptions = {}): ReviewSession {
  const [y, m, d] = date.split('-').map(Number);
  const start = new Date(y, m - 1, d, o.hour ?? 18).getTime();
  const type = o.type ?? 70;
  const watch = o.km !== undefined ? { ids: ['w'], type, distanceM: o.km * 1000, elevationM: o.climbM ?? 0, avgHr: null, packKg: null } : undefined;
  return {
    id: `${date}-${type}-${o.hour ?? 18}`,
    start,
    end: start + minutes * 60_000,
    exerciseType: type,
    origin: ORIGIN,
    date,
    minutes,
    zones: o.zones === undefined ? [minutes, 0, 0, 0, 0] : o.zones,
    avgHr: o.bpm === undefined ? 130 : o.bpm,
    ...(watch && { watch }),
    ...(o.climbM !== undefined && { elevationM: o.climbM }),
    ...(o.packKg !== undefined && { packKg: o.packKg }),
  };
}

/** Une activité par semaine, `offsets` jours après chaque lundi, pendant `weeks` semaines. */
export function weekly(monday: string, weeks: number, offsets: number[], make: (date: string, week: number) => ReviewSession): ReviewSession[] {
  return Array.from({ length: weeks }, (_, w) => offsets.map((o) => make(addDays(monday, 7 * w + o), w))).flat();
}

/** Charge constante chaque jour de `from` à `to`, sauf `last` pendant les 7 derniers jours. */
export function dailyLoad(from: string, to: string, usual: number, last = usual): SessionLoad[] {
  return Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => {
    const date = addDays(from, i);
    return { id: date, date, durationMinutes: 60, exerciseType: 70, isSession: true, trimp: daysBetween(date, to) < 7 ? last : usual };
  });
}

export const plan = (date: string, done: boolean, o: Partial<PlannedFact> = {}): PlannedFact => ({ date, long: false, minutes: 60, done, doneMinutes: done ? 60 : null, ...o });

/** Bilan fictif : nuits de 8 h du 1er janvier 2027 au 30 juin 2027, sans séance. */
export function reviewData(o: Partial<ReviewData> = {}): ReviewData {
  const sessions = [...(o.sessions ?? [])].sort((a, b) => a.start - b.start);
  return {
    nights: series('2027-06-30', 181, () => ({ asleepMinutes: 480 })),
    loads: null,
    nutrition: new Map(),
    meals: new Map(),
    proteinTarget: () => 120,
    strength: [],
    recovery: [],
    periods: [],
    hrMax: 190,
    user: { sessionsPerWeek: 3, zone2TargetMinutes: 0, sleepNeedMinutes: 480 },
    historyStart: '2027-01-01',
    planned: null,
    experiment: null,
    ...o,
    sessions,
  };
}
