// Données nécessaires au calcul de la charge : séances, FC pendant les séances,
// profil cardiaque (Réglages). Partagé par l'accueil et le moteur d'alertes.

import { addDays } from '@/domain/dates';
import { effortCheck, effortCombination, type EffortCheck } from '@/domain/effortLoad';
import { dailyLoads, loadRatio, sessionChecks, sessionLoads, simpleLoadRatio, type LoadInputs, type SessionCheck } from '@/domain/load';
import type { NightValue } from '@/domain/nightly';
import { effectiveHrMax, trimpCoefficient } from '@/domain/profile';
import { SETTINGS } from '@/domain/settings';

import { getUserSettings } from './appSettings';
import { loadExerciseHeartRate, loadExercises } from './healthData';
import { getEffortLoadActiveSince, loadPerceivedLoads, setEffortLoadActiveSince } from './sessionEffort';

/**
 * Contrôle des activités des 28 derniers jours (écran « Contrôle des données ») : toutes les activités,
 * avec ce que le calcul de charge en fait (points mesurés ou estimés). null si le profil est incomplet.
 * Les 28 jours précédents sont lus aussi : ils servent de référence aux charges estimées.
 */
export async function loadSessionChecks(nights: NightValue[], now: Date): Promise<SessionCheck[] | null> {
  const since = now.getTime() - SETTINGS.load.chronicDays * DAY_MS;
  const from = since - SETTINGS.load.estimateWindowDays * DAY_MS;
  const [sessions, samples, user] = await Promise.all([loadExercises(from), loadExerciseHeartRate(from), getUserSettings()]);
  const hrMax = effectiveHrMax(user, now)?.bpm ?? null;
  const k = trimpCoefficient(user.sex);
  if (hrMax === null || k === null) return null;
  return sessionChecks(sessions, samples, nights, hrMax, k).filter((c) => c.start >= since);
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Entrées du calcul de charge : toutes les activités (lot 5b), avec `extraDays` jours en plus des 28 jours
 * et de la mise en route des moyennes exponentielles.
 */
export async function loadLoadInputs(nights: NightValue[], today: string, now: Date, extraDays = 0): Promise<LoadInputs> {
  const since = now.getTime() - (SETTINGS.load.chronicDays + SETTINGS.load.ewmaWarmupDays + extraDays + 1) * DAY_MS;
  const [sessions, samples, user, perceived] = await Promise.all([
    loadExercises(since),
    loadExerciseHeartRate(since),
    getUserSettings(),
    loadPerceivedLoads(since).catch(() => new Map<string, number>()),
  ]);
  const hrMax = effectiveHrMax(user, now)?.bpm ?? null;
  const coefficient = trimpCoefficient(user.sex);
  // Lot 5d : règle charge cardiaque + note d'effort, vérifiée sur les charges cardiaques seules.
  let effort: LoadInputs['effort'] = null;
  if (hrMax !== null && coefficient !== null && perceived.size > 0) {
    effort = effortCombination(effortCheck(sessionLoads(sessions, samples, nights, hrMax, coefficient), perceived), perceived);
    if (effort && !(await getEffortLoadActiveSince().catch(() => null))) await setEffortLoadActiveSince(today).catch(() => undefined);
  }
  return {
    sessions,
    samples,
    nights,
    hrMax,
    coefficient,
    historyStart: nights.length ? nights.reduce((min, n) => (n.date < min ? n.date : min), nights[0].date) : null,
    today,
    effort,
  };
}

export type EffortLoadView = {
  check: EffortCheck;
  /** Charge des 7 derniers jours sans et avec les notes (seulement pendant la comparaison). */
  comparison: { without: number; with: number } | null;
};

/**
 * Carte « Charge cardiaque et charge perçue » de Contrôle des données (lot 5d, étape 4) : vérification,
 * et charge de la semaine avant / après pendant `comparisonDays` jours après l'activation. null si le
 * profil cardiaque est incomplet.
 */
export async function loadEffortLoadView(nights: NightValue[], today: string, now: Date): Promise<EffortLoadView | null> {
  const input = await loadLoadInputs(nights, today, now);
  if (input.hrMax === null || input.coefficient === null) return null;
  const perceived = await loadPerceivedLoads(now.getTime() - (SETTINGS.load.chronicDays + SETTINGS.load.ewmaWarmupDays + 1) * DAY_MS);
  const hrLoads = sessionLoads(input.sessions, input.samples, nights, input.hrMax, input.coefficient);
  const check = effortCheck(hrLoads, perceived);
  const since = await getEffortLoadActiveSince();
  const comparing = !!input.effort && since !== null && today < addDays(since, SETTINGS.evidence.effortLoad.comparisonDays);
  if (!comparing) return { check, comparison: null };
  const weekStart = addDays(today, -(SETTINGS.load.acuteDays - 1));
  const week = (loads: ReturnType<typeof sessionLoads>) =>
    [...dailyLoads(loads)].filter(([d]) => d >= weekStart && d <= today).reduce((sum, [, v]) => sum + v, 0);
  const combined = sessionLoads(input.sessions, input.samples, nights, input.hrMax, input.coefficient, SETTINGS, input.effort);
  return { check, comparison: { without: week(hrLoads), with: week(combined) } };
}

/**
 * Ancien et nouveau ratio de charge du jour (Contrôle des données, lot 5b), pour comparer pendant
 * quelques semaines. null si le profil cardiaque est incomplet.
 */
export async function loadRatioComparison(
  nights: NightValue[],
  today: string,
  now: Date,
): Promise<{ simple: number | null; ewma: number | null } | null> {
  const input = await loadLoadInputs(nights, today, now);
  if (input.hrMax === null || input.coefficient === null) return null;
  const daily = dailyLoads(sessionLoads(input.sessions, input.samples, nights, input.hrMax, input.coefficient, SETTINGS, input.effort));
  return {
    simple: simpleLoadRatio(daily, today).ratio,
    ewma: loadRatio(daily, today, SETTINGS, input.historyStart).ratio,
  };
}
