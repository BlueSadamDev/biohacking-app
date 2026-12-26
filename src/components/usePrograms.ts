// Programmes, semaine en cours et marches qui valident les étapes (lot 7) : relus à chaque retour sur l'écran.

import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { loadPrograms, type Programs } from '@/db/program';
import { loadPlanSessions, loadProgramWeek } from '@/db/programData';
import type { CorrectedSession } from '@/domain/activityCorrection';
import { dayKey } from '@/domain/dates';
import type { ProgramWeekView } from '@/domain/programWeek';

export type ProgramsView = Programs & { today: string; sessions: CorrectedSession[]; week: ProgramWeekView | null };

/** `id` : un programme précis (rétroplanning) ; sans `id` : le programme actif et sa semaine. */
export function usePrograms(id?: string) {
  const [view, setView] = useState<ProgramsView | null>(null);
  const [error, setError] = useState(false);
  const refresh = useCallback(() => {
    let current = true;
    (async () => {
      const today = dayKey(new Date());
      const programs = await loadPrograms(today);
      let sessions: CorrectedSession[] = [];
      let week: ProgramWeekView | null = null;
      if (id) {
        const shown = [programs.active, ...programs.past].find((p) => p?.id === id);
        if (shown) sessions = await loadPlanSessions(shown.plan);
      } else if (programs.active) {
        const loaded = await loadProgramWeek(programs.active, today);
        week = loaded?.view ?? null;
        sessions = loaded ? [...loaded.inputs.activities] : await loadPlanSessions(programs.active.plan);
      }
      if (!current) return;
      setView({ ...programs, today, sessions, week });
      setError(false);
    })().catch(() => current && setError(true));
    return () => {
      current = false;
    };
  }, [id]);
  useFocusEffect(refresh);
  return { view, error, refresh };
}
