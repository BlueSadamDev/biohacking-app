// Séance du jour selon ma forme (lot 12, F19). Calculs purs : une proposition, rien n'est changé sans accord.

import { addDays, daysBetween } from './dates';
import { isEasyKind, type Plan } from './program';
import { layoutOf, type PlannedState, type WeekState } from './programWeek';
import type { Zone } from './recommendation';
import { SETTINGS, type Settings } from './settings';
import { isLegExercise } from './strength';

export type SwapOffer = {
  session: PlannedState;
  /** Jour proposé, avec la séance douce qui viendrait aujourd'hui ; null : aucun jour possible. */
  target: { day: string; easy: PlannedState | null } | null;
};

export type SwapContext = {
  today: string;
  /** État de la nuit (anneau du matin). */
  night: Zone;
  paused: boolean;
  /** J'ai déjà répondu aujourd'hui. */
  answered: boolean;
  /** Une gêne forte a sa propre carte. */
  strongPain: boolean;
};

const demanding = (s: PlannedState) => !s.movedAway && (s.replacement ? s.replacement.intense : !isEasyKind(s.kind));
const heavyLegs = (s: PlannedState) => !s.replacement && (s.kind === 'legs' || (s.kind === 'strength' && !!s.exercise && isLegExercise(s.exercise)));

export function swapOffer(plan: Plan, state: WeekState, context: SwapContext, settings: Settings = SETTINGS): SwapOffer | null {
  const { today } = context;
  if (context.night !== 'low' || context.paused || context.answered || context.strongPain) return null;
  const session = state.sessions.find((s) => s.day === today && !s.activity && demanding(s));
  if (!session) return null;
  // Sorties en relief et étapes à pied : jamais déplacées, seulement le conseil.
  if (session.fixed !== null) return { session, target: null };

  const added = state.added ?? [];
  const planned = state.sessions.filter((s) => !s.movedAway);
  const free = layoutOf(plan, state.week.monday).weekdays.map((d) => addDays(state.week.monday, (d + 6) % 7));
  const allowed = (day: string, easy: PlannedState | null) => {
    const others = planned.filter((s) => s.id !== session.id && s.id !== easy?.id);
    // Jamais deux séances exigeantes de suite.
    if (others.some((s) => demanding(s) && Math.abs(daysBetween(s.day, day)) <= 1)) return false;
    if (added.some((x) => x.intense && Math.abs(daysBetween(x.day, day)) <= 1)) return false;
    // Ni force des jambes la veille de la sortie longue.
    if (heavyLegs(session) && others.some((s) => s.kind === 'long' && daysBetween(day, s.day) === 1)) return false;
    return !(session.kind === 'long' && others.some((s) => heavyLegs(s) && daysBetween(s.day, day) === 1));
  };

  for (let day = addDays(today, 1); day <= addDays(state.week.monday, 6); day = addDays(day, 1)) {
    const there = planned.filter((s) => s.day === day);
    const busy = added.some((x) => x.day === day);
    if (there.length === 0) {
      if (!busy && free.includes(day) && allowed(day, null)) return { session, target: { day, easy: null } };
      continue;
    }
    const [easy] = there;
    if (there.length > 1 || busy || demanding(easy) || easy.activity || easy.replacement) continue;
    if (allowed(day, easy)) return { session, target: { day, easy } };
  }
  return { session, target: null };
}
