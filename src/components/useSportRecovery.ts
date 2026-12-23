// Récupération par sport pour Découvertes, Tendances et « Analyses en préparation ». null : pas encore lue
// (ou illisible : la carte ne s'affiche pas).

import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { loadSportRecovery } from '@/db/sportRecovery';
import type { SportRecovery } from '@/domain/sportRecovery';

import { useHealthData } from './useHealthData';

export function useSportRecovery() {
  const { nights } = useHealthData();
  const [sports, setSports] = useState<SportRecovery[] | null>(null);
  const refresh = useCallback(() => {
    loadSportRecovery()
      .then(setSports)
      .catch(() => setSports(null));
  }, []);
  useFocusEffect(refresh);
  useEffect(refresh, [nights, refresh]);
  return {
    ready: (sports ?? []).flatMap((s) => (s.status === 'ready' ? [s] : [])),
    waiting: (sports ?? []).flatMap((s) => (s.status === 'waiting' ? [s] : [])),
  };
}
