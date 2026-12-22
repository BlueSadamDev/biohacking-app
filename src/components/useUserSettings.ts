// Lecture et enregistrement des réglages, partagés par les écrans des Réglages : chaque changement
// reprogramme ce qui en dépend (récap du matin, rappels, synchro d'affichage).

import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { runExperimentEngine } from '@/background/experimentEngine';
import { scheduleMorningNotifications } from '@/background/morningNotification';
import { getUserSettings, setUserSetting } from '@/db/appSettings';
import type { UserSettings } from '@/domain/profile';

import { reloadFromDb } from './useHealthData';

/**
 * `onSaved` : appelé après l'enregistrement et les reprogrammations, avec les nouveaux réglages.
 * `reload` relit la base (après une restauration ou un effacement).
 */
export function useUserSettings(onSaved?: (next: UserSettings, key: keyof UserSettings) => void) {
  const [user, setUser] = useState<UserSettings | null>(null);

  const reload = useCallback(() => {
    getUserSettings()
      .then(setUser)
      .catch(() => setUser(null));
  }, []);
  useFocusEffect(reload);

  async function save<K extends keyof UserSettings>(key: K, value: UserSettings[K]) {
    if (!user) return;
    const next = { ...user, [key]: value } as UserSettings;
    setUser(next);
    await setUserSetting(key, value);
    if (key === 'notificationTime') await scheduleMorningNotifications().catch(() => undefined);
    // Lot 6 : sommeil visé et rappel du coucher changent l'heure conseillée ; le rappel est reprogrammé.
    if (key === 'sleepNeedMinutes' || key === 'bedtimeReminderEnabled') {
      await scheduleMorningNotifications().catch(() => undefined);
      reloadFromDb().catch(() => undefined);
    }
    // Lot 5e : le rappel d'expérience suit l'interrupteur et les heures de silence.
    if (key === 'experimentReminderEnabled' || key === 'quietStart' || key === 'quietEnd') {
      await runExperimentEngine().catch(() => undefined);
    }
    // Ville du soleil.
    if (key === 'cityId') reloadFromDb().catch(() => undefined);
    onSaved?.(next, key);
  }

  return { user, save, reload };
}
