// Ajustement des seuils d'alerte d'après les avis (lot 5c, étape 4) : propositions du jour et alertes
// déjà ajustées. Partagé par le sommaire des Réglages (signalement) et l'écran Notifications.

import { useCallback, useState } from 'react';

import { loadRatedAlerts } from '@/db/alerts';
import { getForcedTuningRule, loadTuningDecisions } from '@/db/alertTuning';
import {
  adjustedAlerts,
  forcedProposal,
  tuningProposals,
  type AdjustedAlert,
  type TunableRule,
  type TuningProposal,
} from '@/domain/alertTuning';
import { addDays, dayKey } from '@/domain/dates';
import { SETTINGS } from '@/domain/settings';

export type TuningView = {
  proposals: TuningProposal[];
  /** Alerte de la proposition forcée (APK de développement), ou null. */
  forced: TunableRule | null;
  adjusted: AdjustedAlert[];
};

/** Propositions d'ajustement du jour et alertes déjà ajustées. */
export async function loadTuningView(): Promise<TuningView> {
  const today = dayKey(new Date());
  const [rated, decisions, forcedRule] = await Promise.all([
    loadRatedAlerts(addDays(today, -(SETTINGS.alertTuning.windowDays - 1))),
    loadTuningDecisions(),
    __DEV__ ? getForcedTuningRule() : Promise.resolve(null),
  ]);
  const proposals = tuningProposals(rated, decisions, today);
  let forced: TunableRule | null = null;
  if (forcedRule && !proposals.some((p) => p.rule === forcedRule)) {
    const p = forcedProposal(forcedRule, rated, decisions, today);
    if (p) {
      proposals.unshift(p);
      forced = forcedRule;
    }
  }
  return { proposals, forced, adjusted: adjustedAlerts(decisions) };
}

export function useAlertTuning() {
  const [tuning, setTuning] = useState<TuningView | null>(null);
  const refreshTuning = useCallback(() => {
    loadTuningView()
      .then(setTuning)
      .catch(() => setTuning(null));
  }, []);
  return { tuning, refreshTuning };
}
