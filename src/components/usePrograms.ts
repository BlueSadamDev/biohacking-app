// Programmes, semaine en cours et marches qui valident les étapes (lot 7) : relus à chaque retour sur l'écran.

import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { loadPrograms, type Programs } from '@/db/program';
import { loadAdjustment, loadPlanSessions, loadPlanStrength, loadProgramWeek } from '@/db/programData';
import type { CorrectedSession } from '@/domain/activityCorrection';
import { dayKey } from '@/domain/dates';
import { loadSwapOffer } from '@/db/swapData';
import type { Adjustment } from '@/domain/programAdjust';
import type { SwapOffer } from '@/domain/programSwap';
import type { StrengthEntry } from '@/domain/strength';
import type { ProgramWeekView } from '@/domain/programWeek';

export type ProgramsView = Programs & { today: string; sessions: CorrectedSession[]; strength: StrengthEntry[]; week: ProgramWeekView | null; adjustment: Adjustment | null; swap: SwapOffer | null };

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
      let strength: StrengthEntry[] = [];
      let week: ProgramWeekView | null = null;
      let adjustment: Adjustment | null = null;
      let swap: SwapOffer | null = null;
      if (id) {
        const shown = [programs.active, ...programs.past].find((p) => p?.id === id);
        if (shown) [sessions, strength] = await Promise.all([loadPlanSessions(shown.plan), loadPlanStrength(shown.plan)]);
      } else if (programs.active) {
        const loaded = await loadProgramWeek(programs.active, today);
        week = loaded?.view ?? null;
        // Une proposition illisible ne doit pas cacher la semaine.
        adjustment = loaded ? await loadAdjustment(programs.active, loaded, today).catch(() => null) : null;
        swap = week ? await loadSwapOffer(programs.active, week, today).catch(() => null) : null;
        sessions = loaded ? [...loaded.inputs.activities] : await loadPlanSessions(programs.active.plan);
        strength = loaded ? [...loaded.inputs.strength] : [];
      }
      if (!current) return;
      setView({ ...programs, today, sessions, strength, week, adjustment, swap });
      setError(false);
    })().catch(() => current && setError(true));
    return () => {
      current = false;
    };
  }, [id]);
  useFocusEffect(refresh);
  return { view, error, refresh };
}
