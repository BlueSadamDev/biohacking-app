// Lecture des données utiles au programme (lot 7) : point de départ (étape 3), semaine et analyse d'une séance (étape 4).

import type { CorrectedSession } from '@/domain/activityCorrection';
import { addDays, dayKey, startOfWeek } from '@/domain/dates';
import { withoutDaily } from '@/domain/dailyWalk';
import { effectiveHrMax } from '@/domain/profile';
import { bestOneRm, programBaseline, type Baseline, type Plan, type PlanRecovery } from '@/domain/program';
import { proposeAdjustment, type Adjustment, type AdjustmentKind } from '@/domain/programAdjust';
import { programWeekView, type ProgramWeekInputs, type ProgramWeekView } from '@/domain/programWeek';
import { SETTINGS } from '@/domain/settings';
import { EXERCISES, type StrengthEntry } from '@/domain/strength';
import type { SportGroup } from '@/domain/sportRecovery';
import type { AddedSession } from '@/domain/programExtra';
import type { Rebalance, Replacement } from '@/domain/programReplace';
import { zoneMap, type WorkZone } from '@/domain/workZone';
import { sessionZones, type ZoneMinutes } from '@/domain/zones';

import { getUserSettings } from './appSettings';
import { loadRecentAlerts } from './alerts';
import { getDb, writeSql, writeTransaction } from './database';
import { loadExerciseHeartRate, loadExercises } from './healthData';
import { loadPeriods } from './periods';
import type { StoredProgram } from './program';
import { loadSessionEfforts } from './sessionEffort';
import { loadSportRecovery } from './sportRecovery';
import { loadStrengthEntries } from './strength';
import { loadZoneAnswers } from './workZones';

const DAY_MS = 86_400_000;
/** « Plus longue course des 2 derniers mois ». */
const BASELINE_DAYS = 61;

const msOf = (day: string): number => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
};

export async function loadBaseline(now = new Date()): Promise<Baseline> {
  const today = dayKey(now);
  const since = addDays(today, -SETTINGS.strength.stagnationDays);
  const [sessions, periods, recovery, strength] = await Promise.all([
    loadExercises(now.getTime() - BASELINE_DAYS * DAY_MS),
    loadPeriods(),
    loadPlanRecovery(now).catch(() => ({})),
    loadStrengthEntries(since),
  ]);
  const oneRm = Object.fromEntries(EXERCISES.flatMap((e) => {
    const best = bestOneRm(strength, e, since, today);
    return best > 0 ? [[e, best]] : [];
  }));
  return { ...programBaseline(withoutDaily(sessions), periods, today), recovery, oneRm };
}

/** Ma récupération par sport (F13), seulement quand elle est connue. */
async function loadPlanRecovery(now: Date): Promise<PlanRecovery> {
  const list = await loadSportRecovery(now, { byZone: false });
  const daysAfter = (sport: SportGroup) => {
    const found = list.find((r) => r.sport === sport);
    return found?.status === 'ready' ? (found.days ?? SETTINGS.analyses.sportRecovery.maxDays) : undefined;
  };
  const legs = daysAfter('strength');
  const hike = daysAfter('hike');
  const run = daysAfter('run');
  return { ...(legs !== undefined && { legs, strength: legs }), ...(run !== undefined && { intensity: run, longRun: run }), ...(hike !== undefined && { climb: hike, long: hike }) };
}

export async function loadPlanSessions(plan: Plan): Promise<CorrectedSession[]> {
  return withoutDaily(await loadExercises(msOf(plan.start)));
}

export const loadPlanStrength = (plan: Plan): Promise<StrengthEntry[]> => loadStrengthEntries(plan.start);

/** Mes rattachements pour ce programme. */
async function loadLinks(programId: string): Promise<Map<string, string | null>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ session_id: string; planned_id: string | null }>(
    'SELECT session_id, planned_id FROM program_link WHERE program_id = ?',
    programId,
  );
  return new Map(rows.map((r) => [r.session_id, r.planned_id]));
}

/** Mes déplacements de séances pour ce programme. */
async function loadMoves(programId: string): Promise<Map<string, string>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ planned_id: string; day: string }>('SELECT planned_id, day FROM program_move WHERE program_id = ?', programId);
  return new Map(rows.map((r) => [r.planned_id, r.day]));
}

/** Déplace une séance, ou en échange deux : les deux jours sont écrits ensemble. */
export async function saveMoves(programId: string, moves: readonly (readonly [string, string])[], now = Date.now()): Promise<void> {
  await writeTransaction(async (tx) => {
    for (const [plannedId, day] of moves) {
      await tx.runAsync('INSERT OR REPLACE INTO program_move (program_id, planned_id, day, saved_ms) VALUES (?, ?, ?, ?)', programId, plannedId, day, now);
    }
  });
}

/** Mes séances remplacées pour ce programme. */
async function loadReplacements(programId: string): Promise<Map<string, Replacement>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    planned_id: string;
    exercise_type: number;
    intense: number;
    zone: WorkZone | null;
    rebalance_day: string | null;
    rebalance_target: string | null;
  }>('SELECT planned_id, exercise_type, intense, zone, rebalance_day, rebalance_target FROM program_replacement WHERE program_id = ?', programId);
  return new Map(
    rows.map((r) => {
      const rebalance = r.rebalance_day ? { day: r.rebalance_day } : r.rebalance_target ? { target: r.rebalance_target } : undefined;
      return [r.planned_id, { type: r.exercise_type, intense: r.intense === 1, ...(r.zone && { zone: r.zone }), ...(rebalance && { rebalance }) }];
    }),
  );
}

