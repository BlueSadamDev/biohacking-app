// Heures de lever choisies, partagées par Réglages > Mes cibles et « Ta nuit » : chaque changement
// reprogramme le récap et le rappel du coucher, puis relit l'affichage.

import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import { scheduleMorningNotifications } from '@/background/morningNotification';
import { loadWakePlan, saveDateWake, saveWeekWake } from '@/db/wakePlan';
import { WAKE_SETTING } from '@/domain/texts/sleepPrep';
import type { WakePlan } from '@/domain/wakePlan';

import { reloadFromDb } from './useHealthData';

export function useWakePlan() {
  const [plan, setPlan] = useState<WakePlan | null>(null);
  const reload = useCallback(() => {
    loadWakePlan()
      .then(setPlan)
      .catch(() => setPlan(null));
  }, []);
  useFocusEffect(reload);

  async function apply(write: () => Promise<void>, next: WakePlan) {
    setPlan(next);
    try {
      await write();
    } catch {
      Alert.alert(WAKE_SETTING.saveFailed);
      reload();
      return;
    }
    await scheduleMorningNotifications().catch(() => undefined);
    reloadFromDb().catch(() => undefined);
  }

  const set = <K extends string | number>(map: Readonly<Record<K, number>>, key: K, value: number | null) => {
    const next = { ...map } as Record<K, number>;
    if (value === null) delete next[key];
    else next[key] = value;
    return next;
  };

  return {
    plan,
    setWeek: (weekday: number, minutes: number | null) =>
      plan && apply(() => saveWeekWake(weekday, minutes), { ...plan, week: set<number>(plan.week, weekday, minutes) }),
    setDate: (date: string, minutes: number | null) =>
      plan && apply(() => saveDateWake(date, minutes), { ...plan, dates: set<string>(plan.dates, date, minutes) }),
  };
}
