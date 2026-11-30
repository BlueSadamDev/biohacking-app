// Bilans du coach (lot 5b, étape 3 ; DESIGN.md, « Écrans du lot 5b »). Calculs purs.
// - Bilan du dimanche (« week ») : la référence, un par semaine.
// - Bilan à la demande (« on-demand », « Relancer le bilan ») : les 7 derniers jours jusqu'à maintenant,
//   provisoire ; un seul gardé par semaine (une relance remplace la précédente).

import { addDays, startOfWeek } from './dates';
import type { WeeklyReview } from './weeklyReview';

/** Période couverte par un bilan à la demande : les 7 derniers jours, aujourd'hui compris. */
export function onDemandPeriod(today: string): { weekStart: string; weekEnd: string } {
  return { weekStart: addDays(today, -6), weekEnd: today };
}

const kindOf = (r: WeeklyReview) => r.kind ?? 'week';

/** Semaine de rattachement (lundi) : celle du bilan du dimanche, ou celle où le bilan à la demande est rédigé. */
export function reviewWeek(r: WeeklyReview): string {
  return kindOf(r) === 'week' ? r.weekStart : startOfWeek(r.weekEnd);
}

/** Identifiant : un bilan du dimanche et au plus un bilan à la demande par semaine. */
export function reviewId(r: WeeklyReview): string {
  return `${kindOf(r) === 'week' ? 'week' : 'demand'}-${reviewWeek(r)}`;
}

/** Bilan affiché sur la carte : le plus récemment rédigé. */
export function latestReview(reviews: readonly WeeklyReview[]): WeeklyReview | null {
  return reviews.reduce<WeeklyReview | null>((best, r) => (!best || r.createdMs > best.createdMs ? r : best), null);
}

/** « Bilans précédents » : une entrée par semaine, de la plus récente à la plus ancienne ; le bilan du dimanche d'abord. */
export function groupReviewsByWeek(reviews: readonly WeeklyReview[]): { weekStart: string; weekEnd: string; reviews: WeeklyReview[] }[] {
  const weeks = new Map<string, WeeklyReview[]>();
  for (const r of reviews) weeks.set(reviewWeek(r), [...(weeks.get(reviewWeek(r)) ?? []), r]);
  return [...weeks.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([weekStart, list]) => ({
      weekStart,
      weekEnd: addDays(weekStart, 6),
      reviews: [...list].sort((a, b) => (kindOf(a) === kindOf(b) ? b.createdMs - a.createdMs : kindOf(a) === 'week' ? -1 : 1)),
    }));
}

/**
 * « De nouvelles données sont arrivées depuis ce bilan » (lot 5b, ajustement validé) : une nuit ou une
 * séance terminée après l'heure de rédaction est arrivée dans Aube.
 */
export function hasNewDataSince(createdMs: number, latestEnds: readonly (number | null)[]): boolean {
  return latestEnds.some((end) => end !== null && end > createdMs);
}
