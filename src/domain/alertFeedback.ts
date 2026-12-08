// Avis sur les alertes, par type (lot 5c, F9). Calcul pur. Sert la carte « Avis sur les alertes » de
// Contrôle des données (étape 1) et, plus tard, la proposition d'ajustement des seuils (étape 4).
// Règle (settings.alertTuning, valeurs confirmées le 8 décembre 2026) : au moins N avis sur les 60 derniers jours, dont au
// moins 40 % et au moins 3 « Fausse alerte » → le type atteint le seuil de proposition.

import type { AlertFeedback, AlertRule } from './alerts';
import { addDays } from './dates';
import { SETTINGS, type Settings } from './settings';

export type FeedbackCount = {
  rule: AlertRule;
  /** Avis donnés (alertes sans avis non comptées). */
  total: number;
  useful: number;
  notUseful: number;
  falseAlarm: number;
  /** Le type atteint le seuil de proposition d'assouplissement. */
  reachesThreshold: boolean;
};

type RatedAlert = { rule: AlertRule; date: string; feedback: AlertFeedback | null };

/** Le seuil de proposition est-il atteint pour ces comptages ? */
export function reachesTuningThreshold(total: number, falseAlarm: number, settings: Settings = SETTINGS): boolean {
  const t = settings.alertTuning;
  return total >= t.minFeedback && falseAlarm >= t.minFalse && falseAlarm >= t.falseShare * total;
}

/**
 * Comptage des avis par type d'alerte, sur les alertes des `windowDays` derniers jours (aujourd'hui compris).
 * Types sans aucun avis absents ; tri du plus grand nombre d'avis au plus petit.
 */
export function feedbackByRule(alerts: readonly RatedAlert[], today: string, settings: Settings = SETTINGS): FeedbackCount[] {
  const since = addDays(today, -(settings.alertTuning.windowDays - 1));
  const counts = new Map<AlertRule, FeedbackCount>();
  for (const a of alerts) {
    if (!a.feedback || a.date < since || a.date > today) continue;
    const c = counts.get(a.rule) ?? { rule: a.rule, total: 0, useful: 0, notUseful: 0, falseAlarm: 0, reachesThreshold: false };
    c.total++;
    if (a.feedback === 'useful') c.useful++;
    else if (a.feedback === 'not-useful') c.notUseful++;
    else c.falseAlarm++;
    counts.set(a.rule, c);
  }
  return [...counts.values()]
    .map((c) => ({ ...c, reachesThreshold: reachesTuningThreshold(c.total, c.falseAlarm, settings) }))
    .sort((x, y) => y.total - x.total || x.rule.localeCompare(y.rule));
}
