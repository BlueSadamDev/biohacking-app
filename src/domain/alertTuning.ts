// Ajustement des seuils d'alerte d'après les avis (lot 5c, F9, étape 4). Calcul pur.
// - Seules 5 alertes peuvent être assouplies (settings.alertTuning.steps), d'un cran à la fois, au plus
//   `maxSteps` crans au-dessus du seuil d'origine. « Fatigue ou stress » et les autres ne bougent jamais.
// - Proposition quand les avis donnés depuis la dernière décision atteignent le seuil (alertFeedback.ts),
//   au plus une décision par alerte tous les `cooldownDays` jours. Rien n'est appliqué sans validation.
// - Décisions notées : « adjust » (Ajuster), « keep » (Garder tel quel), « restore » (Rétablir).

import type { AlertFeedback, AlertRule } from './alerts';
import { reachesTuningThreshold } from './alertFeedback';
import { addDays } from './dates';
import { SETTINGS, type Settings } from './settings';

export type TunableRule = keyof Settings['alertTuning']['steps'];
export const TUNABLE_RULES = Object.keys(SETTINGS.alertTuning.steps) as TunableRule[];

export function isTunable(rule: AlertRule): rule is TunableRule {
  return (TUNABLE_RULES as string[]).includes(rule);
}

/** Cran en vigueur par alerte (0 = seuil d'origine). Alerte absente = cran 0. */
export type TuningLevels = Partial<Record<TunableRule, number>>;

/** Seuil de l'alerte au cran `level` : valeur d'origine (settings.alerts) + level × cran. */
export function thresholdAt(rule: TunableRule, level: number, settings: Settings = SETTINGS): number {
  const { setting, step } = settings.alertTuning.steps[rule];
  return settings.alerts[setting] + level * step;
}

export type TuningKind = 'adjust' | 'keep' | 'restore';

/** Décision enregistrée (table alert_tuning). */
export type TuningDecision = {
  rule: TunableRule;
  day: string;
  kind: TuningKind;
  fromLevel: number;
  toLevel: number;
  /** Avis qui ont motivé la proposition. */
  total: number;
  falseAlarm: number;
};

function lastDecision(rule: TunableRule, decisions: readonly TuningDecision[]): TuningDecision | null {
  let last: TuningDecision | null = null;
  for (const d of decisions) if (d.rule === rule && (!last || d.day >= last.day)) last = d;
  return last;
}

/** Cran en vigueur de chaque alerte : celui de la dernière décision (décisions dans l'ordre d'enregistrement). */
export function currentLevels(decisions: readonly TuningDecision[]): TuningLevels {
  const levels: TuningLevels = {};
  for (const rule of TUNABLE_RULES) {
    const last = lastDecision(rule, decisions);
    if (last && last.toLevel > 0) levels[rule] = last.toLevel;
  }
  return levels;
}

/** Premier jour où une nouvelle proposition est possible pour cette alerte (null : possible dès maintenant). */
export function nextTuningDay(rule: TunableRule, decisions: readonly TuningDecision[], settings: Settings = SETTINGS): string | null {
  const last = lastDecision(rule, decisions);
  return last ? addDays(last.day, settings.alertTuning.cooldownDays) : null;
}

export type TuningProposal = {
  rule: TunableRule;
  total: number;
  falseAlarm: number;
  fromLevel: number;
  toLevel: number;
  from: number;
  to: number;
};

type RatedAlert = { rule: AlertRule; date: string; feedback: AlertFeedback | null };

/** Avis d'une alerte sur la fenêtre, donnés sur des alertes postérieures à la dernière décision. */
function countFeedback(rule: TunableRule, alerts: readonly RatedAlert[], decisions: readonly TuningDecision[], today: string, settings: Settings) {
  const last = lastDecision(rule, decisions);
  const since = addDays(today, -(settings.alertTuning.windowDays - 1));
  let total = 0;
  let falseAlarm = 0;
  for (const a of alerts) {
    if (a.rule !== rule || !a.feedback || a.date < since || a.date > today) continue;
    if (last && a.date <= last.day) continue;
    total++;
    if (a.feedback === 'false-alarm') falseAlarm++;
  }
  return { total, falseAlarm };
}

