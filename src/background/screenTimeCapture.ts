// Mesure du temps d'écran du soir (lot 5d, étape 3) : après chaque synchro et à l'ouverture du journal.
// Pour chacun des derniers soirs dont la nuit est arrivée et qui n'a pas encore de mesure : minutes
// d'écran allumé entre 21 h et le coucher, d'après les événements d'Android (gardés quelques jours
// seulement, d'où la mesure enregistrée tout de suite). Sans « Accès aux données d'utilisation » : rien.

import { loadNights } from '@/db/healthData';
import { loadScreenEvenings, saveMeasuredScreen } from '@/db/screenTime';
import { addDays, dayKey } from '@/domain/dates';
import { eveningWindow, screenOnMinutes } from '@/domain/screenTime';
import { SETTINGS } from '@/domain/settings';

import { hasScreenTimeAccess, screenEvents } from '../../modules/screen-time';

const HOUR_MS = 60 * 60 * 1000;
/** Événements lus avant 21 h pour connaître l'état de l'écran au début de la soirée. */
const LOOK_BEFORE_MS = 12 * HOUR_MS;

let running: Promise<void> | null = null;

export function captureEveningScreenTime(now: Date = new Date()): Promise<void> {
  if (!running) running = capture(now).finally(() => (running = null));
  return running;
}

async function capture(now: Date): Promise<void> {
  if (!hasScreenTimeAccess()) return;
  const today = dayKey(now);
  const days = Array.from({ length: SETTINGS.evidence.screenTime.captureDays }, (_, i) => addDays(today, -(i + 1)));
  const [nights, saved] = await Promise.all([loadNights(), loadScreenEvenings(days)]);
  const sleepStart = new Map(nights.map((n) => [n.date, n.sleep.start]));
  for (const day of days) {
    if (saved.get(day)?.measuredMinutes != null) continue;
    const window = eveningWindow(day, sleepStart.get(addDays(day, 1)) ?? null);
    if (!window) continue;
    const events = screenEvents(window.from - LOOK_BEFORE_MS, window.to);
    // Aucun événement en plus de 12 heures : Android ne les a plus (soir trop ancien), pas un écran éteint.
    if (events.length === 0) continue;
    await saveMeasuredScreen(day, screenOnMinutes(events, window.from, window.to), now.getTime());
  }
}