/** null : revenir à la séance prévue. */
export async function saveReplacement(programId: string, plannedId: string, replacement: Replacement | null, now = Date.now()): Promise<void> {
  if (!replacement) {
    await writeSql('DELETE FROM program_replacement WHERE program_id = ? AND planned_id = ?', programId, plannedId);
    return;
  }
  await writeSql(
    // Un nouveau choix efface le rééquilibrage précédent.
    'INSERT OR REPLACE INTO program_replacement (program_id, planned_id, exercise_type, intense, zone, saved_ms) VALUES (?, ?, ?, ?, ?, ?)',
    programId,
    plannedId,
    replacement.type,
    replacement.intense ? 1 : 0,
    replacement.zone ?? null,
    now,
  );
}

export async function saveRebalance(programId: string, plannedId: string, rebalance: Rebalance): Promise<void> {
  await writeSql(
    'UPDATE program_replacement SET rebalance_day = ?, rebalance_target = ? WHERE program_id = ? AND planned_id = ?',
    'day' in rebalance ? rebalance.day : null,
    'target' in rebalance ? rebalance.target : null,
    programId,
    plannedId,
  );
}

/** Séances que j'ai ajoutées à ce programme (lot 12). */
async function loadAdded(programId: string): Promise<AddedSession[]> {
  const db = await getDb();
  return db.getAllAsync<AddedSession>(
    'SELECT id, day, exercise_type AS type, minutes, intense FROM program_extra WHERE program_id = ?',
    programId,
  ).then((rows) => rows.map((r) => ({ ...r, intense: !!r.intense })));
}

export async function saveAdded(programId: string, session: Omit<AddedSession, 'id'>, now = Date.now()): Promise<void> {
  await writeSql(
    'INSERT INTO program_extra (id, program_id, day, exercise_type, minutes, intense, saved_ms) VALUES (?, ?, ?, ?, ?, ?, ?)',
    `${programId}-${now}`,
    programId,
    session.day,
    session.type,
    session.minutes,
    session.intense ? 1 : 0,
    now,
  );
}

export async function removeAdded(id: string): Promise<void> {
  await writeSql('DELETE FROM program_extra WHERE id = ?', id);
}

/** Ajustement proposé aujourd'hui, recalculé à chaque lecture ; null s'il n'y a rien à changer. */
export async function loadAdjustment(program: StoredProgram, loaded: { view: ProgramWeekView; inputs: ProgramWeekInputs }, today: string): Promise<Adjustment | null> {
  const db = await getDb();
  const [alerts, rows] = await Promise.all([
    loadRecentAlerts(addDays(today, -SETTINGS.programAdjust.alertDays)),
    db.getAllAsync<{ week: string; kind: AdjustmentKind; applied: number }>('SELECT week, kind, applied FROM program_adjustment WHERE program_id = ?', program.id),
  ]);
  const { activities, periods, strength } = loaded.inputs;
  const log = rows.map((r) => ({ week: r.week, kind: r.kind, applied: r.applied === 1 }));
  return proposeAdjustment({ plan: program.plan, answers: program.answers, view: loaded.view, activities, periods, alerts, log, strength }, today);
}

/** `undefined` : laisser Aube choisir ; null : aucune séance prévue. */
export async function saveLink(programId: string, sessionId: string, plannedId: string | null | undefined, now = Date.now()): Promise<void> {
  if (plannedId === undefined) {
    await writeSql('DELETE FROM program_link WHERE session_id = ?', sessionId);
    return;
  }
  await writeSql(
    'INSERT OR REPLACE INTO program_link (session_id, program_id, planned_id, saved_ms) VALUES (?, ?, ?, ?)',
    sessionId,
    programId,
    plannedId,
    now,
  );
}

/** Semaine du programme qui contient `day` ; la première avant le départ ; null après la fin. */
export async function loadProgramWeek(
  program: Pick<StoredProgram, 'id' | 'plan' | 'answers'>,
  day: string,
  now = new Date(),
): Promise<{ view: ProgramWeekView; inputs: ProgramWeekInputs } | null> {
  const { plan, answers } = program;
  const shown = day < plan.start ? plan.start : day;
  const weekMs = msOf(startOfWeek(shown));
  const [activities, samples, periods, links, moves, efforts, strength, user, zoneAnswers, replacements, added] = await Promise.all([
    loadPlanSessions(plan),
    loadExerciseHeartRate(weekMs),
    loadPeriods(),
    loadLinks(program.id),
    loadMoves(program.id),
    loadSessionEfforts(weekMs),
    loadStrengthEntries(plan.start),
    getUserSettings(),
    loadZoneAnswers(),
    loadReplacements(program.id),
    loadAdded(program.id),
  ]);
  const hrMax = effectiveHrMax(user, now)?.bpm ?? null;
  const zones = new Map<string, ZoneMinutes>();
  for (const s of activities) {
    if (hrMax === null || s.start < weekMs || s.start >= weekMs + 8 * DAY_MS) continue;
    const z = sessionZones(s, samples, hrMax);
    if (z) zones.set(s.id, z);
  }
  const rated = new Map([...efforts.values()].flatMap((e) => (e.rpe === null ? [] : [[e.sessionId, e.rpe] as const])));
  const inputs: ProgramWeekInputs = { activities, periods, links, moves, strength, zones, efforts: rated, workZones: zoneMap(zoneAnswers), replacements, added };
  const view = programWeekView(plan, answers, inputs, shown, dayKey(now));
  return view && { view, inputs };
}
