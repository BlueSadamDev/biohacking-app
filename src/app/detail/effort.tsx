// « Ton effort » (refonte, étape 2) : la cible d'effort du jour et la charge de la semaine, ouvertes depuis le plan
// du jour. À ne pas confondre avec src/app/effort.tsx (note d'effort d'une séance).

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';

import { EffortTargetCard } from '@/components/EffortTargetCard';
import { LoadCard } from '@/components/LoadCard';
import { BackHeader, Screen } from '@/components/Screen';
import { useHealthData } from '@/components/useHealthData';
import { EFFORT_TARGET } from '@/domain/texts/effortTarget';

export default function EffortDetailScreen() {
  const router = useRouter();
  const { effortTarget, load, syncing, reload } = useHealthData();
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  return (
    <Screen bottomInset syncing={syncing}>
      <BackHeader title={EFFORT_TARGET.screenTitle} onBack={() => router.back()} />
      <EffortTargetCard target={effortTarget} updating={syncing} />
      <LoadCard load={load} updating={syncing} />
    </Screen>
  );
}
