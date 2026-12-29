// Notifications du lot 10 (F17) : quand prévenir. Calculs purs.

import { dayKey, daysBetween } from './dates';
import { SETTINGS, type Settings } from './settings';

const HOUR_MS = 60 * 60 * 1000;

/** `now` est entre l'heure prévue et l'heure prévue + le retard toléré (et le bon jour de la semaine). */
export function inWindow(now: Date, time: { hour: number; minute: number }, weekday: number | null = null, settings: Settings = SETTINGS): boolean {
  if (weekday !== null && now.getDay() !== weekday) return false;
  const late = now.getHours() * 60 + now.getMinutes() - (time.hour * 60 + time.minute);
  return late >= 0 && late <= settings.reminders.maxLateMinutes;
}

/**
 * Bracelet silencieux : des données ont déjà été reçues, plus rien depuis 24 h, et la synchro est récente
 * (une synchro en panne ne dit rien du bracelet).
 */
export function isBraceletSilent(
  latestDataMs: number | null,
  lastSyncMs: number | null,
  now: Date,
  notifiedDay: string | null,
  settings: Settings = SETTINGS,
): boolean {
  const r = settings.reminders;
  if (latestDataMs === null || lastSyncMs === null) return false;
  if (now.getTime() - lastSyncMs > r.syncFreshHours * HOUR_MS) return false;
  if (now.getTime() - latestDataMs < r.silentHours * HOUR_MS) return false;
  return notifiedDay === null || daysBetween(notifiedDay, dayKey(now)) >= r.silentRepeatDays;
}

/** Protéines encore à prendre (arrondies) ; null sous le seuil, sans cible ou sans repas noté aujourd'hui. */
export function missingProtein(eatenG: number | null, meals: number, targetG: number | null, settings: Settings = SETTINGS): number | null {
  const r = settings.reminders;
  if (targetG === null || eatenG === null || meals < 1) return null;
  const missing = targetG - eatenG;
  if (missing < r.proteinMinMissingG) return null;
  return Math.round(missing / r.proteinRoundG) * r.proteinRoundG;
}

/** Séances du programme encore à faire cette semaine : ni servies, ni reportées, ni passées. */
export function remainingSessions<T extends { activity: unknown; match: { verdict: string } | null; passed: boolean; movedAway?: boolean; kind: string }>(
  sessions: readonly T[],
): { count: number; long: boolean } {
  const left = sessions.filter((s) => (!s.match || s.match.verdict === 'other') && !s.movedAway && !s.passed);
  return { count: left.length, long: left.some((s) => s.kind === 'long') };
}
