// Expérience proposée (lot 6b, étape 1), partagée par Mes expériences, Tendances et Découvertes. `links` :
// les liens observés déjà calculés par l'écran (null : pas encore arrivés).

import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { loadLatestAnalysisRun } from '@/db/analyses';
import { loadExperimentSkips, loadExperiments } from '@/db/experiments';
import { loadPeriods } from '@/db/periods';
import type { Link } from '@/domain/correlations';
import { dayKey } from '@/domain/dates';
import { proposeExperiment, type Proposal } from '@/domain/proposal';

export function useProposal(links: readonly Link[] | null): { proposal: Proposal | null; reload: () => Promise<void> } {
  const [proposal, setProposal] = useState<Proposal | null>(null);

  const reload = useCallback(async () => {
    if (links === null) return;
    try {
      const [run, experiments, skips, periods] = await Promise.all([
        loadLatestAnalysisRun(),
        loadExperiments(),
        loadExperimentSkips(),
        loadPeriods(),
      ]);
      setProposal(proposeExperiment({ results: run?.results ?? [], links, experiments, skips, periods, today: dayKey(new Date()) }));
    } catch {
      setProposal(null); // pas de carte plutôt qu'une proposition douteuse
    }
  }, [links]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  return { proposal, reload };
}
