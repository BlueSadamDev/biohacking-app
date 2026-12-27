// Bilans du coach (table `coach_review`, lot 5b ; avant : `coach_weekly`, gardée telle quelle en lecture
// seule). Un bilan du dimanche par semaine (« week », la référence) et au plus un bilan à la demande par
// semaine (« on-demand », provisoire : une relance remplace la précédente). Enregistrés seulement sur le
// téléphone ; inclus dans l'export CSV et dans l'effacement des données.

import { reviewId, reviewWeek } from '@/domain/reviewHistory';
import type { SportWeek } from '@/domain/sportWeek';
import type { WeeklyReview } from '@/domain/weeklyReview';

import { getDb, writeSql } from './database';

type Row = {
  id: string;
  kind: string;
  period_start: string;
  period_end: string;
  week_start: string;
  synthesis: string;
  actions_json: string;
  worked_json: string;
  stuck_json: string;
  facts_json: string;
  source: string;
  created_ms: number;
  sport_json: string | null;
  story_json: string | null;
};

const storyOf = (json: string | null): Pick<WeeklyReview, 'headline' | 'remark'> => {
  try {
    return json ? JSON.parse(json) : {};
  } catch {
    return {};
  }
};

const sportOf = (json: string | null): SportWeek | null => {
  try {
    return json ? JSON.parse(json) : null;
  } catch {
    return null;
  }
};

const list = (json: string): string[] => {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

function fromRow(r: Row): WeeklyReview {
  return {
    weekStart: r.period_start,
    weekEnd: r.period_end,
    synthesis: r.synthesis,
    actions: list(r.actions_json),
    worked: list(r.worked_json),
    stuck: list(r.stuck_json),
    facts: list(r.facts_json),
    source: r.source === 'model' ? 'model' : 'app',
    createdMs: r.created_ms,
    kind: r.kind === 'on-demand' ? 'on-demand' : 'week',
    sport: sportOf(r.sport_json),
    ...storyOf(r.story_json),
  };
}

/** Enregistre un bilan ; remplace le bilan du même type de la même semaine. */
export async function saveWeeklyReview(r: WeeklyReview): Promise<void> {
  await writeSql(
    `INSERT OR REPLACE INTO coach_review
      (id, kind, period_start, period_end, week_start, synthesis, actions_json, worked_json, stuck_json, facts_json, source, created_ms, sport_json, story_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    reviewId(r),
    r.kind ?? 'week',
    r.weekStart,
    r.weekEnd,
    reviewWeek(r),
    r.synthesis,
    JSON.stringify(r.actions),
    JSON.stringify(r.worked),
    JSON.stringify(r.stuck),
    JSON.stringify(r.facts),
    r.source,
    r.createdMs,
    r.sport ? JSON.stringify(r.sport) : null,
    r.headline ? JSON.stringify({ headline: r.headline, remark: r.remark ?? null }) : null,
  );
}

/** Tous les bilans (du dimanche et à la demande), les plus récemment rédigés d'abord. */
export async function loadWeeklyReviews(): Promise<WeeklyReview[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM coach_review ORDER BY created_ms DESC');
  return rows.map(fromRow);
}

/** Un bilan par son identifiant (écran de lecture), ou null. */
export async function loadReview(id: string): Promise<WeeklyReview | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<Row>('SELECT * FROM coach_review WHERE id = ?', id);
  return row ? fromRow(row) : null;
}

/** Dernier bilan du dimanche (pour savoir si le bilan de la semaine est dû), ou null. */
export async function loadLatestWeekReview(): Promise<WeeklyReview | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<Row>("SELECT * FROM coach_review WHERE kind = 'week' ORDER BY week_start DESC LIMIT 1");
  return row ? fromRow(row) : null;
}

/** Bilan le plus récemment rédigé (carte du coach), ou null. */
export async function loadLatestWeeklyReview(): Promise<WeeklyReview | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<Row>('SELECT * FROM coach_review ORDER BY created_ms DESC LIMIT 1');
  return row ? fromRow(row) : null;
}

/** Fin de la dernière nuit et de la dernière séance en base (« de nouvelles données sont arrivées »). */
export async function latestDataEnds(): Promise<(number | null)[]> {
  const db = await getDb();
  const sleep = await db.getFirstAsync<{ t: number | null }>('SELECT MAX(end_ms) AS t FROM hc_sleep');
  const exercise = await db.getFirstAsync<{ t: number | null }>('SELECT MAX(end_ms) AS t FROM hc_exercise');
  return [sleep?.t ?? null, exercise?.t ?? null];
}
