// Coach IA (lot 5e, étape 4) : ce que le coach reçoit des expériences, sous forme de faits écrits par
// l'app. Calcul pur.
// - Expérience en cours : comptages seulement, JAMAIS l'effet (pas de coup d'œil, F11).
// - Résultats terminés : seulement ceux qui ont une conclusion (net, probable, pas d'effet notable),
//   les plus récents d'abord, au plus `coach.context.maxExperimentResults`.
// - « Pourquoi ? » d'un résultat : constat, fourchette et certitude déjà affichés, et le résumé de la fiche
//   (« Ce que dit la recherche » de l'écran de présentation, sans chiffre).

import type { Experiment, ExperimentKind, ExperimentResult, Progress } from './experiments';
import { SETTINGS, type Settings } from './settings';
import { EXPERIMENTS, resultCard } from './texts/experiments';
import { plainText } from './texts/markup';

type Computed = Extract<ExperimentResult, { status: 'computed' }>;

export type CoachExperiments = {
  running: {
    kind: ExperimentKind;
    hour: number | null;
    /** Jours de consigne déjà donnés (aujourd'hui compris) et jours prévus. */
    day: number;
    total: number;
    withDays: number;
    withoutDays: number;
    removed: number;
    paused: boolean;
  } | null;
  finished: { kind: ExperimentKind; hour: number | null; end: string; result: Computed }[];
};

/** Résultat avec une conclusion à expliquer. */
function concluded(e: Experiment): e is Experiment & { end: string; result: Computed } {
  return (
    e.status === 'finished' &&
    e.end !== null &&
    e.result?.status === 'computed' &&
    (e.result.certainty === 'strong' || e.result.certainty === 'probable' || e.result.certainty === 'no-effect')
  );
}

/** Expériences données au coach. `progress` : avancement de l'expérience en cours (null sans expérience en cours). */
export function coachExperiments(
  experiments: readonly Experiment[],
  running: { experiment: Experiment; progress: Progress } | null,
  settings: Settings = SETTINGS,
): CoachExperiments {
  const finished = experiments
    .filter(concluded)
    .sort((a, b) => (a.end < b.end ? 1 : a.end > b.end ? -1 : 0))
    .slice(0, settings.coach.context.maxExperimentResults)
    .map((e) => ({ kind: e.kind, hour: e.hour, end: e.end, result: e.result }));
  if (!running) return { running: null, finished };
  const { experiment, progress } = running;
  const removed = Object.values(progress.removed).reduce((n, v) => n + v, 0);
  return {
    running: {
      kind: experiment.kind,
      hour: experiment.hour,
      day: progress.schedule.assigned,
      total: progress.schedule.total,
      withDays: progress.withDays,
      withoutDays: progress.withoutDays,
      removed,
      paused: progress.schedule.paused,
    },
    finished,
  };
}

/** « Pourquoi ? » possible : expérience terminée avec un résultat calculé (les 4 certitudes). */
export function hasExperimentWhy(e: Pick<Experiment, 'status' | 'result'>): boolean {
  return e.status === 'finished' && e.result?.status === 'computed';
}

const strip = (t: string) => plainText(t).replace(/\.$/, '');

/** Faits d'un résultat (texte nu) : constat, fourchette, certitude, puis mentions « inattendu » ou « fragile ». */
export function experimentFacts(kind: ExperimentKind, hour: number | null, result: Computed, settings: Settings = SETTINGS): string[] {
  const card = resultCard(kind, hour, result, false, settings);
  return [card.finding, card.range, card.certainty, ...card.warnings].filter(Boolean).map((t) => plainText(t));
}

/** « Ce que dit la recherche » pour le « Pourquoi ? » d'un résultat (sans chiffre). */
export function experimentResearch(kind: ExperimentKind, unexpected: boolean, settings: Settings = SETTINGS): string {
  const summary = EXPERIMENTS.research(kind);
  return unexpected ? `${summary} ${settings.coach.context.experimentUnexpected}` : summary;
}

/** Ligne de la rubrique « Expériences » du résumé (null : aucune expérience à dire). */
export function experimentsLine(x: CoachExperiments | null | undefined, settings: Settings = SETTINGS): string | null {
  if (!x || (!x.running && x.finished.length === 0)) return null;
  const parts: string[] = [];
  if (x.running) {
    const r = x.running;
    const removed = r.removed > 0 ? `, ${r.removed} jour${r.removed > 1 ? 's' : ''} retiré${r.removed > 1 ? 's' : ''}` : '';
    const paused = r.paused ? ', en pause pendant une période' : '';
    parts.push(
      `en cours : « ${EXPERIMENTS.label(r.kind, r.hour)} », jour ${r.day} sur ${r.total}, jours valables : ${r.withDays} avec et ${r.withoutDays} sans${removed}${paused} ; l’effet n’est calculé qu’à la fin`,
    );
  }
  for (const f of x.finished) {
    const facts = experimentFacts(f.kind, f.hour, f.result, settings).map(strip).join(' ; ');
    parts.push(`terminée le ${f.end}, « ${EXPERIMENTS.label(f.kind, f.hour)} » : ${facts}`);
  }
  return parts.join(' | ');
}
