// Essais du coach (décembre 2026) : pour comparer les modèles sur le téléphone, chaque rédaction est
// relevée (modèle, demande, nombre d'essais, issue, durée). Jamais le texte ni une valeur de santé.

import type { CoachOutcome } from './coachRun';

/** Demande faite au coach. */
export type CoachRunTask = 'weekly' | 'why' | 'question';

/**
 * Issue d'une rédaction : acceptée du premier coup, acceptée après un nouvel essai, synthèse du modèle
 * gardée avec les actions de l'app (bilan), repli de l'app, ou arrêtée par l'utilisateur.
 */
export type CoachRunResult = 'first-try' | 'retried' | 'salvaged' | 'fallback' | 'stopped';

export type CoachRun = {
  startedMs: number;
  /** Nom du modèle installé (« LFM2.5 1.2B Instruct (Q4_K_M) »). */
  model: string;
  task: CoachRunTask;
  result: CoachRunResult;
  /** Générations faites. */
  attempts: number;
  /** Attente vue par l'utilisateur : chargement du modèle et rédaction (ms). */
  totalMs: number;
};

export function coachRunResult(outcome: Pick<CoachOutcome, 'kind' | 'attempts' | 'salvaged'>): CoachRunResult {
  if (outcome.kind === 'stopped') return 'stopped';
  if (outcome.kind === 'answer') return outcome.attempts <= 1 ? 'first-try' : 'retried';
  return outcome.salvaged ? 'salvaged' : 'fallback';
}

export type CoachRunSummary = {
  model: string;
  count: number;
  firstTry: number;
  retried: number;
  salvaged: number;
  fallback: number;
  stopped: number;
  /** Durée moyenne des rédactions menées à leur terme (ms), null s'il n'y en a pas. */
  meanMs: number | null;
};

/** Bilan par modèle, du plus récemment utilisé au plus ancien. */
export function summarizeCoachRuns(runs: readonly CoachRun[]): CoachRunSummary[] {
  const byModel = new Map<string, { last: number; runs: CoachRun[] }>();
  for (const r of runs) {
    const entry = byModel.get(r.model) ?? { last: 0, runs: [] };
    entry.last = Math.max(entry.last, r.startedMs);
    entry.runs.push(r);
    byModel.set(r.model, entry);
  }
  return [...byModel.entries()]
    .sort((a, b) => b[1].last - a[1].last)
    .map(([model, { runs: list }]) => {
      const count = (result: CoachRunResult) => list.filter((r) => r.result === result).length;
      const finished = list.filter((r) => r.result !== 'stopped');
      return {
        model,
        count: list.length,
        firstTry: count('first-try'),
        retried: count('retried'),
        salvaged: count('salvaged'),
        fallback: count('fallback'),
        stopped: count('stopped'),
        meanMs: finished.length ? finished.reduce((sum, r) => sum + r.totalMs, 0) / finished.length : null,
      };
    });
}
