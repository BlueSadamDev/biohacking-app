// Expériences (lot 5e, étape 2) : ce que montrent l'accueil, le journal et les rappels. Calculs purs, sans
// interface. Les règles de l'expérience elle-même (tirage, jours retirés, résultat) sont dans experiments.ts.

import { addDays } from './dates';
import {
  deduceFollowed,
  experimentSchedule,
  type AdherenceInputs,
  type Arm,
  type DayAnswer,
  type Experiment,
  type ExperimentKind,
  type Progress,
} from './experiments';
import { isQuietTime } from './alerts';
import { behaviorStatus, type BehaviorLog } from './journal';
import type { TimeOfDay } from './notification';
import { periodOn, type Period } from './periods';
import { SETTINGS, type Settings } from './settings';

/** L'expérience en cours (une seule à la fois), ou null. */
export function runningExperiment(experiments: readonly Experiment[]): Experiment | null {
  return experiments.find((e) => e.status === 'running') ?? null;
}

export type HomeExperiment =
  | { state: 'today'; experiment: Experiment; arm: Arm; day: number; total: number }
  | { state: 'not-started'; experiment: Experiment }
  | { state: 'paused'; experiment: Experiment; period: Period; pauseDays: number; longPause: boolean }
  /** Toutes les consignes sont données : la dernière nuit n'est pas encore arrivée. */
  | { state: 'waiting'; experiment: Experiment }
  /** Terminée depuis moins de `finishedCardDays` jours : lien vers le résultat. */
  | { state: 'finished'; experiment: Experiment };

/** Carte « Expérience du jour » de l'accueil ; null : pas de carte. */
export function homeExperiment(
  experiments: readonly Experiment[],
  periods: readonly Period[],
  today: string,
  settings: Settings = SETTINGS,
): HomeExperiment | null {
  const running = runningExperiment(experiments);
  if (running) {
    if (running.start > today) return { state: 'not-started', experiment: running };
    const schedule = experimentSchedule(running, periods, today, settings);
    if (schedule.paused) {
      const period = periodOn(today, periods);
      if (period) return { state: 'paused', experiment: running, period, pauseDays: schedule.pauseDays, longPause: schedule.longPause };
    }
    if (schedule.todayArm !== null) {
      return { state: 'today', experiment: running, arm: schedule.todayArm, day: schedule.assigned, total: schedule.total };
    }
    return { state: 'waiting', experiment: running };
  }
  const recent = experiments.find(
    (e) => e.status === 'finished' && e.end !== null && e.end <= today && e.end > addDays(today, -settings.experiments.finishedCardDays),
  );
  return recent ? { state: 'finished', experiment: recent } : null;
}

/** Consigne reçue le jour `day` (null : pas de consigne ce jour-là, ou jour pas encore arrivé). */
export function armOn(experiment: Experiment, periods: readonly Period[], day: string, today: string, settings: Settings = SETTINGS): Arm | null {
  if (day > today) return null;
  const schedule = experimentSchedule(experiment, periods, today, settings);
  return schedule.days.find((d) => d.date === day)?.arm ?? null;
}

/**
 * Heure du rappel du jour (minutes après minuit), avant le moment qui compte ; null : pas de rappel.
 * Alcool : seulement les jours « sans » (le rappel ne pousse jamais à boire).
 */
export function reminderMinutes(kind: ExperimentKind, hour: number | null, arm: Arm, settings: Settings = SETTINGS): number | null {
  const e = settings.experiments;
  if (kind === 'alcohol' && arm === 'with') return null;
  if (kind === 'caffeine') return (hour ?? e.caffeineDefaultHour) * 60 - e.caffeineReminderBeforeMinutes;
  return e.reminderMinutes[kind];
}

/**
 * Instant du rappel du jour `day` (heure locale, en ms) ; null : pas de rappel ce jour-là, rappel dans les
 * heures de silence (jamais envoyé, ni décalé : après le silence, le moment qui compte serait passé).
 */
