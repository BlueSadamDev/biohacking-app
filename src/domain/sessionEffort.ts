// Note d'effort de chaque séance (lot 5d, étape 2 ; cahier des charges F10, point 2). Calculs purs.
// - Méthode de Foster : note de 0 à 10 donnée après la séance ; charge perçue = note × durée en minutes.
// - Séances concernées : celles de `isSession` (au moins 45 min, ou musculation).
// - Notification « Note ta séance » : `sessionRpeDelayMin` minutes après la fin, ou à la synchro qui
//   découvre la séance plus tard, jusqu'à `sessionRpeMaxDelayHours` heures après la fin ; jamais pendant
//   les heures de silence (reportée à leur fin). La musculation n'a pas de notification à part : le rappel
//   de saisie des séries (lot 3) ouvre l'écran où l'effort se note aussi (décision du 2 décembre 2026).

import type { TimeOfDay } from './notification';
import { isQuietTime } from './alerts';
import { dayKey } from './dates';
import { isSession, type ExerciseSession } from './load';
import { SETTINGS, type Settings } from './settings';
import { isStrengthSession } from './strength';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** Notes possibles de l'échelle de Foster. */
export const EFFORT_VALUES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

/** Durée de la séance en minutes. */
export function sessionMinutes(session: Pick<ExerciseSession, 'start' | 'end'>): number {
  return Math.max(0, (session.end - session.start) / MINUTE_MS);
}

/** Charge perçue (méthode de Foster) : note × durée en minutes. */
export function perceivedLoad(rpe: number, minutes: number): number {
  return rpe * minutes;
}

/** Une note valide est un entier de 0 à 10. */
export function isValidEffort(rpe: number): boolean {
  return Number.isInteger(rpe) && rpe >= 0 && rpe <= 10;
}

/** Séances des `sessionRpeListDays` derniers jours encore sans note, la plus récente d'abord. */
export function sessionsToRate(
  sessions: readonly ExerciseSession[],
  rated: ReadonlySet<string>,
  now: number,
  settings: Settings = SETTINGS,
): ExerciseSession[] {
  const since = dayKey(now - (settings.evidence.sessionRpeListDays - 1) * DAY_MS);
  return sessions
    .filter((s) => isSession(s, settings) && s.end <= now && dayKey(s.end) >= since && !rated.has(s.id))
    .sort((a, b) => b.start - a.start);
}

/** Prochain instant (à partir de `ms`) qui n'est pas dans les heures de silence. */
export function afterQuietHours(ms: number, quietStart: TimeOfDay, quietEnd: TimeOfDay): number {
  const d = new Date(ms);
  if (!isQuietTime({ hour: d.getHours(), minute: d.getMinutes() }, quietStart, quietEnd)) return ms;
  const end = new Date(ms);
  end.setHours(quietEnd.hour, quietEnd.minute, 0, 0);
  if (end.getTime() <= ms) end.setDate(end.getDate() + 1);
  return end.getTime();
}

/**
 * Heure d'envoi de la notification « Note ta séance », ou null (déjà notifiée ou notée, musculation,
 * pas une séance, pas finie, ou découverte trop tard).
 */
export function effortNotificationTime(
  session: ExerciseSession,
  now: number,
  handled: boolean,
  quiet: { start: TimeOfDay; end: TimeOfDay },
  settings: Settings = SETTINGS,
): number | null {
  if (handled || !isSession(session, settings) || isStrengthSession(session, settings)) return null;
  const ev = settings.evidence;
  if (now < session.end || now > session.end + ev.sessionRpeMaxDelayHours * 60 * MINUTE_MS) return null;
  const due = Math.max(now, session.end + ev.sessionRpeDelayMin * MINUTE_MS);
  return afterQuietHours(due, quiet.start, quiet.end);
}
