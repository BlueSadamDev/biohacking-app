// « Ton effort » (refonte, étape 2) : la cible d'effort du jour et la charge de la semaine, ouvertes depuis le plan
// du jour. À ne pas confondre avec src/app/effort.tsx (note d'effort d'une séance).

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { EffortTargetCard } from '@/components/EffortTargetCard';
import { LoadCard } from '@/components/LoadCard';
import { NextDaysCard } from '@/components/NextDaysCard';
import { BackHeader, Screen } from '@/components/Screen';
import { useHealthData } from '@/components/useHealthData';
import { loadNextDays } from '@/db/nextDaysData';
import type { NextDays } from '@/domain/nextDays';
import { EFFORT_TARGET } from '@/domain/texts/effortTarget';

export default function EffortDetailScreen() {
  const router = useRouter();
  const { effortTarget, load, syncing, reload } = useHealthData();
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  // Les prochains jours (lot 11) : relus quand la charge change (synchro). Absente en cas d'échec.
  const [next, setNext] = useState<NextDays | null>(null);
  useEffect(() => {
    let active = true;
    loadNextDays()
      .then((n) => active && setNext(n))
      .catch(() => active && setNext(null));
    return () => {
      active = false;
    };
  }, [load]);
  return (
    <Screen bottomInset syncing={syncing}>
      <BackHeader title={EFFORT_TARGET.screenTitle} onBack={() => router.back()} />
      <EffortTargetCard target={effortTarget} updating={syncing} />
      <LoadCard load={load} updating={syncing} />
      {next && <NextDaysCard days={next} />}
    </Screen>
  );
}
