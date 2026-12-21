// Données de l'onglet Sport : séances et FC de la semaine, cibles et FC max (Réglages),
// composition corporelle (poids, protéines, cible de poids).

import { bodyComposition, type BodyComposition } from '@/domain/bodyComposition';
import { fatTrend, waistTrend, type FatTrend, type WaistTrend } from '@/domain/bodyMeasures';
import { weightByDay, type DailyWeight } from '@/domain/daily';
import { dayKey, daysBetween, startOfWeek } from '@/domain/dates';
import { nutritionByDay } from '@/domain/nutrition';
import type { ExerciseSession } from '@/domain/load';
import type { Sample } from '@/domain/nightly';
import { effectiveHrMax, type UserSettings } from '@/domain/profile';
import { reviewWeighings, summarizeWeighings, type WeighingReview, type WeighingSummary } from '@/domain/weighings';
import { SETTINGS } from '@/domain/settings';
import type { ExerciseProgress } from '@/domain/strength';
import { weeklySuggestions, windowDays, type WeeklySuggestions } from '@/domain/suggestions';
import { weekActivity, type WeekActivity } from '@/domain/zones';

import { getUserSettings } from './appSettings';
import { loadExerciseHeartRate, loadExercises, loadMeals, loadNights, loadWeights } from './healthData';
import { loadBodyMeasures } from './bodyMeasures';
import { loadPeriods } from './periods';

