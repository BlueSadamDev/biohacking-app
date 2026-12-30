// Lecture des données de la carte « Les prochains jours » (lot 11).

import { dayKey } from '@/domain/dates';
import { buildNextDays, type NextDays, type UpcomingSession } from '@/domain/nextDays';
import { isTaggedDay } from '@/domain/periods';

import { loadNights } from './healthData';
import { loadLoadInputs } from './loadData';
import { loadPeriods } from './periods';
import { loadPrograms } from './program';
import { loadProgramWeek } from './programData';

export async function loadNextDays(now: Date = new Date()): Promise<NextDays> {
  const today = dayKey(now);
  const [nights, periods] = await Promise.all([loadNights(), loadPeriods()]);
  const input = await loadLoadInputs(nights, today, now);
  let upcoming: UpcomingSession[] = [];
  const { active } = await loadPrograms(today);
  if (active && today >= active.plan.start) {
    const loaded = await loadProgramWeek(active, today, now);
    upcoming = (loaded?.view.current.sessions ?? [])
      .filter((s) => !s.activity && !s.movedAway)
      .map((s) => ({ day: s.day, kind: s.kind, minutes: s.minutes, intense: s.replacement?.intense }));
    // Lot 12 : les séances ajoutées pas encore faites comptent aussi.
    for (const x of loaded?.view.current.added ?? []) {
      if (!x.activity) upcoming.push({ day: x.day, kind: 'endurance', minutes: x.minutes, intense: x.intense });
    }
  }
  return buildNextDays(input, upcoming, isTaggedDay(today, periods));
}
