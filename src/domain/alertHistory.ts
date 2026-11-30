// Alertes récentes et historique (lot 5b, étape 3 ; DESIGN.md, « Écrans du lot 5b »). Calculs purs.
// - Récent : alertes des `alerts.recentDays` derniers jours (aujourd'hui compris), sauf « Fausse alerte ».
// - Historique : plus anciennes, ou marquées « Fausse alerte » ; rien n'est supprimé automatiquement.
// Une alerte qui persiste est réenregistrée par le moteur tant qu'elle est active : elle reste récente.

import type { AlertFeedback } from './alerts';
import { addDays } from './dates';
import { SETTINGS, type Settings } from './settings';

type Dated = { date: string; feedback: AlertFeedback | null };

/** Premier jour de la période « récente » (aujourd'hui compris). */
export function recentSince(today: string, settings: Settings = SETTINGS): string {
  return addDays(today, -(settings.alerts.recentDays - 1));
}

/** L'alerte est-elle récente (sinon : historique) ? */
export function isRecentAlert(alert: Dated, today: string, settings: Settings = SETTINGS): boolean {
  return alert.date >= recentSince(today, settings) && alert.date <= today && alert.feedback !== 'false-alarm';
}

/** Alertes récentes en deux groupes : « Aujourd'hui », puis « Ces 7 derniers jours » (ordre gardé). */
export function groupRecent<T extends Dated>(alerts: readonly T[], today: string, settings: Settings = SETTINGS): { today: T[]; week: T[] } {
  const recent = alerts.filter((a) => isRecentAlert(a, today, settings));
  return { today: recent.filter((a) => a.date === today), week: recent.filter((a) => a.date !== today) };
}

/** Mois d'une date (« 2026-11 »). */
export const monthOf = (date: string) => date.slice(0, 7);

/** Groupes par mois, du plus récent au plus ancien ; dans un mois, ordre d'arrivée gardé. */
export function groupByMonth<T extends { date: string }>(alerts: readonly T[]): { month: string; alerts: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const a of alerts) groups.set(monthOf(a.date), [...(groups.get(monthOf(a.date)) ?? []), a]);
  return [...groups.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([month, list]) => ({ month, alerts: list }));
}
