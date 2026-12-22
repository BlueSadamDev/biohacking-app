// Cible d'effort du jour (lot 5e, F11 point 4 ; fiche L17 : niveau de preuve faible). Calcul pur.
// Un repère de prudence, pas une prescription : il évite surtout les hausses brutales de charge.
// 1. Base : charge chronique par jour d'hier (moyenne exponentielle sur 28 jours, lot 5b ; charge
//    combinée du lot 5d si elle est active), pour que la fourchette ne bouge pas dans la journée.
// 2. Fourchette selon le score de récupération du jour (mêmes seuils que la couleur de l'anneau : 67 et 34).
// 3. Plafond : la charge du jour qui porterait le rapport aigu / chronique à `maxRatio`.
// 4. Déjà fait : charge des activités du jour ; équivalent en minutes d'effort modéré.
// Recalculée à chaque affichage, jamais enregistrée.

import { addDays, daysBetween } from './dates';
import { buildLoadSummary, dailyLoads, loadRatio, sessionLoads, type LoadInputs } from './load';
import type { PeriodType } from './periods';
import type { MorningRecap } from './recap';
import { zoneOf } from './recommendation';
import { SETTINGS, type Settings } from './settings';

export type ScoreBand = 'high' | 'mid' | 'low';

/** Avancement de la journée par rapport à la fourchette (arrondie). */
export type TargetProgress = 'none' | 'below' | 'within' | 'above';

export type EffortTarget =
  | { state: 'period'; type: PeriodType }
  | { state: 'profile-missing'; missing: ('sex' | 'hrMax')[] }
  /** Calibration : n = le moins avancé des deux compteurs (nuits de la norme, jours de charge). */
  | { state: 'calibrating'; days: number; required: number }
  /** Charge non fiable ou pas encore de charge mesurée. */
  | { state: 'not-measured' }
  /** Pas de score de récupération ce matin (nuit pas encore synchronisée ou incomplète). */
  | { state: 'no-score' }
  | {
      state: 'ok';
      /** Fourchette et déjà fait, arrondis (`roundTo`). */
      low: number;
      high: number;
      done: number;
      /** Équivalent en minutes d'effort modéré, arrondi ; null si inconnu. */
      minutesLow: number | null;
      minutesHigh: number | null;
      progress: TargetProgress;
      band: ScoreBand;
      score: number;
      /** Le plafond a coupé la fourchette. */
      capped: boolean;
      /** Haut de l'échelle de la jauge. */
      gaugeMax: number;
      /** Détail du calcul (Contrôle des données), non arrondi. */
      detail: {
        base: number;
        acuteYesterday: number;
        factors: readonly [number, number];
        cap: number;
        rawLow: number;
        rawHigh: number;
        rawDone: number;
        perModerateMinute: number | null;
      };
    };

/** Tranche du score : la même que la couleur de l'anneau, pour ne jamais dire « en forme » et « moyenne » à la fois. */
export function scoreBand(score: number, settings: Settings = SETTINGS): ScoreBand {
  const zone = zoneOf(score, settings);
  return zone === 'good' ? 'high' : zone;
}

export function bandFactors(band: ScoreBand, settings: Settings = SETTINGS): readonly [number, number] {
  const t = settings.effortTarget;
  if (band === 'high') return t.highScoreFactor;
  if (band === 'mid') return t.midScoreFactor;
  return [0, t.lowScoreFactorMax];
}

/**
 * Plafond : charge x du jour telle que aiguë(x) / chronique(x) = maxRatio, à partir des moyennes
 * exponentielles d'hier : aiguë(x) = (1 − la) × A + la × x ; chronique(x) = (1 − lc) × C + lc × x.
 * Jamais négatif ; infini si le rapport ne peut pas atteindre maxRatio (réglages extrêmes).
 */
