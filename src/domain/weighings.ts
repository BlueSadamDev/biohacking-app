// Tri des pesées (lot 6, étape 3 ; fiche M3). Calculs purs.
// Le poids varie d'un jour à l'autre (eau, sel, repas) : seules des pesées prises dans les mêmes conditions
// forment une tendance lisible. Règle d'Aube : la saisie du journal fait foi ; une pesée Zepp (secours)
// n'entre dans la tendance que si elle est prise dans les 2 heures qui suivent le réveil et avant le premier
// repas Suivi macro. Les autres restent en base, écartées de la tendance, avec leur motif.
// Sans heure de réveil connue (nuit du jour absente), la pesée est gardée et signalée « non vérifiée » ;
// seul un repas déjà pris avant la pesée l'écarte.
// Ce tri ne s'applique qu'à la tendance de poids (carte Composition, détail du poids), pas à la cible de
// protéines ni aux repas protéinés.

import { addDays, dayKey } from './dates';
import type { WeightEntry } from './daily';
import type { NightValue } from './nightly';
import { SETTINGS, type Settings } from './settings';

export type DiscardReason = 'late' | 'after-meal';

export type WeighingReview = {
  kept: WeightEntry[];
  discarded: { entry: WeightEntry; reason: DiscardReason }[];
  /** Pesées Zepp gardées sans pouvoir vérifier l'heure du réveil. */
  unverified: number;
};

/** Trie les pesées : `mealStarts` = heures de début des repas Suivi macro ; `nights` = nuits calculées. */
export function reviewWeighings(
  entries: readonly WeightEntry[],
  nights: readonly NightValue[],
  mealStarts: readonly number[],
  settings: Settings = SETTINGS,
): WeighingReview {
  const wakeByDay = new Map<string, number>();
  for (const n of nights) if (!wakeByDay.has(n.date)) wakeByDay.set(n.date, n.sleep.end);
  const firstMeal = new Map<string, number>();
  for (const t of mealStarts) {
    const day = dayKey(t);
    const current = firstMeal.get(day);
    if (current === undefined || t < current) firstMeal.set(day, t);
  }
  const windowMs = settings.bodyMeasures.weighWakeWindowMinutes * 60_000;
  const review: WeighingReview = { kept: [], discarded: [], unverified: 0 };
  for (const entry of entries) {
    if (entry.source === 'manual') {
      review.kept.push(entry);
      continue;
    }
    const day = dayKey(entry.time);
    const meal = firstMeal.get(day);
    const wake = wakeByDay.get(day);
    if (meal !== undefined && entry.time > meal) review.discarded.push({ entry, reason: 'after-meal' });
    else if (wake !== undefined && entry.time > wake + windowMs) review.discarded.push({ entry, reason: 'late' });
    else {
      if (wake === undefined) review.unverified += 1;
      review.kept.push(entry);
    }
  }
  return review;
}

export type WeighingSummary = {
  /** Jours avec une pesée retenue sur la période. */
  days: number;
  /** Pesées écartées sur la période, par motif. */
  discarded: Record<DiscardReason, number>;
  unverified: number;
  /** Jours de la période (pour « n sur 14 jours »). */
  periodDays: number;
};

/** Comptes pour la légende « 9 pesées sur 14 jours, 2 écartées » et Contrôle des données. */
export function summarizeWeighings(review: WeighingReview, today: string, settings: Settings = SETTINGS): WeighingSummary {
  const n = settings.bodyMeasures.weighSummaryDays;
  const from = addDays(today, -(n - 1));
  const inPeriod = (t: number) => {
    const d = dayKey(t);
    return d >= from && d <= today;
  };
  const days = new Set(review.kept.filter((e) => inPeriod(e.time)).map((e) => dayKey(e.time))).size;
  const discarded: Record<DiscardReason, number> = { late: 0, 'after-meal': 0 };
  for (const d of review.discarded) if (inPeriod(d.entry.time)) discarded[d.reason] += 1;
  const unverified = review.kept.filter((e) => e.source !== 'manual' && inPeriod(e.time)).length;
  return { days, discarded, unverified: Math.min(unverified, review.unverified), periodDays: n };
}
