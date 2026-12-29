// Synthèse de la semaine finie dans l'onglet Programme (lot 8, étape 3 ; F15, docs/BILANS_SPORT.md). Calcul pur,
// recalculé à chaque ouverture, rien n'est enregistré. L'action est la même que dans le bilan du coach.

import { averageSleep, type ProgressLine } from './activityProgress';
import { addDays } from './dates';
import { taggedDaysBetween } from './periods';
import { lastWeeks, loadRatioOn, weekday, type Range, type ReviewData } from './reviewData';
import { SETTINGS, type Settings } from './settings';
import { figures, type TrackedAction } from './sportReview';
import { progressAt, weekChoice } from './sportWeek';
import { improvementText, outcomeText, progressRow, REVIEW, synthesisHeadline, type ImprovementText, type ReviewRow } from './texts/sportReview';

export type ProgramSynthesis = {
  headline: string;
  /** Première ligne de la carte ; null sans conseil (semaine de période, trop peu de semaines). */
  todo: string | null;
  previousActions: ReviewRow[];
  progress: ReviewRow[];
  worked: string[];
  /** Deux au plus ; `finding` absent quand l'action est reprise du bilan du mois sans constat à jour. */
  improve: (Omit<ImprovementText, 'finding'> & { finding: string | null })[];
  /** Phrase affichée quand rien n'est à corriger. */
  keep: string | null;
  figures: { label: string; value: string }[];
};

export type ProgramWeekFacts = {
  /** Séances prévues de la semaine finie, et celles faites. */
  planned: number;
  done: number;
  /** Séances faites en plus du programme. */
  extra?: number;
  longMissed: boolean;
};

/** Jours de la semaine où toutes les séances prévues sont faites, sur les 4 dernières semaines (2 fois au moins). */
function steadyDays(data: ReviewData, to: string, settings: Settings): number[] {
  const weeks = lastWeeks(data, to, settings);
  if (!data.planned || weeks.length === 0) return [];
  const list = data.planned.filter((p) => p.date >= weeks[0].from && p.date <= to);
  return [1, 2, 3, 4, 5, 6, 0]
    .map((day) => ({ day, of: list.filter((p) => weekday(p.date) === day) }))
    .filter((d) => d.of.length >= 2 && d.of.every((p) => p.done))
    .sort((a, b) => b.of.length - a.of.length)
    .slice(0, 2)
    .map((d) => d.day);
}

function worked(data: ReviewData, week: Range, settings: Settings): string[] {
  const points: string[] = [];
  const days = steadyDays(data, week.to, settings);
  if (days.length) points.push(REVIEW.workedDays(days));
  const sleep = averageSleep(data, week, settings.sportReview.progress.minNights - 2);
  if (sleep !== null && sleep >= data.user.sleepNeedMinutes) points.push(REVIEW.workedSleep(sleep));
  const ratio = loadRatioOn(data, week.to, settings);
  if (ratio !== null && ratio >= settings.load.underMax && ratio <= settings.load.balancedMax) points.push(REVIEW.workedLoad);
  return points.slice(0, 2);
}

export function buildProgramSynthesis(
  data: ReviewData,
  week: Range,
  facts: ProgramWeekFacts,
  tracked: readonly TrackedAction[],
  settings: Settings = SETTINGS,
): ProgramSynthesis {
  const judged = taggedDaysBetween(week.from, week.to, data.periods) < settings.sportReview.taggedDaysPerWeek;
  const lines: ProgressLine[] = judged ? progressAt(data, week.to, settings) : [];
  const base: ProgramSynthesis = {
    headline: synthesisHeadline(facts.done, facts.planned, lines.filter((l) => l.measure !== 'practice' && l.verdict === 'up'), judged && facts.longMissed, facts.extra),
    todo: null,
    previousActions: [],
    progress: lines.map(progressRow),
    worked: [],
    improve: [],
    keep: null,
    figures: figures(data, week, settings),
  };
  // Actions du bilan du mois : en cours, ou vérifiées depuis moins de 5 semaines.
  const recent = tracked.filter((t) => (t.outcome === null ? t.start <= addDays(week.to, 1) : t.end >= addDays(week.to, -35)));
  base.previousActions = recent.map((t) => outcomeText(t.rule, t.check, t.outcome, t.end));
  if (!judged) return base;

  const { found, running, finding, chosen } = weekChoice(data, week, lines, tracked, settings);
  const enough = lastWeeks(data, week.to, settings).length >= settings.sportReview.minWeeks;
  if (chosen) {
    const main = improvementText(chosen.rule, chosen.check);
    base.improve.push({ ...main, finding: finding ? main.finding : null });
    // Une deuxième piste seulement s'il n'y a pas d'action du mois en cours : jamais plus de deux choses à suivre.
    const other = running.length ? undefined : found.find((f) => f.topic !== chosen.topic);
    if (other) base.improve.push(improvementText(other.rule, other.check));
    base.todo = main.action;
  } else if (enough) {
    base.keep = REVIEW.weekKeepProgram;
    base.todo = REVIEW.weekKeepProgram;
  }
  base.worked = worked(data, week, settings);
  return base;
}