function proposal(rule: TunableRule, level: number, total: number, falseAlarm: number, settings: Settings): TuningProposal {
  return {
    rule,
    total,
    falseAlarm,
    fromLevel: level,
    toLevel: level + 1,
    from: thresholdAt(rule, level, settings),
    to: thresholdAt(rule, level + 1, settings),
  };
}

/**
 * Propositions d'assouplissement du jour : alertes au-dessous du cran maximal, sans décision depuis
 * `cooldownDays` jours, dont les avis récents atteignent le seuil (au moins N avis, assez de « Fausse alerte »).
 */
export function tuningProposals(
  alerts: readonly RatedAlert[],
  decisions: readonly TuningDecision[],
  today: string,
  settings: Settings = SETTINGS,
): TuningProposal[] {
  const levels = currentLevels(decisions);
  const out: TuningProposal[] = [];
  for (const rule of TUNABLE_RULES) {
    const level = levels[rule] ?? 0;
    if (level >= settings.alertTuning.maxSteps) continue;
    const next = nextTuningDay(rule, decisions, settings);
    if (next !== null && today < next) continue;
    const { total, falseAlarm } = countFeedback(rule, alerts, decisions, today, settings);
    if (reachesTuningThreshold(total, falseAlarm, settings)) out.push(proposal(rule, level, total, falseAlarm, settings));
  }
  return out;
}

/**
 * Proposition forcée (bouton de test de l'APK de développement) : ignore le seuil d'avis et le délai,
 * respecte le cran maximal (null s'il est atteint). Les comptages affichés restent les vrais.
 */
export function forcedProposal(
  rule: TunableRule,
  alerts: readonly RatedAlert[],
  decisions: readonly TuningDecision[],
  today: string,
  settings: Settings = SETTINGS,
): TuningProposal | null {
  const level = currentLevels(decisions)[rule] ?? 0;
  if (level >= settings.alertTuning.maxSteps) return null;
  const { total, falseAlarm } = countFeedback(rule, alerts, decisions, today, settings);
  return proposal(rule, level, total, falseAlarm, settings);
}

/** Alerte ajustée (groupe « Alertes ajustées ») : dernier ajustement encore en vigueur. */
export type AdjustedAlert = {
  rule: TunableRule;
  /** Dernier ajustement appliqué. */
  adjustment: TuningDecision;
  /** Seuil avant et après ce dernier ajustement. */
  from: number;
  to: number;
  /** Jour à partir duquel un nouvel ajustement peut être proposé. */
  nextDay: string;
};

/** Alertes dont le seuil est assoupli aujourd'hui, avec le dernier ajustement (pour « Rétablir l'ancien seuil »). */
export function adjustedAlerts(decisions: readonly TuningDecision[], settings: Settings = SETTINGS): AdjustedAlert[] {
  const levels = currentLevels(decisions);
  const out: AdjustedAlert[] = [];
  for (const rule of TUNABLE_RULES) {
    const level = levels[rule] ?? 0;
    if (level === 0) continue;
    // Dernier « adjust » qui a mené au cran en vigueur.
    let adjustment: TuningDecision | null = null;
    for (const d of decisions) if (d.rule === rule && d.kind === 'adjust' && d.toLevel === level && (!adjustment || d.day >= adjustment.day)) adjustment = d;
    if (!adjustment) continue;
    out.push({
      rule,
      adjustment,
      from: thresholdAt(rule, adjustment.fromLevel, settings),
      to: thresholdAt(rule, level, settings),
      nextDay: nextTuningDay(rule, decisions, settings) ?? adjustment.day,
    });
  }
  return out;
}
