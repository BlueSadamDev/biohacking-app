// Suivi d'une gêne (lot 11, F18) : quelles gênes sont en cours, depuis quand. Calculs purs.
// L'app note ce qui est ressenti : ni cause, ni blessure nommée.

import { daysBetween } from './dates';
import { SETTINGS, type Settings } from './settings';

export const PAIN_ZONES = ['knee', 'foot', 'hip', 'back', 'shoulder', 'other'] as const;
export type PainZone = (typeof PAIN_ZONES)[number];
export type PainLevel = 'light' | 'strong';
/** Réponse d'un jour pour une zone ; `gone` : « Partie ». */
export type PainAnswer = PainLevel | 'gone';
export type PainEntry = { day: string; zone: PainZone; level: PainAnswer };

export type ActivePain = {
  zone: PainZone;
  level: PainLevel;
  /** Premier jour de la gêne en cours, et nombre de jours jusqu'à `day` (compris). */
  since: string;
  days: number;
};

/**
 * Gênes en cours le jour `day`. La dernière réponse de la zone compte ; « Partie » la termine, et aussi
 * `lapseDays` jours sans confirmation.
 */
export function activePains(entries: readonly PainEntry[], day: string, settings: Settings = SETTINGS): ActivePain[] {
  const { lapseDays } = settings.pain;
  const result: ActivePain[] = [];
  for (const zone of PAIN_ZONES) {
    const past = entries.filter((e) => e.zone === zone && e.day <= day).sort((a, b) => b.day.localeCompare(a.day));
    const last = past[0];
    if (!last || last.level === 'gone' || daysBetween(last.day, day) >= lapseDays) continue;
    let since = last.day;
    for (const e of past.slice(1)) {
      if (e.level === 'gone' || daysBetween(e.day, since) >= lapseDays) break;
      since = e.day;
    }
    result.push({ zone, level: last.level, since, days: daysBetween(since, day) + 1 });
  }
  return result;
}
