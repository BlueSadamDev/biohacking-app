// Notification « Cible d'effort du jour atteinte » (F12 point 2 bis) : vérifiée après chaque synchro, avec la
// même cible que l'accueil. Désactivable dans Réglages > Notifications. Aucune valeur de santé dans le texte.

import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';

import { getEffortReachedDate, getUserSettings, setEffortReachedDate } from '@/db/appSettings';
import { loadNights } from '@/db/healthData';
import { loadLoadInputs } from '@/db/loadData';
import { loadPeriods } from '@/db/periods';
import { isQuietTime } from '@/domain/alerts';
import { dayKey } from '@/domain/dates';
import { shouldNotifyEffortReached } from '@/domain/effortReached';
import { buildEffortTarget } from '@/domain/effortTarget';
import { notificationId } from '@/domain/notificationIds';
import { buildRecap } from '@/domain/recap';
import { SETTINGS } from '@/domain/settings';
import { EFFORT_REACHED } from '@/domain/texts/effortTarget';

import { getNotificationPermission } from './morningNotification';

const CHANNEL_ID = 'rappels';

export async function runEffortReachedReminder(now: Date = new Date()): Promise<void> {
  const [user, last] = await Promise.all([getUserSettings(), getEffortReachedDate()]);
  const today = dayKey(now);
  if (!user.effortReachedEnabled || last === today) return;
  const [nights, periods] = await Promise.all([loadNights(), loadPeriods()]);
  const target = buildEffortTarget(await loadLoadInputs(nights, today, now), buildRecap(nights, today, SETTINGS, periods));
  const quiet = isQuietTime({ hour: now.getHours(), minute: now.getMinutes() }, user.quietStart, user.quietEnd);
  if (!shouldNotifyEffortReached(target, last, today, quiet)) return;
  if ((await getNotificationPermission()) !== 'granted') return;

  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Rappels de saisie',
    importance: AndroidImportance.DEFAULT,
    lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
  });
  await Notifications.scheduleNotificationAsync({
    identifier: notificationId('effort-reached', today),
    content: { title: EFFORT_REACHED.title, body: EFFORT_REACHED.body, data: { url: '/detail/effort' } },
    trigger: { channelId: CHANNEL_ID },
  });
  await setEffortReachedDate(today);
}
