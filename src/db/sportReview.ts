// Bilans sportifs (tables `sport_review` et `sport_action`, lot 8) : seulement sur le téléphone, inclus dans l'export,
// la restauration et l'effacement. Un bilan gardé ne change que par « Mettre à jour ».

import type { Outcome } from '@/domain/sportActions';
import { REVIEW_KINDS, type BuiltReview, type ReviewKind, type SportReview, type TrackedAction } from '@/domain/sportReview';

import { getDb, writeSql, writeTransaction } from './database';

type ReviewRowSql = { id: string; kind: ReviewKind; period_start: string; period_end: string; content_json: string; created_ms: number; read_ms: number | null };
type ActionRowSql = {
  id: string;
  review_id: string;
  topic: string;
  rule_json: string;
  check_json: string;
  start_day: string;
  end_day: string;
  attempt: number;
  outcome_json: string | null;
  checked_by: string | null;
};

function fromRow(r: ReviewRowSql): SportReview[] {
  try {
    return [{ id: r.id, kind: r.kind, period: { from: r.period_start, to: r.period_end }, content: JSON.parse(r.content_json), createdMs: r.created_ms, readMs: r.read_ms }];
  } catch {
    return [];
  }
}

/** Tous les bilans, du plus récent au plus ancien. */
export async function loadSportReviews(): Promise<SportReview[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ReviewRowSql>('SELECT * FROM sport_review ORDER BY period_end DESC');
  return rows.flatMap(fromRow);
}

/** Bilans pas encore lus, du plus long au plus court. */
export async function loadUnreadSportReviews(): Promise<SportReview[]> {
  const unread = (await loadSportReviews()).filter((r) => r.readMs === null);
  return unread.sort((a, b) => REVIEW_KINDS.indexOf(a.kind) - REVIEW_KINDS.indexOf(b.kind));
}

export async function loadSportReview(id: string): Promise<SportReview | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<ReviewRowSql>('SELECT * FROM sport_review WHERE id = ?', id);
  return row ? (fromRow(row)[0] ?? null) : null;
}

export const markSportReviewRead = (id: string, now = Date.now()): Promise<void> =>
  writeSql('UPDATE sport_review SET read_ms = ? WHERE id = ? AND read_ms IS NULL', now, id);

export async function loadTrackedActions(): Promise<TrackedAction[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ActionRowSql>('SELECT * FROM sport_action ORDER BY start_day');
  return rows.flatMap((r) => {
    try {
      return [
        {
          id: r.id,
          reviewId: r.review_id,
          topic: r.topic as TrackedAction['topic'],
          rule: JSON.parse(r.rule_json),
          check: JSON.parse(r.check_json),
          start: r.start_day,
          end: r.end_day,
          attempt: r.attempt,
          outcome: r.outcome_json ? (JSON.parse(r.outcome_json) as Outcome) : null,
          checkedBy: r.checked_by,
        },
      ];
    } catch {
      return [];
    }
  });
}

/** Enregistre un bilan, ses actions et les résultats qu'il a vérifiés, ensemble. Réécrit : dates d'origine gardées. */
export async function saveSportReview(review: Omit<SportReview, 'content' | 'readMs'>, built: BuiltReview): Promise<void> {
  const { id, kind, period, createdMs } = review;
  await writeTransaction(async (tx) => {
    await tx.runAsync(
      `INSERT INTO sport_review (id, kind, period_start, period_end, content_json, created_ms, read_ms) VALUES (?, ?, ?, ?, ?, ?, NULL)
       ON CONFLICT(id) DO UPDATE SET content_json = excluded.content_json`,
      id,
      kind,
      period.from,
      period.to,
      JSON.stringify(built.content),
      createdMs,
    );
    if (kind !== 'month') return;
    await tx.runAsync('DELETE FROM sport_action WHERE review_id = ?', id);
    for (const a of built.actions) {
      await tx.runAsync(
        `INSERT INTO sport_action (id, review_id, topic, rule_json, check_json, start_day, end_day, attempt, outcome_json, checked_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`,
        a.id,
        id,
        a.topic,
        JSON.stringify(a.rule),
        JSON.stringify(a.check),
        a.start,
        a.end,
        a.attempt,
      );
    }
    await tx.runAsync('UPDATE sport_action SET outcome_json = NULL, checked_by = NULL WHERE checked_by = ?', id);
    for (const c of built.checked) {
      await tx.runAsync('UPDATE sport_action SET outcome_json = ?, checked_by = ? WHERE id = ?', JSON.stringify(c.outcome), id, c.id);
    }
  });
}