export function loadCap(acuteYesterday: number, chronicYesterday: number, settings: Settings = SETTINGS): number {
  const la = 2 / (settings.load.acuteDays + 1);
  const lc = 2 / (settings.load.chronicDays + 1);
  const r = settings.effortTarget.maxRatio;
  const denominator = la - r * lc;
  if (denominator <= 0) return Infinity;
  return Math.max(0, (r * (1 - lc) * chronicYesterday - (1 - la) * acuteYesterday) / denominator);
}

/** Charge d'une minute d'effort modéré (même formule que le TRIMP, `moderateHrReserve` de réserve). */
export function moderateLoadPerMinute(k: number, settings: Settings = SETTINGS): number {
  const r = settings.effortTarget.moderateHrReserve;
  return r * settings.load.trimpA * Math.exp(k * r);
}

const roundTo = (value: number, step: number) => Math.round(value / step) * step;

function progressOf(done: number, low: number, high: number): TargetProgress {
  if (done <= 0) return 'none';
  if (done > high) return 'above';
  if (done >= low) return 'within';
  return 'below';
}

/** Cible d'effort du jour `input.today`, ou la raison pour laquelle il n'y en a pas. */
export function buildEffortTarget(
  input: LoadInputs,
  recap: Pick<MorningRecap, 'recovery' | 'calibration' | 'period'>,
  settings: Settings = SETTINGS,
): EffortTarget {
  if (recap.period) return { state: 'period', type: recap.period.type };

  const summary = buildLoadSummary(input, settings);
  if (summary.state === 'profile-missing') return { state: 'profile-missing', missing: summary.missing };

  const loadRequired = settings.load.calibrationDays;
  const loadDays = input.historyStart === null ? 0 : Math.max(0, daysBetween(input.historyStart, input.today) + 1);
  if (!recap.calibration.done || loadDays < loadRequired) {
    const required = Math.max(recap.calibration.required, loadRequired);
    const days = Math.min(recap.calibration.done ? required : recap.calibration.nights, loadDays, required);
    return { state: 'calibrating', days, required };
  }
  if (summary.state !== 'ok') return { state: 'not-measured' };

  const score = recap.recovery.score;
  if (score === null) return { state: 'no-score' };

  // Mêmes charges que la carte Charge (charge combinée du lot 5d comprise si elle est active).
  const k = input.coefficient as number;
  const loads = sessionLoads(input.sessions, input.samples, input.nights, input.hrMax as number, k, settings, input.effort);
  const daily = dailyLoads(loads);
  const yesterday = loadRatio(daily, addDays(input.today, -1), settings, input.historyStart);
  const base = yesterday.chronic;
  if (!(base > 0)) return { state: 'not-measured' };

  const band = scoreBand(score, settings);
  const factors = bandFactors(band, settings);
  const cap = loadCap(yesterday.acute, base, settings);
  const rawHigh = Math.min(base * factors[1], cap);
  const rawLow = Math.min(base * factors[0], rawHigh);
  const rawDone = daily.get(input.today) ?? 0;

  const t = settings.effortTarget;
  const low = roundTo(rawLow, t.roundTo);
  const high = roundTo(rawHigh, t.roundTo);
  const done = roundTo(rawDone, t.roundTo);
  const perMinute = moderateLoadPerMinute(k, settings);
  const minutes = (v: number) => (perMinute > 0 ? roundTo(v / perMinute, t.roundTo) : null);
  const gaugeMax = Math.max(10, Math.ceil(Math.max(high * t.gaugeHeadroom, done) / 10) * 10);

  return {
    state: 'ok',
    low,
    high,
    done,
    minutesLow: minutes(rawLow),
    minutesHigh: minutes(rawHigh),
    progress: progressOf(done, low, high),
    band,
    score,
    capped: cap < base * factors[1],
    gaugeMax,
    detail: {
      base,
      acuteYesterday: yesterday.acute,
      factors,
      cap,
      rawLow,
      rawHigh,
      rawDone,
      perModerateMinute: perMinute > 0 ? perMinute : null,
    },
  };
}
