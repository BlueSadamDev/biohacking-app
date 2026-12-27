// Récupération par sport (lot 6b, étape 4 ; F13 du cahier des charges) : après chaque séance, l'écart de la
// HRV à sa norme les nuits suivantes, moyenné par sport. Calcul pur.

import type { Certainty } from './analyses';
import { addDays, dayKey } from './dates';
import type { NightValue } from './nightly';
import { hrvBaseline, mean, standardDeviation } from './norms';
import { isTaggedDay, type Period } from './periods';
import { SETTINGS, type Settings } from './settings';
import { isSession, type ExerciseSession } from './load';
import type { WorkZone } from './workZone';

export type SportGroup = 'run' | 'ride' | 'strength' | `strength-${WorkZone}` | 'swim' | 'hike' | 'walk' | `type-${number}`;

const GROUPS: Record<number, SportGroup> = {
  56: 'run',
  57: 'run',
  8: 'ride',
  9: 'ride',
  13: 'strength',
  70: 'strength',
  81: 'strength',
  73: 'swim',
  74: 'swim',
  37: 'hike',
  79: 'walk',
};

export const sportGroup = (exerciseType: number): SportGroup => GROUPS[exerciseType] ?? `type-${exerciseType}`;

/**
 * Musculation séparée en haut, bas et complet (lot 9) : seulement quand au moins deux zones sont notées et que
 * chacune a assez de jours ; sinon une seule ligne. Une séance sans réponse reste « Musculation ».
 */
function groupOf(
  activities: readonly ExerciseSession[],
  zones: ReadonlyMap<string, WorkZone>,
  counted: (day: string) => boolean,
  minSessions: number,
): (a: ExerciseSession) => SportGroup {
  const days = new Map<WorkZone, Set<string>>();
  for (const a of activities) {
    const zone = zones.get(a.id);
    const day = dayKey(a.start);
    if (zone && sportGroup(a.exerciseType) === 'strength' && counted(day)) days.set(zone, (days.get(zone) ?? new Set()).add(day));
  }
  const split = days.size >= 2 && [...days.values()].every((d) => d.size >= minSessions);
  return (a) => {
    const group = sportGroup(a.exerciseType);
    const zone = zones.get(a.id);
    return split && group === 'strength' && zone ? `strength-${zone}` : group;
  };
}

/** Une des nuits après la séance (J+1 : `offset` 1). `gap` : écart moyen à la norme, en écarts-types. */
export type RecoveryNight = { offset: number; nights: number; gap: number | null };

export type SportRecovery = {
  sport: SportGroup;
  /** Jours avec une séance de ce sport (deux séances le même jour comptent pour une). */
  sessions: number;
  nights: RecoveryNight[];
} & (
  | { status: 'waiting'; reason: 'sessions' | 'nights' }
  /** `days` : nombre de jours pour revenir dans la norme ; null : plus de `maxDays`. */
  | { status: 'ready'; days: number | null; certainty: Certainty }
);

const RANK: Record<Certainty, number> = { faible: 0, moyenne: 1, forte: 2 };
export const weakest = (list: readonly Certainty[]): Certainty => [...list].sort((a, b) => RANK[a] - RANK[b])[0] ?? 'faible';

/** Sûreté d'un « dans la norme » ou « sous la norme » : distance au seuil, comptée en erreurs types. */
function certaintyOf(gaps: readonly number[], threshold: number, settings: Settings): Certainty {
  const se = (standardDeviation([...gaps]) ?? 0) / Math.sqrt(gaps.length);
  const z = se > 0 ? Math.abs(mean([...gaps])! - threshold) / se : settings.analyses.strongZ;
  return z >= settings.analyses.strongZ ? 'forte' : z >= settings.analyses.moderateZ ? 'moyenne' : 'faible';
}

export function sportRecovery(
  nights: NightValue[],
  activities: readonly ExerciseSession[],
  periods: readonly Period[],
  today: string,
  settings: Settings = SETTINGS,
  zones: ReadonlyMap<string, WorkZone> = new Map(),
): SportRecovery[] {
  const r = settings.analyses.sportRecovery;
  const since = addDays(today, -r.windowDays);
  const sessions = activities.filter((a) => isSession(a, settings));
  const group = groupOf(sessions, zones, (day) => day >= since && day < today && !isTaggedDay(day, periods), r.minSessions);
  // Sports de chaque jour, toutes dates : une séance ancienne ou récente peut toujours s'intercaler.
  const byDay = new Map<string, Set<SportGroup>>();
  for (const a of sessions) {
    const day = dayKey(a.start);
    byDay.set(day, (byDay.get(day) ?? new Set()).add(group(a)));
  }
  const nightByDate = new Map(nights.map((n) => [n.date, n]));
  const found = new Map<SportGroup, { sessions: number; gaps: number[][] }>();
  for (const [day, sports] of byDay) {
    if (day < since || day >= today || isTaggedDay(day, periods)) continue;
    for (const sport of sports) {
      const entry = found.get(sport) ?? { sessions: 0, gaps: Array.from({ length: r.maxDays }, () => []) };
      found.set(sport, entry);
      entry.sessions += 1;
    }
    // Deux sports le même jour : on ne sait pas lequel fatigue.
    if (sports.size > 1) continue;
    const baseline = hrvBaseline(nights, day, settings);
    if (!baseline || baseline.sd <= 0) continue;
    const gaps = found.get([...sports][0])!.gaps;
    for (let offset = 1; offset <= r.maxDays; offset++) {
      const date = addDays(day, offset);
      // Une autre séance avant cette nuit : elle et les suivantes sont laissées de côté.
      if (offset > 1 && byDay.has(addDays(day, offset - 1))) break;
      const value = nightByDate.get(date)?.lnRmssd ?? null;
      if (value !== null && !isTaggedDay(date, periods)) gaps[offset - 1].push((value - baseline.mean) / baseline.sd);
    }
  }
  const threshold = -r.backWithinSd;
  return [...found]
    .map(([sport, { sessions, gaps }]): SportRecovery => {
      const list = gaps.map((g, i) => ({ offset: i + 1, nights: g.length, gap: mean(g) }));
      const base = { sport, sessions, nights: list };
      if (sessions < r.minSessions) return { ...base, status: 'waiting', reason: 'sessions' };
      if (gaps.some((g) => g.length < r.minNights)) return { ...base, status: 'waiting', reason: 'nights' };
      const back = list.findIndex((n) => n.gap! >= threshold);
      // La conclusion tient à la première nuit dans la norme et à la dernière avant elle.
      const decisive = back === -1 ? [gaps[r.maxDays - 1]] : gaps.slice(Math.max(back - 1, 0), back + 1);
      const certainty = weakest(decisive.map((g) => certaintyOf(g, threshold, settings)));
      return { ...base, status: 'ready', days: back === -1 ? null : back + 1, certainty };
    })
    .sort((a, b) => b.sessions - a.sessions || a.sport.localeCompare(b.sport));
}