export type SportWeek = WeekActivity & {
  /** Séances visées par semaine (Réglages). */
  sessionsTarget: number;
  /** FC max inconnue : les zones ne sont pas calculables. */
  hrMaxMissing: boolean;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Séances, FC des séances et réglages lus une seule fois pour tout l'onglet Sport (16 décembre 2026) :
 * chaque carte garde ensuite sa propre fenêtre, en mémoire.
 */
export type SportInputs = { sinceMs: number; sessions: ExerciseSession[]; samples: Sample[]; user: UserSettings };

export async function loadSportInputs(sinceMs: number): Promise<SportInputs> {
  const [sessions, samples, user] = await Promise.all([
    loadExercises(sinceMs),
    loadExerciseHeartRate(sinceMs),
    getUserSettings(),
  ]);
  return { sinceMs, sessions, samples, user };
}

/** Mêmes données que des lectures depuis `sinceMs` : séances finies après, FC pendant ces séances. */
export function inputsSince(inputs: SportInputs, sinceMs: number): Omit<SportInputs, 'sinceMs'> {
  const sessions = inputs.sessions.filter((x) => x.end >= sinceMs);
  const samples = inputs.samples.filter((p) => sessions.some((x) => p.time >= x.start && p.time <= x.end));
  return { sessions, samples, user: inputs.user };
}

/** Lecture partagée si elle couvre la fenêtre demandée, sinon lecture propre. */
async function readSince(sinceMs: number, shared?: SportInputs): Promise<Omit<SportInputs, 'sinceMs'>> {
  if (shared && shared.sinceMs <= sinceMs) return inputsSince(shared, sinceMs);
  return loadSportInputs(sinceMs);
}

/** Début de la plus ancienne fenêtre de l'onglet Sport (semaine, suggestions, séances à noter). */
export async function sportInputsSince(now: Date, extraSinceMs: number): Promise<number> {
  const windows = await suggestionWindows(now);
  return Math.min(weekStartMs(now), windows.mobilitySinceMs, windows.zone2SinceMs, extraSinceMs);
}

function weekStartMs(now: Date): number {
  const [y, m, d] = startOfWeek(dayKey(now)).split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}

/** Fenêtres des suggestions : elles sautent les jours étiquetés, on lit depuis le plus ancien jour retenu. */
async function suggestionWindows(now: Date) {
  const s = SETTINGS.suggestions;
  const today = dayKey(now);
  const periods = await loadPeriods();
  const daysBack = (count: number) => {
    const days = [...windowDays(today, count, periods)];
    return days.length ? daysBetween(days[days.length - 1], today) + 1 : count;
  };
  return {
    periods,
    mobilitySinceMs: now.getTime() - (daysBack(s.mobilityWindowDays) + 1) * DAY_MS,
    zone2SinceMs: now.getTime() - (daysBack(s.zone2WindowDays) + 1) * DAY_MS,
  };
}

/**
 * Pesées triées (lot 6, étape 3) : la saisie du journal fait foi, une pesée Zepp n'est gardée que prise
 * peu après le réveil et avant le premier repas. Sert la tendance de poids seulement (carte Composition,
 * détail du poids), jamais la cible de protéines.
 */
export async function loadWeightReview(
  days: number,
  now: Date = new Date(),
): Promise<{ weights: Map<string, DailyWeight>; review: WeighingReview }> {
  const since = now.getTime() - days * DAY_MS;
  const [entries, meals, nights] = await Promise.all([loadWeights(since), loadMeals(since), loadNights()]);
  const review = reviewWeighings(
    entries,
    nights,
    meals.map((m) => m.start),
  );
  return { weights: weightByDay(review.kept), review };
}

/** Composition corporelle du jour (poids, protéines, cible ; la force est passée par l'appelant). */
export async function loadBodyComposition(strength: ExerciseProgress[], now: Date = new Date()): Promise<BodyComposition> {
  const b = SETTINGS.bodyComposition;
  const days = Math.max(b.chartDays, b.trendDays) + SETTINGS.targets.weightAverageDays + 1;
  const [{ weights }, meals, user] = await Promise.all([
    loadWeightReview(days, now),
    loadMeals(now.getTime() - (b.proteinDays + 2) * DAY_MS),
    getUserSettings(),
  ]);
  return bodyComposition({
    weights,
    nutrition: nutritionByDay(meals),
    strength,
    proteinGPerKg: user.proteinGPerKg,
    targetWeightKg: user.targetWeightKg,
    today: dayKey(now),
  });
}

export type BodyExtras = {
  weighings: WeighingSummary;
  fat: FatTrend;
  waist: WaistTrend;
  /** Jours de saisie manuelle du poids et de la masse grasse sur la période (Contrôle des données). */
  manualWeightDays: number;
  fatEntries: number;
};

/** Masse grasse, tour de taille et comptes des pesées (lot 6, étape 3). */
export async function loadBodyExtras(now: Date = new Date()): Promise<BodyExtras> {
  const b = SETTINGS.bodyMeasures;
  const today = dayKey(now);
  const fromMeasures = new Date(now.getTime() - 200 * DAY_MS);
  const [{ review }, measures] = await Promise.all([
    loadWeightReview(b.weighSummaryDays + 2, now),
    loadBodyMeasures(dayKey(fromMeasures)),
  ]);
  const weighings = summarizeWeighings(review, today);
  const from = dayKey(new Date(now.getTime() - (b.weighSummaryDays - 1) * DAY_MS));
  const manualDays = new Set(
    review.kept.filter((e) => e.source === 'manual' && dayKey(e.time) >= from).map((e) => dayKey(e.time)),
  ).size;
  return {
    weighings,
    fat: fatTrend(measures, today),
    waist: waistTrend(measures, today),
    manualWeightDays: manualDays,
    fatEntries: measures.filter((m) => m.kind === 'body_fat' && m.date >= from).length,
  };
}

/** Suggestions d'autres sports de la semaine (manques repérés sur les séances locales). */
export async function loadSuggestions(now: Date = new Date(), shared?: SportInputs): Promise<WeeklySuggestions> {
  const today = dayKey(now);
  const { periods, mobilitySinceMs, zone2SinceMs } = await suggestionWindows(now);
  const from = Math.min(mobilitySinceMs, zone2SinceMs);
  const base = shared && shared.sinceMs <= from ? shared : await loadSportInputs(from);
  const { sessions, user } = inputsSince(base, mobilitySinceMs);
  const { samples } = inputsSince(base, zone2SinceMs);
  return weeklySuggestions({
    sessions,
    samples,
    hrMax: effectiveHrMax(user, now)?.bpm ?? null,
    zone2Target: user.zone2TargetMinutes,
    today,
    periods,
  });
}

/** Activité de la semaine en cours (lundi → dimanche). */
export async function loadSportWeek(now: Date = new Date(), shared?: SportInputs): Promise<SportWeek> {
  const today = dayKey(now);
  const { sessions, samples, user } = await readSince(weekStartMs(now), shared);
  const hrMax = effectiveHrMax(user, now)?.bpm ?? null;
  return {
    ...weekActivity(sessions, samples, hrMax, user.zone2TargetMinutes, today),
    sessionsTarget: user.sessionsPerWeek,
    hrMaxMissing: hrMax === null,
  };
}
