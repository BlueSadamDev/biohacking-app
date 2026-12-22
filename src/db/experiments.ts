// Expériences (lot 5e, F11) : tables `experiment` et `experiment_day`. Les règles (tirage, calendrier, jours
// retirés, résultat) sont dans src/domain/experiments.ts ; ici, seulement la lecture et l'écriture.
// Incluses dans l'export CSV et dans l'effacement des données (dataAdmin.ts).

import { SETTINGS } from '@/domain/settings';
import type { Arm, DayAnswer, Experiment, ExperimentKind, ExperimentResult, ExperimentStatus } from '@/domain/experiments';

import type { Skip } from '@/domain/proposal';

import { getDb, writeSql } from './database';

type ExperimentRow = {
  id: string;
  kind: string;
  hour: number | null;
  seed: number;
  start_date: string;
  planned_days: number;
  extended: number;
  extended_from: string | null;
  status: string;
  end_date: string | null;
  result_json: string | null;
};

type DayRow = { day: string; arm: string; followed: number | null; source: string | null };

const isKind = (v: string): v is ExperimentKind => (SETTINGS.experiments.kinds as readonly string[]).includes(v);
const isStatus = (v: string): v is ExperimentStatus => v === 'running' || v === 'finished' || v === 'stopped';

function parseResult(json: string | null): ExperimentResult | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as ExperimentResult;
  } catch {
    return null;
  }
}

/** Ligne de la base → expérience ; null si le type ou le statut est inconnu. */
export function fromRow(r: ExperimentRow): Experiment | null {
  if (!isKind(r.kind) || !isStatus(r.status)) return null;
  return {
    id: r.id,
    kind: r.kind,
    hour: r.hour,
    seed: r.seed,
    start: r.start_date,
    plannedDays: r.planned_days,
    extended: r.extended === 1,
    extendedFrom: r.extended_from ?? null,
    status: r.status,
    end: r.end_date,
    result: parseResult(r.result_json),
  };
}

/** Toutes les expériences, de la plus récente à la plus ancienne. */
export async function loadExperiments(): Promise<Experiment[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ExperimentRow>('SELECT * FROM experiment ORDER BY start_date DESC, created_ms DESC');
  return rows.map(fromRow).filter((e): e is Experiment => e !== null);
}

/** L'expérience en cours, ou null (une seule à la fois). */
export async function loadRunningExperiment(): Promise<Experiment | null> {
  return (await loadExperiments()).find((e) => e.status === 'running') ?? null;
}

/** Réponses et consignes enregistrées d'une expérience, par jour. */
export async function loadExperimentDays(experimentId: string): Promise<Map<string, DayAnswer & { arm: Arm }>> {
  const db = await getDb();
  const rows = await db.getAllAsync<DayRow>('SELECT day, arm, followed, source FROM experiment_day WHERE experiment_id = ?', experimentId);
  return new Map(
    rows.map((r) => [
      r.day,
      {
        arm: r.arm === 'with' ? 'with' : 'without',
        followed: r.followed === null ? null : r.followed === 1,
        source: r.source === 'manual' || r.source === 'deduced' ? r.source : null,
      },
    ]),
  );
}

/** Enregistre une nouvelle expérience (en cours). */
export async function startExperiment(experiment: Experiment, now = Date.now()): Promise<void> {
  await writeSql(
    `INSERT INTO experiment (id, kind, hour, seed, start_date, planned_days, extended, status, end_date, result_json, created_ms, updated_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'running', NULL, NULL, ?, ?)`,
    experiment.id,
    experiment.kind,
    experiment.hour,
    experiment.seed,
    experiment.start,
    experiment.plannedDays,
    experiment.extended ? 1 : 0,
    now,
    now,
  );
}

/** Arrête une expérience : les jours déjà notés sont gardés. */
export async function stopExperiment(id: string, day: string, now = Date.now()): Promise<void> {
  await writeSql("UPDATE experiment SET status = 'stopped', end_date = ?, updated_ms = ? WHERE id = ?", day, now, id);
}

/** Prolonge une expérience (une seule fois) : elle reprend le jour `from` (le lendemain), sans résultat. */
export async function extendExperiment(id: string, from: string, now = Date.now()): Promise<void> {
  await writeSql(
    "UPDATE experiment SET extended = 1, extended_from = ?, status = 'running', end_date = NULL, result_json = NULL, updated_ms = ? WHERE id = ? AND extended = 0",
    from,
    now,
    id,
  );
}

/** Termine une expérience et fige son résultat. */
export async function finishExperiment(id: string, day: string, result: ExperimentResult, now = Date.now()): Promise<void> {
  await writeSql(
    "UPDATE experiment SET status = 'finished', end_date = ?, result_json = ?, updated_ms = ? WHERE id = ?",
    day,
    JSON.stringify(result),
    now,
    id,
  );
}

/** Note la consigne reçue un jour (sans toucher à une réponse déjà enregistrée). */
export async function saveExperimentArm(experimentId: string, day: string, arm: Arm): Promise<void> {
  await writeSql('INSERT OR IGNORE INTO experiment_day (experiment_id, day, arm, followed, source, saved_ms) VALUES (?, ?, ?, NULL, NULL, NULL)', experimentId, day, arm);
}

/** Enregistre la réponse à « Consigne d'hier suivie ? » (saisie à la main, ou déduite des données). */
export async function saveExperimentAnswer(
  experimentId: string,
  day: string,
  arm: Arm,
  followed: boolean | null,
  source: 'manual' | 'deduced',
  now = Date.now(),
): Promise<void> {
  await saveExperimentArm(experimentId, day, arm);
  await writeSql(
    'UPDATE experiment_day SET followed = ?, source = ?, saved_ms = ? WHERE experiment_id = ? AND day = ?',
    followed === null ? null : followed ? 1 : 0,
    source,
    now,
    experimentId,
    day,
  );
}

/** Identifiant d'une nouvelle expérience. */
export function newExperimentId(now = Date.now()): string {
  return `experiment-${now}`;
}

/** Propositions écartées (lot 6b). Un comportement inconnu est ignoré. */
export async function loadExperimentSkips(): Promise<Skip[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ kind: string; day: string }>('SELECT kind, day FROM experiment_skip');
  return rows.flatMap((r) => (isKind(r.kind) ? [{ kind: r.kind, day: r.day }] : []));
}

/** « Pas maintenant ». */
export async function skipExperiment(kind: ExperimentKind, day: string): Promise<void> {
  await writeSql('INSERT OR REPLACE INTO experiment_skip (kind, day) VALUES (?, ?)', kind, day);
}
