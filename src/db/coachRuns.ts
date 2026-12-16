// Essais du coach (décembre 2026) : dernières rédactions gardées en base, pour comparer les modèles dans
// Contrôle des données. Modèle, demande, issue, essais et durée seulement, jamais le texte.

import type { CoachRun, CoachRunTask } from '@/domain/coachRuns';
import { SETTINGS } from '@/domain/settings';

import { getDb, writeTransaction } from './database';

/** Enregistre une rédaction. Une erreur d'écriture n'empêche jamais le coach de répondre. */
export async function recordCoachRun(run: CoachRun): Promise<void> {
  const kept = Math.max(1, Math.round(SETTINGS.coach.runsKept));
  try {
    await writeTransaction(async (tx) => {
      await tx.runAsync(
        'INSERT INTO coach_run (started_ms, model, task, result, attempts, total_ms) VALUES (?, ?, ?, ?, ?, ?)',
        run.startedMs,
        run.model,
        run.task,
        run.result,
        run.attempts,
        Math.round(run.totalMs),
      );
      await tx.runAsync(
        'DELETE FROM coach_run WHERE id NOT IN (SELECT id FROM coach_run ORDER BY started_ms DESC, id DESC LIMIT ?)',
        kept,
      );
    });
  } catch {
    // Relevé perdu : sans conséquence sur la réponse du coach.
  }
}

type Row = { started_ms: number; model: string; task: string; result: string; attempts: number; total_ms: number };

/** Rédactions gardées, de la plus récente à la plus ancienne. */
export async function loadCoachRuns(): Promise<CoachRun[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM coach_run ORDER BY started_ms DESC, id DESC');
  return rows.map((r) => ({
    startedMs: r.started_ms,
    model: r.model,
    task: r.task as CoachRunTask,
    result: r.result as CoachRun['result'],
    attempts: r.attempts,
    totalMs: r.total_ms,
  }));
}