export function reminderTime(
  kind: ExperimentKind,
  hour: number | null,
  arm: Arm,
  day: string,
  quiet: { start: TimeOfDay; end: TimeOfDay },
  settings: Settings = SETTINGS,
): number | null {
  const minutes = reminderMinutes(kind, hour, arm, settings);
  if (minutes === null) return null;
  const time = { hour: Math.floor(minutes / 60), minute: minutes % 60 };
  if (isQuietTime(time, quiet.start, quiet.end)) return null;
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, time.hour, time.minute).getTime();
}

/** D'où vient le pré-remplissage de « Consigne d'hier suivie ? » (ligne d'aide du journal). */
export type PrefillOrigin = 'behavior' | 'meals' | 'phone' | 'journal-screen' | 'session';

/**
 * Origine de la réponse déduite pour le jour `day`. `manualLog` : journal saisi seulement (sans le repas tardif
 * calculé) ; `manualScreen` : réponse « Écran après 21 h » saisie ce jour-là.
 */
export function prefillOrigin(
  kind: ExperimentKind,
  day: string,
  manualLog: BehaviorLog,
  manualScreen: boolean,
  settings: Settings = SETTINGS,
): PrefillOrigin {
  switch (kind) {
    case 'caffeine':
    case 'alcohol':
      return 'behavior';
    case 'late-meal':
      return behaviorStatus(manualLog, day, settings.journal.lateMealBehaviorId) === 'unknown' ? 'meals' : 'behavior';
    case 'screen':
      return manualScreen ? 'journal-screen' : 'phone';
    case 'late-session':
      return 'session';
  }
}

/** Identifiant du comportement du journal qui sert à déduire la réponse (null : pas de comportement). */
export function behaviorIdFor(kind: ExperimentKind, settings: Settings = SETTINGS): string | null {
  switch (kind) {
    case 'caffeine':
      return 'caffeine';
    case 'alcohol':
      return 'alcohol';
    case 'late-meal':
      return settings.journal.lateMealBehaviorId;
    default:
      return null;
  }
}

/**
 * Le résultat peut être figé : tous les jours ont leur nuit (ou assez de jours valables pour la séance tardive),
 * et la consigne du dernier jour a sa réponse, ou le journal a eu un jour entier pour la recevoir (sinon le
 * dernier jour serait retiré pour « pas de réponse » le matin même).
 */
export function readyToFinish(progress: Progress, answers: ReadonlyMap<string, DayAnswer>, today: string): boolean {
  if (!progress.complete) return false;
  const last = progress.schedule.lastAssigned;
  if (last === null) return true;
  return (answers.get(last)?.followed ?? null) !== null || today >= addDays(last, 2);
}

/** État du journal en cours de saisie : comportements cochés et affichés, temps d'écran choisi. */
export type JournalForm = { checked: ReadonlySet<string>; visible: ReadonlySet<string>; screenMinutes: number | null };

/**
 * Réponse déduite pour le jour `day`, d'après le journal tel qu'il est à l'écran (une case cochée ou décochée
 * change aussitôt la réponse pré-remplie). Comportement masqué dans la liste : pas de déduction.
 */
export function deduceFromJournal(
  kind: ExperimentKind,
  hour: number | null,
  arm: Arm,
  day: string,
  base: AdherenceInputs,
  form: JournalForm,
  settings: Settings = SETTINGS,
): boolean | null {
  const id = behaviorIdFor(kind, settings);
  let behaviorLog = base.behaviorLog;
  if (id !== null) {
    if (!form.visible.has(id)) return null;
    behaviorLog = new Map(base.behaviorLog);
    const entries = new Map(behaviorLog.get(day) ?? []);
    entries.set(id, form.checked.has(id));
    behaviorLog.set(day, entries);
  }
  const screenMinutes = new Map(base.screenMinutes);
  if (form.screenMinutes === null) screenMinutes.delete(day);
  else screenMinutes.set(day, form.screenMinutes);
  return deduceFollowed(kind, hour, arm, day, { ...base, behaviorLog, screenMinutes }, settings);
}
