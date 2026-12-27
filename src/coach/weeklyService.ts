// Bilan de la semaine (lot 8) : écrit par l'app, sans le modèle du coach, à l'ouverture de l'onglet Coach à partir
// du dimanche, ou à la demande (« Relancer le bilan »).

import { loadLatestWeekReview } from '@/db/coachWeekly';
import { writeWeekReview } from '@/db/sportReviewData';
import { dayKey } from '@/domain/dates';
import { onDemandPeriod } from '@/domain/reviewHistory';
import { isReviewDue, weekToReview, type WeeklyReview } from '@/domain/weeklyReview';

/** Rédige et enregistre le bilan dû ; null si aucun bilan n'est dû ou sans données. */
export async function generateDueWeeklyReview(now: Date = new Date()): Promise<WeeklyReview | null> {
  const latest = await loadLatestWeekReview();
  if (!isReviewDue(dayKey(now), latest?.weekStart ?? null)) return null;
  return writeWeekReview(weekToReview(dayKey(now)), 'week', now);
}

/**
 * Bilan à la demande sur les 7 derniers jours jusqu'à maintenant, provisoire ; remplace le bilan à la demande précédent
 * de la même semaine (le bilan du dimanche reste la référence).
 */
export async function generateOnDemandReview(now: Date = new Date()): Promise<WeeklyReview | null> {
  return writeWeekReview(onDemandPeriod(dayKey(now)), 'on-demand', now);
}
