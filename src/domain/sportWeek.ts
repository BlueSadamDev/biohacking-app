// Partie « Sport » du bilan de la semaine (lot 8, étape 2 ; F15, docs/BILANS_SPORT.md). Calcul pur, écrit par l'app :
// volume de la semaine, activités dont l'état a changé, et une seule action. Les états se jugent sur 4 semaines,
// comparées aux 4 précédentes ; l'action reprend d'abord celle, encore en cours, du bilan du mois.

import { activityProgress, type ProgressLine } from './activityProgress';
import { addDays } from './dates';
import { taggedDaysBetween } from './periods';
import { followedDays, lastWeeks, minutesPerWeek, sessionsIn, totalMinutes, type Range, type ReviewData } from './reviewData';
import { SETTINGS, type Settings } from './settings';
import { findImprovements, ruleKey, type ActionRule } from './sportActions';
import { givenUp, type TrackedAction } from './sportReview';
import type { WeekFollow } from './weekFollow';
import { improvementText, practiceText, progressRow, REVIEW, weekTotalsText, type ReviewRow } from './texts/sportReview';

export type SportWeek = {
  totals: string;
  /** Activités dont l'état a changé depuis la semaine d'avant. */
  progress: ReviewRow[];
  /** Plus ou moins de pratique d'une activité, en une phrase. */
  practice?: string | null;
  /** Rien n'a changé : dit en une phrase ; null si des lignes sont affichées ou si rien ne peut être comparé. */
  unchanged: string | null;
  finding: string | null;
  /** null : pas assez de semaines pour conseiller, ou semaine de période. */
  action: string | null;
  /** Rubrique du bilan déjà traitée par l'action (sommeil, protéines) : l'autre action porte sur autre chose. */
  covers: 'sleep' | 'nutrition' | null;
  /** Ce que le bilan suivant vérifiera ; absent des bilans écrits avant cet ajout. */
  follow?: WeekFollow;
  /** Résultats des actions de la semaine d'avant. */
  previous?: ReviewRow[];
};

const covered = (r: ActionRule): SportWeek['covers'] => (r.rule === 'protein' ? 'nutrition' : r.rule === 'sleep' || r.rule === 'short-nights' ? 'sleep' : null);

/** 4 semaines finies à `to`, comparées aux 4 précédentes ; vide si l'une des deux est trop peu suivie. */
export function progressAt(data: ReviewData, to: string, settings: Settings): ProgressLine[] {
  const days = settings.sportReview.weeks * 7;
  const now = { from: addDays(to, 1 - days), to };
  const before = { from: addDays(now.from, -days), to: addDays(now.from, -1) };
  const min = settings.sportReview.minDays.month;
  return followedDays(data, now) >= min && followedDays(data, before) >= min ? activityProgress(data, now, before, settings) : [];
}

function changedLines(now: ProgressLine[], before: ProgressLine[], settings: Settings): ProgressLine[] {
  return now
    .filter((l) => l.verdict !== 'same' && before.find((b) => b.key === l.key)?.verdict !== l.verdict)
    .sort((a, b) => Number(a.measure === 'practice') - Number(b.measure === 'practice'))
    .slice(0, settings.sportReview.weekRows);
}

export function buildSportWeek(data: ReviewData, week: Range, tracked: readonly TrackedAction[], settings: Settings = SETTINGS): SportWeek {
  const s = settings.sportReview;
  const judged = taggedDaysBetween(week.from, week.to, data.periods) < s.taggedDaysPerWeek;
  const sessions = sessionsIn(data, week);
  const prior = { from: addDays(week.from, -7 * s.weeks), to: addDays(week.from, -1) };
  const usual = judged && followedDays(data, prior) >= s.minDays.month ? minutesPerWeek(data, prior, sessionsIn(data, prior)) : null;
  const base: SportWeek = {
    totals: weekTotalsText({ sessions: sessions.length, minutes: totalMinutes(sessions) }, usual),
    progress: [],
    unchanged: null,
    finding: null,
    action: null,
    covers: null,
  };
  if (!judged) return base;

  const lines = progressAt(data, week.to, settings);
  const changed = changedLines(lines, progressAt(data, addDays(week.to, -7), settings), settings);
  const { finding, chosen } = weekChoice(data, week, lines, tracked, settings);
  const text = chosen && improvementText(chosen.rule, chosen.check);
  const enough = lastWeeks(data, week.to, settings).length >= s.minWeeks;
  return {
    ...base,
    progress: changed.filter((l) => l.measure !== 'practice').map(progressRow),
    practice: practiceText(changed),
    unchanged: lines.length && !changed.length ? REVIEW.weekUnchanged : null,
    finding: finding && text ? text.finding : null,
    action: text ? text.action : enough ? (data.planned ? REVIEW.weekKeepProgram : REVIEW.weekKeep) : null,
    covers: chosen ? covered(chosen.rule) : null,
    follow: {
      sport: chosen
        ? { rule: chosen.rule, check: chosen.check }
        : enough
          ? { rule: null, check: data.planned ? { check: 'served' } : { check: 'sessions', target: data.user.sessionsPerWeek } }
          : null,
      rest: null,
    },
  };
}

/**
 * L'action sport de la semaine : la prudence, puis l'action du mois encore en cours (constat repris seulement s'il est
 * encore vrai), puis la première du classement. Partagée par le bilan du coach et l'onglet Programme.
 */
export function weekChoice(data: ReviewData, week: Range, lines: ProgressLine[], tracked: readonly TrackedAction[], settings: Settings = SETTINGS) {
  const next = addDays(week.to, 1);
  const found = findImprovements(data, week.to, lines, givenUp(tracked, next, settings), settings);
  const running = tracked.filter((t) => t.outcome === null && t.start <= next && t.end >= next);
  const careful = found.find((f) => f.rule.rule === 'load-high' || f.rule.rule === 'recovery-low');
  const same = found.find((f) => running.some((t) => ruleKey(t.rule) === ruleKey(f.rule)));
  const finding = careful ?? same ?? (running.length ? undefined : found[0]);
  return { found, running, careful, same, finding, chosen: finding ?? running[0] };
}
