// Séance ajoutée à la semaine (lot 12, F19). Calculs purs. Elle ne change ni le verdict ni les cibles : une
// activité du même type, le même jour, la fait passer à « Faite » et reste comptée comme une séance en plus.

import { addDays, dayKey, daysBetween } from './dates';
import { isEasyKind, type SessionKind } from './program';
import { SETTINGS, type Settings } from './settings';

export type AddedSession = { id: string; day: string; type: number; minutes: number; intense: boolean };
export type AddedState<A> = AddedSession & { activity: A | null };

type Activity = { id: string; start: number; exerciseType: number };

/** Chaque séance ajoutée prend au plus une activité libre du même type, le même jour. */
export function claimAdded<A extends Activity>(added: readonly AddedSession[], free: readonly A[]): AddedState<A>[] {
  const taken = new Set<string>();
  return [...added]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((x) => {
      const activity = free.find((s) => !taken.has(s.id) && s.exerciseType === x.type && dayKey(s.start) === x.day) ?? null;
      if (activity) taken.add(activity.id);
      return { ...x, activity };
    });
}

/** Jours proposés : d'aujourd'hui à dimanche. */
export function addDaysChoices(monday: string, today: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((d) => d >= today);
}

type Planned = { day: string; kind: SessionKind; minutes: number; movedAway?: boolean; replacement?: { intense: boolean } };
type Extra = { minutes: number; endurance: boolean; hard: boolean };

/**
 * À signaler avant d'ajouter (jamais une interdiction) : une séance intense collée à une séance exigeante,
 * ou plus d'un quart du temps d'endurance en intense.
 */
export function addedWarning(
  sessions: readonly Planned[],
  extras: readonly Extra[],
  draft: Omit<AddedSession, 'id'>,
  settings: Settings = SETTINGS,
): 'hard-in-a-row' | 'too-intense' | null {
  if (!draft.intense) return null;
  const demanding = (s: Planned) => !s.movedAway && (s.replacement ? s.replacement.intense : !isEasyKind(s.kind));
  if (sessions.some((s) => demanding(s) && Math.abs(daysBetween(s.day, draft.day)) <= 1)) return 'hard-in-a-row';
  const { full, partial } = settings.programWeek.goals.endurance;
  if (!full.includes(draft.type) && !partial.includes(draft.type)) return null;
  const planned = sessions
    .filter((s) => !s.movedAway && s.kind !== 'legs' && s.kind !== 'strength')
    .map((s) => ({ minutes: s.minutes, hard: s.replacement ? s.replacement.intense : s.kind === 'intensity' }));
  const all = [...planned, ...extras.filter((x) => x.endurance), { minutes: draft.minutes, hard: true }];
  const total = all.reduce((sum, x) => sum + x.minutes, 0);
  const hard = all.reduce((sum, x) => sum + (x.hard ? x.minutes : 0), 0);
  return total > 0 && hard / total > settings.programReplace.maxHardShare ? 'too-intense' : null;
}
