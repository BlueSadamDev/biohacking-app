// Lecture des expériences pour les écrans Mes expériences et Expérience (lot 5e) : toutes les expériences, et
// pour celle en cours, l'avancement (calendrier, comptages). Jamais l'effet pendant l'expérience.

import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import { runExperimentEngine } from '@/background/experimentEngine';
import { loadExperimentData, type ExperimentData } from '@/db/experimentData';
import { loadExperiments, stopExperiment } from '@/db/experiments';
import { dayKey } from '@/domain/dates';
import { experimentProgress, type Experiment, type Progress } from '@/domain/experiments';
import { runningExperiment } from '@/domain/experimentView';
import { EXPERIMENTS } from '@/domain/texts/experiments';
import { plainText } from '@/domain/texts/markup';

export type ExperimentsState = {
  experiments: Experiment[];
  /** Expérience en cours avec son avancement ; null : aucune. */
  running: { experiment: Experiment; progress: Progress; data: ExperimentData } | null;
  today: string;
};

export function useExperiments(): { state: ExperimentsState | 'error' | null; reload: () => Promise<void> } {
  const [state, setState] = useState<ExperimentsState | 'error' | null>(null);

  const reload = useCallback(async () => {
    try {
      const today = dayKey(new Date());
      const experiments = await loadExperiments();
      const experiment = runningExperiment(experiments);
      let running: ExperimentsState['running'] = null;
      if (experiment) {
        const data = await loadExperimentData(experiment, today);
        running = { experiment, progress: experimentProgress(experiment, data), data };
      }
      setState({ experiments, running, today });
    } catch {
      setState('error');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  return { state, reload };
}

/** Demande confirmation, puis arrête l'expérience (les jours notés sont gardés). */
export function confirmStop(experiment: Experiment, today: string, onDone: () => Promise<void>, setBusy: (b: boolean) => void) {
  Alert.alert(EXPERIMENTS.stopTitle, EXPERIMENTS.stopBody, [
    { text: EXPERIMENTS.cancel, style: 'cancel' },
    {
      text: EXPERIMENTS.stopConfirm,
      style: 'destructive',
      onPress: async () => {
        setBusy(true);
        try {
          await stopExperiment(experiment.id, today);
          // Plus de rappel programmé pour cette expérience.
          await runExperimentEngine().catch(() => undefined);
          await onDone();
        } catch {
          Alert.alert(plainText(EXPERIMENTS.stopFailed));
        } finally {
          setBusy(false);
        }
      },
    },
  ]);
}
