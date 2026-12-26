// Coach IA (lot 4, étape C4) : génère le bilan de la semaine s'il est dû.
// Appelé seulement depuis l'onglet Coach (le modèle n'est jamais chargé ailleurs) ; le modèle est
// chargé pour l'occasion puis libéré. Le résumé est construit pour le dimanche de la semaine couverte.

import { recordCoachRun } from '@/db/coachRuns';
import { loadLatestWeekReview, saveWeeklyReview } from '@/db/coachWeekly';
import { loadSportWeek } from '@/db/sportReviewData';
import { coachRunResult } from '@/domain/coachRuns';
import { dayKey } from '@/domain/dates';
import { onDemandPeriod } from '@/domain/reviewHistory';
import { SETTINGS } from '@/domain/settings';
import { isReviewDue, runWeeklyReview, weekToReview, type WeeklyReview } from '@/domain/weeklyReview';

import { loadCoachContext } from './contextLoader';
import { LlamaCoachModel } from './llamaModel';
import { getInstalledModel } from './modelStore';

/** Bilan en cours de rédaction : permet de suivre les essais et d'arrêter. */
export type WeeklyJob = {
  /** Arrêt demandé par l'utilisateur : le bilan de repli de l'app est enregistré. */
  stop: () => Promise<void>;
  /** Arrêt décidé par l'app (onglet quitté) : rien n'est enregistré, le bilan sera rédigé à la prochaine visite. */
  cancel: () => Promise<void>;
};

/**
 * Rédige et enregistre le bilan dû, puis libère le modèle. Renvoie null si aucun bilan n'est dû
 * ou si le modèle n'est pas installé.
 */
export async function generateDueWeeklyReview(
  onText: (text: string) => void,
  onStart: (job: WeeklyJob) => void = () => undefined,
  now: Date = new Date(),
): Promise<WeeklyReview | null> {
  const installed = getInstalledModel();
  if (!installed) return null;
  const latest = await loadLatestWeekReview();
  if (!isReviewDue(dayKey(now), latest?.weekStart ?? null)) return null;

  const week = weekToReview(dayKey(now));
  // Résumé « au dimanche » de la semaine couverte (21 h, pour inclure la journée).
  const [y, m, d] = week.weekEnd.split('-').map(Number);
  const sunday = new Date(y, m - 1, d, 21, 0, 0, 0);
  return writeReview(installed, sunday.getTime() < now.getTime() ? sunday : now, week, 'week', onText, onStart, now);
}

/**
 * « Relancer le bilan » (lot 5b) : bilan à la demande sur les 7 derniers jours jusqu'à maintenant,
 * provisoire ; remplace le bilan à la demande précédent de la même semaine (le bilan du dimanche reste la
 * référence). Mêmes règles que le bilan du dimanche. null si le modèle n'est pas installé ou si la
 * rédaction a été interrompue par l'app (rien n'est alors enregistré).
 */
export async function generateOnDemandReview(
  onText: (text: string) => void,
  onStart: (job: WeeklyJob) => void = () => undefined,
  now: Date = new Date(),
): Promise<WeeklyReview | null> {
  const installed = getInstalledModel();
  if (!installed) return null;
  return writeReview(installed, now, onDemandPeriod(dayKey(now)), 'on-demand', onText, onStart, now);
}

/** Rédige un bilan (modèle chargé pour l'occasion, puis libéré) et l'enregistre, sauf interruption. */
async function writeReview(
  installed: { uri: string; label: string },
  contextAt: Date,
  period: { weekStart: string; weekEnd: string },
  kind: NonNullable<WeeklyReview['kind']>,
  onText: (text: string) => void,
  onStart: (job: WeeklyJob) => void,
  now: Date,
): Promise<WeeklyReview | null> {
  const startedMs = Date.now();
  const context = await loadCoachContext(contextAt);
  // Sans elle (lecture impossible), le bilan garde sa forme d'avant : deux actions du modèle.
  const sport = await loadSportWeek(period, now).catch(() => null);
  const model = new LlamaCoachModel(installed.uri);
  onStart({ stop: () => model.stop(), cancel: () => model.interrupt() });
  try {
    await model.load();
    const { review, outcome } = await runWeeklyReview(model, context, period, onText, now.getTime(), SETTINGS, sport);
    // Interrompu par l'app (onglet quitté, app en arrière-plan, autre modèle) : rien n'est enregistré.
    if (model.interrupted) return null;
    await recordCoachRun({
      startedMs,
      model: installed.label,
      task: 'weekly',
      result: coachRunResult(outcome),
      attempts: outcome.attempts,
      totalMs: Date.now() - startedMs,
    });
    const saved = { ...review, kind };
    await saveWeeklyReview(saved);
    return saved;
  } finally {
    await model.release().catch(() => undefined);
  }
}
