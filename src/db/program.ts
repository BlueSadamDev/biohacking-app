// Programmes (table `program`, lot 7) : seulement sur le téléphone, inclus dans l'export et l'effacement.
// Un seul brouillon et un seul programme actif à la fois.

import { goalOf, type Plan, type PrepItem, type ProgramAnswers, type ProgramDraft } from '@/domain/program';
import type { Adjustment } from '@/domain/programAdjust';

import { getDb, writeSql, writeTransaction } from './database';

export type ProgramStatus = 'draft' | 'active' | 'stopped' | 'finished' | 'replaced';
/** Programme démarré (en cours ou ancien) : réponses et plan acceptés. */
export type StoredProgram = {
  id: string;
  status: Exclude<ProgramStatus, 'draft'>;
  answers: ProgramAnswers;
  plan: Plan;
  /** Cases cochées de « À préparer ». */
  prep: PrepItem[];
};
export type Programs = { draft: ProgramDraft | null; active: StoredProgram | null; past: StoredProgram[] };

type Row = { id: string; status: ProgramStatus; answers_json: string; plan_json: string | null; prep_json: string | null };

function parse<T>(json: string | null): T | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

/** Tous les programmes ; celui dont la date est passée devient « terminé ». */
export async function loadPrograms(today: string): Promise<Programs> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    "SELECT id, status, answers_json, plan_json, prep_json FROM program WHERE status <> 'replaced' ORDER BY created_ms DESC",
  );
  const result: Programs = { draft: null, active: null, past: [] };
  for (const r of rows) {
    if (r.status === 'draft') {
      result.draft ??= parse<ProgramDraft>(r.answers_json);
      continue;
    }
    const answers = parse<ProgramAnswers>(r.answers_json);
    const plan = parse<Plan>(r.plan_json);
    if (!answers || !plan) continue;
    const program: StoredProgram = { id: r.id, status: r.status, answers, plan, prep: parse<PrepItem[]>(r.prep_json) ?? [] };
    if (program.status === 'active' && plan.goal < today) {
      await writeSql("UPDATE program SET status = 'finished', ended_ms = ? WHERE id = ?", Date.now(), r.id);
      program.status = 'finished';
    }
    if (program.status === 'active') result.active ??= program;
    else result.past.push(program);
  }
  return result;
}

export async function saveDraft(draft: ProgramDraft, now = Date.now()): Promise<void> {
  await writeSql(
    `INSERT INTO program (id, kind, status, answers_json, created_ms) VALUES ('draft', ?, 'draft', ?, ?)
     ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, answers_json = excluded.answers_json`,
    goalOf(draft),
    JSON.stringify(draft),
    now,
  );
}

export async function deleteDraft(): Promise<void> {
  await writeSql("DELETE FROM program WHERE status = 'draft'");
}

/** Le plan accepté devient le programme actif ; un programme modifié est remplacé, ses cases cochées sont reprises. Un autre objectif : l'ancien reste consultable. */
export async function startProgram(answers: ProgramAnswers, plan: Plan, now = Date.now()): Promise<void> {
  await writeTransaction(async (tx) => {
    const old = await tx.getFirstAsync<{ prep_json: string | null }>("SELECT prep_json FROM program WHERE status = 'active' AND kind = ?", goalOf(answers));
    await tx.runAsync("UPDATE program SET status = CASE WHEN kind = ? THEN 'replaced' ELSE 'stopped' END, ended_ms = ? WHERE status = 'active'", goalOf(answers), now);
    await tx.runAsync("DELETE FROM program WHERE status = 'draft'");
    await tx.runAsync(
      `INSERT INTO program (id, kind, status, answers_json, plan_json, prep_json, created_ms, started_ms)
       VALUES (?, ?, 'active', ?, ?, ?, ?, ?)`,
      `program-${now}`,
      goalOf(answers),
      JSON.stringify(answers),
      JSON.stringify(plan),
      old?.prep_json ?? null,
      now,
      now,
    );
  });
}

export async function stopProgram(id: string, now = Date.now()): Promise<void> {
  await writeSql("UPDATE program SET status = 'stopped', ended_ms = ? WHERE id = ?", now, id);
}

/** Mon organisation de la semaine : jours et week-end, à partir de la date écrite dans le plan. */
export async function updateProgram(id: string, answers: ProgramAnswers, plan: Plan): Promise<void> {
  await writeSql('UPDATE program SET answers_json = ?, plan_json = ? WHERE id = ?', JSON.stringify(answers), JSON.stringify(plan), id);
}

/** Décision sur un ajustement : appliqué (plan et réponses remplacés) ou mis de côté jusqu'à la semaine suivante. */
export async function decideAdjustment(id: string, week: string, adjustment: Pick<Adjustment, 'kind' | 'answers' | 'plan'>, applied: boolean, now = Date.now()): Promise<void> {
  await writeTransaction(async (tx) => {
    await tx.runAsync(
      'INSERT OR REPLACE INTO program_adjustment (program_id, week, kind, applied, saved_ms) VALUES (?, ?, ?, ?, ?)',
      id,
      week,
      adjustment.kind,
      applied ? 1 : 0,
      now,
    );
    if (applied) {
      await tx.runAsync('UPDATE program SET answers_json = ?, plan_json = ? WHERE id = ?', JSON.stringify(adjustment.answers), JSON.stringify(adjustment.plan), id);
    }
  });
}

export async function savePrep(id: string, prep: readonly PrepItem[]): Promise<void> {
  await writeSql('UPDATE program SET prep_json = ? WHERE id = ?', JSON.stringify(prep), id);
}
