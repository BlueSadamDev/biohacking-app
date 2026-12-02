// Temps d'écran du soir (lot 5d, étape 3 ; cahier des charges F10, point 1). Calculs purs.
// - Soirée d'un jour J : de `eveningStartHour` h le jour J au début du sommeil principal de la nuit qui
//   suit (nuit datée J + 1, date du réveil). Sans cette nuit, pas de mesure.
// - Minutes d'écran allumé : périodes entre « écran allumé » et « écran éteint » (événements d'Android),
//   coupées aux bornes de la soirée.
// - Journal : quatre pastilles enregistrées en minutes (0, 30, 90, 150). Ce qui est choisi à la main prime
//   toujours sur la mesure.

import { addDays } from './dates';
import { SETTINGS, type Settings } from './settings';

export type ScreenEvent = { time: number; on: boolean };

/** Début de la soirée du jour `day` (« 2026-12-01 » → 1er décembre à 21 h, heure locale). */
export function eveningStart(day: string, settings: Settings = SETTINGS): number {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, settings.evidence.screenTime.eveningStartHour).getTime();
}

/**
 * Soirée du jour `day` : de 21 h au coucher. null si le coucher est absent ou sans rapport (après midi le
 * lendemain). Couché avant 21 h : soirée vide.
 */
export function eveningWindow(day: string, sleepStart: number | null, settings: Settings = SETTINGS): { from: number; to: number } | null {
  if (sleepStart === null) return null;
  const from = eveningStart(day, settings);
  const [y, m, d] = addDays(day, 1).split('-').map(Number);
  if (sleepStart > new Date(y, m - 1, d, 12).getTime()) return null;
  return { from, to: Math.max(from, sleepStart) };
}

/**
 * Minutes d'écran allumé entre `from` et `to`. L'état au début de la soirée vient du dernier événement
 * d'avant ; sans événement d'avant, un premier événement « éteint » dans la soirée veut dire que l'écran
 * était déjà allumé. Un écran encore allumé au coucher compte jusqu'au coucher.
 */
export function screenOnMinutes(events: readonly ScreenEvent[], from: number, to: number): number {
  if (to <= from) return 0;
  const sorted = [...events].sort((a, b) => a.time - b.time);
  const before = sorted.filter((e) => e.time < from);
  const inside = sorted.filter((e) => e.time >= from && e.time < to);
  let on = before.length ? before[before.length - 1].on : inside.length ? !inside[0].on : false;
  let since = from;
  let total = 0;
  for (const e of inside) {
    if (on && !e.on) total += e.time - since;
    if (!on && e.on) since = e.time;
    on = e.on;
  }
  if (on) total += to - since;
  return total / 60_000;
}

/** Pastille du journal (en minutes : 0, 30, 90 ou 150) pour une durée mesurée. */
export function screenChoiceFor(minutes: number, settings: Settings = SETTINGS): number {
  const st = settings.evidence.screenTime;
  if (minutes < st.noneBelowMinutes) return st.choices[0];
  const index = st.upperMinutes.findIndex((upper) => minutes < upper);
  return st.choices[index === -1 ? st.choices.length - 1 : index + 1];
}

/** Réponse retenue pour un soir : la saisie à la main, sinon la pastille de la mesure, sinon rien. */
export function eveningScreenChoice(
  manual: number | null,
  measured: number | null,
  settings: Settings = SETTINGS,
): { minutes: number; measured: boolean } | null {
  if (manual !== null) return { minutes: manual, measured: false };
  if (measured !== null) return { minutes: screenChoiceFor(measured, settings), measured: true };
  return null;
}
