// Données d'une expérience (lot 5e, étape 2) : ce qu'il faut pour évaluer ses jours (nuits, périodes, réponses,
// séances intenses) et pour pré-remplir « Consigne d'hier suivie ? » (journal, temps d'écran). Lecture seule.

import { intenseSessionEnds } from '@/domain/analyses';
import { addDays } from '@/domain/dates';
import type { AdherenceInputs, EvaluationInputs, Experiment } from '@/domain/experiments';
import type { BehaviorLog } from '@/domain/journal';
import type { NightValue } from '@/domain/nightly';
import type { Period } from '@/domain/periods';
import { effectiveHrMax } from '@/domain/profile';

import { getUserSettings } from './appSettings';
import { loadBehaviorLog, loadManualBehaviorLog } from './behaviors';
import { loadExperimentDays } from './experiments';
import { loadExerciseHeartRate, loadExercises, loadNights } from './healthData';
import { loadPeriods } from './periods';
import { loadScreenEvenings } from './screenTime';

const DAY_MS = 24 * 60 * 60 * 1000;

const msOf = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
};

/** Fins des activités intenses depuis le jour `since` ; null : FC max inconnue. */
async function loadIntenseEnds(since: string, now: Date): Promise<number[] | null> {
  const from = msOf(since) - DAY_MS;
  const [sessions, samples, user] = await Promise.all([loadExercises(from), loadExerciseHeartRate(from), getUserSettings()]);
  return intenseSessionEnds(sessions, samples, effectiveHrMax(user, now)?.bpm ?? null);
}

export type ExperimentData = EvaluationInputs & { periods: Period[]; nights: NightValue[] };

/** Entrées de l'évaluation des jours d'une expérience (comptages, résultat). */
export async function loadExperimentData(experiment: Experiment, today: string, now: Date = new Date()): Promise<ExperimentData> {
  const [nights, periods, days, intenseEnds] = await Promise.all([
    loadNights(),
    loadPeriods(),
    loadExperimentDays(experiment.id),
    experiment.kind === 'late-session' ? loadIntenseEnds(experiment.start, now) : Promise.resolve(null),
  ]);
  const answers = new Map([...days].map(([day, d]) => [day, { followed: d.followed, source: d.source }]));
  return { nights, periods, answers, intenseEnds, today };
}

export type PrefillData = AdherenceInputs & {
  /** Journal saisi à la main seulement (sans le repas tardif calculé). */
  manualLog: BehaviorLog;
  /** Jours où « Écran après 21 h » a été répondu à la main. */
  manualScreenDays: Set<string>;
};

/** Données de pré-remplissage de « Consigne d'hier suivie ? » pour le jour `day`. */
export async function loadPrefillData(experiment: Experiment, day: string, now: Date = new Date()): Promise<PrefillData> {
  const since = addDays(day, -1);
  const [behaviorLog, manualLog, screens, nights, intenseEnds] = await Promise.all([
    loadBehaviorLog(since),
    loadManualBehaviorLog(since),
    loadScreenEvenings([day]),
    loadNights(),
    experiment.kind === 'late-session' ? loadIntenseEnds(since, now) : Promise.resolve(null),
  ]);
  const screenMinutes = new Map<string, number>();
  const manualScreenDays = new Set<string>();
  for (const [d, s] of screens) {
    const minutes = s.manualMinutes ?? s.measuredMinutes;
    if (minutes !== null) screenMinutes.set(d, minutes);
    if (s.manualMinutes !== null) manualScreenDays.add(d);
  }
  return { behaviorLog, manualLog, screenMinutes, manualScreenDays, intenseEnds, nights };
}
