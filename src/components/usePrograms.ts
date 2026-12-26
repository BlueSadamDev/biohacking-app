// Programmes et marches qui valident les étapes (lot 7, étape 3) : relus à chaque retour sur l'écran.

import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { loadPrograms, type Programs } from '@/db/program';
import { loadPlanSessions } from '@/db/programData';
import type { CorrectedSession } from '@/domain/activityCorrection';
import { dayKey } from '@/domain/dates';

export type ProgramsView = Programs & { today: string; sessions: CorrectedSession[] };

export function usePrograms(id?: string) {
  const [view, setView] = useState<ProgramsView | null>(null);
  const [error, setError] = useState(false);
  const refresh = useCallback(() => {
    let current = true;
    (async () => {
      const today = dayKey(new Date());
      const programs = await loadPrograms(today);
      const shown = id ? [programs.active, ...programs.past].find((p) => p?.id === id) : programs.active;
      const sessions = shown ? await loadPlanSessions(shown.plan) : [];
      if (!current) return;
      setView({ ...programs, today, sessions });
      setError(false);
    })().catch(() => current && setError(true));
    return () => {
      current = false;
    };
  }, [id]);
  useFocusEffect(refresh);
  return { view, error, refresh };
}
