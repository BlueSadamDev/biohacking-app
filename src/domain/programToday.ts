// Ce que le programme prévoit un jour donné (lot 12, F19) : charges à pré-remplir dans « Ta séance » et ligne
// du récap du matin. Calculs purs.

import type { SessionKind } from './program';
import type { Exercise, StrengthSet } from './strength';

export type PlannedLift = { sets: number; reps: number; kg: number | null };

type Planned = {
  day: string;
  kind: SessionKind;
  minutes: number;
  exercise?: Exercise;
  sets?: PlannedLift;
  activity: { id: string } | null;
  movedAway?: boolean;
  replacement?: { type: number };
};

/** Exercices et séries prévus pour ma séance du jour `day` (ou déjà rattachée à `sessionId`). */
export function plannedLifts(sessions: readonly Planned[], day: string, sessionId: string | null): Partial<Record<Exercise, PlannedLift>> {
  const result: Partial<Record<Exercise, PlannedLift>> = {};
  for (const s of sessions) {
    if (!s.exercise || !s.sets || s.movedAway || s.replacement) continue;
    const mine = s.activity ? s.activity.id === sessionId : s.day === day;
    if (mine) result[s.exercise] ??= s.sets;
  }
  return result;
}

/** Séries à remplir ; sans charge prévue, `fallbackKg` (la dernière charge connue). */
export function liftSets(lift: PlannedLift, fallbackKg: number): StrengthSet[] {
  return Array.from({ length: lift.sets }, () => ({ loadKg: lift.kg || fallbackKg, reps: lift.reps }));
}

export type TodayItem = { kind: SessionKind; minutes: number } | { type: number; minutes: number };

/** Séances prévues ou ajoutées ce jour-là, pas encore faites. */
export function todayPlan(
  sessions: readonly Planned[],
  added: readonly { day: string; type: number; minutes: number; activity: unknown }[],
  day: string,
): TodayItem[] {
  return [
    ...sessions
      .filter((s) => s.day === day && !s.activity && !s.movedAway)
      .map((s) => (s.replacement ? { type: s.replacement.type, minutes: s.minutes } : { kind: s.kind, minutes: s.minutes })),
    ...added.filter((x) => x.day === day && !x.activity).map((x) => ({ type: x.type, minutes: x.minutes })),
  ];
}
