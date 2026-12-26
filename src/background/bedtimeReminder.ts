// Rappel du coucher (lot 6, étape 1 ; F12 point 2) : notification locale 30 min avant l'heure de coucher
// conseillée de ce soir, avec son propre identifiant (`bedtime:<date>`). Lancé après chaque synchro, après
// un changement de période et de réglage (par scheduleMorningNotifications, que tous ces moments appellent). Désactivable dans Réglages > Notifications (actif par défaut).
// C'est la seule notification qui part pendant les heures de silence : elle est programmée à l'avance par
// Android, et les heures de silence ne servent qu'à retenir les notifications envoyées à la volée.
// Pas de rappel pendant une période ni sans heure conseillée. Aucune valeur de santé dans les journaux.

import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';

import { getUserSettings } from '@/db/appSettings';
import { loadNights } from '@/db/healthData';
import { loadPeriods } from '@/db/periods';
import { loadWakePlan } from '@/db/wakePlan';
import { dayKey } from '@/domain/dates';
import { idsToCancel, notificationId } from '@/domain/notificationIds';
import { SETTINGS } from '@/domain/settings';
import { bedtimeReminderAt, buildSleepPrep } from '@/domain/sleepPrep';
import { bedtimeNotificationBody, SLEEP_PREP } from '@/domain/texts/sleepPrep';
import { NO_WAKE_PLAN } from '@/domain/wakePlan';

const CHANNEL_ID = 'rappels';

let queue: Promise<void> = Promise.resolve();

/** (Re)programme le rappel de ce soir. Les appels passent l'un après l'autre : jamais deux rappels. */
export function runBedtimeReminder(now: Date = new Date()): Promise<void> {
  const run = queue.then(() => schedule(now));
  queue = run.catch(() => undefined);
  return run;
}

async function schedule(now: Date): Promise<void> {
  const [nights, periods, user, wakePlan] = await Promise.all([
    loadNights(),
    loadPeriods().catch(() => []),
    getUserSettings(),
    loadWakePlan().catch(() => NO_WAKE_PLAN),
  ]);
  const prep = buildSleepPrep(nights, dayKey(now), periods, user.sleepNeedMinutes, SETTINGS, wakePlan);
  const at = user.bedtimeReminderEnabled ? bedtimeReminderAt(prep, now.getTime()) : null;
  const id = notificationId('bedtime', prep.today);

  const scheduled = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
  for (const old of idsToCancel(
    scheduled.map((n) => n.identifier),
    'bedtime',
  )) {
    await Notifications.cancelScheduledNotificationAsync(old).catch(() => undefined);
  }
  if (at === null || prep.advice.state !== 'ok') return;
  if ((await Notifications.getPermissionsAsync()).status !== 'granted') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Rappels de saisie',
    importance: AndroidImportance.DEFAULT,
    lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
  });
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: {
      title: SLEEP_PREP.notificationTitle,
      body: bedtimeNotificationBody(prep.advice),
      data: { url: '/detail/nuit' },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId: CHANNEL_ID },
  });
}
