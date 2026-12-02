// Notification « Note ta séance » (lot 5d, étape 2) : lancée après chaque synchro. Pour chaque séance
// découverte (hors musculation, qui a son propre rappel), une seule notification, 30 minutes après la
// fin ou à la synchro qui la découvre, jusqu'à 6 heures après ; reportée après les heures de silence.
// Programmée avec un identifiant propre (`session-rpe:<séance>`) : le récap du matin ne l'efface pas.

import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';

import { getUserSettings } from '@/db/appSettings';
import { loadExercises } from '@/db/healthData';
import { loadSessionEfforts, markEffortNotified } from '@/db/sessionEffort';
import { exerciseTypeLabel } from '@/domain/exerciseTypes';
import { notificationId } from '@/domain/notificationIds';
import { effortNotificationTime } from '@/domain/sessionEffort';
import { SETTINGS } from '@/domain/settings';
import { EFFORT } from '@/domain/texts/sport';

import { getNotificationPermission } from './morningNotification';

const CHANNEL_ID = 'rappels';
const HOUR_MS = 60 * 60 * 1000;
/** Une notification due dans moins d'une minute part tout de suite. */
const NOW_MARGIN_MS = 60_000;

export async function runEffortReminder(now: Date = new Date()): Promise<void> {
  const nowMs = now.getTime();
  const since = nowMs - (SETTINGS.evidence.sessionRpeMaxDelayHours + 24) * HOUR_MS;
  const [sessions, efforts, user] = await Promise.all([loadExercises(since), loadSessionEfforts(since), getUserSettings()]);
  const quiet = { start: user.quietStart, end: user.quietEnd };
  const due = sessions
    .map((s) => {
      const e = efforts.get(s.id);
      const handled = !!e && (e.rpe !== null || e.notifiedMs !== null);
      return { session: s, at: effortNotificationTime(s, nowMs, handled, quiet) };
    })
    .filter((d): d is { session: (typeof sessions)[number]; at: number } => d.at !== null);
  if (due.length === 0 || (await getNotificationPermission()) !== 'granted') return;

  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Rappels de saisie',
    importance: AndroidImportance.DEFAULT,
    lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
  });
  for (const { session, at } of due) {
    await Notifications.scheduleNotificationAsync({
      identifier: notificationId('session-rpe', session.id),
      content: {
        title: EFFORT.notificationTitle,
        body: EFFORT.notificationBody(exerciseTypeLabel(session.exerciseType)),
        data: { url: `/effort?id=${encodeURIComponent(session.id)}` },
      },
      trigger:
        at - nowMs < NOW_MARGIN_MS
          ? { channelId: CHANNEL_ID }
          : { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId: CHANNEL_ID },
    });
    await markEffortNotified(session, nowMs);
  }
}

/** Une séance notée n'a plus besoin de sa notification programmée. */
export async function cancelEffortReminder(sessionId: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(notificationId('session-rpe', sessionId)).catch(() => undefined);
}
