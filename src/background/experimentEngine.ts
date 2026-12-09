// Expérience en cours (lot 5e, étape 2) : lancée après chaque synchro (app ouverte ou tâche de fond) et après
// l'enregistrement du journal.
// 1. Note la consigne des jours déjà donnés (table `experiment_day`, sans toucher aux réponses).
// 2. Fige le résultat quand l'expérience est finie (F11) : l'expérience passe « terminée ».
// 3. Programme le rappel du jour (identifiant `experiment:<date>`) : avant le moment qui compte, jamais pendant
//    les heures de silence, jamais en pause, alcool seulement les jours « sans ». Désactivable dans Réglages.
// Aucune valeur de santé dans les journaux de l'app.

import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';

import { getUserSettings } from '@/db/appSettings';
import { loadExperimentData } from '@/db/experimentData';
import { finishExperiment, loadExperiments, saveExperimentArm } from '@/db/experiments';
import { dayKey } from '@/domain/dates';
import { experimentProgress, experimentResult, experimentSchedule } from '@/domain/experiments';
import { readyToFinish, reminderTime, runningExperiment } from '@/domain/experimentView';
import { idsToCancel, notificationId } from '@/domain/notificationIds';
import { EXPERIMENT_NOTIFICATION } from '@/domain/texts/experiments';

import { getNotificationPermission } from './morningNotification';

const CHANNEL_ID = 'rappels';

let running: Promise<void> | null = null;

/** Met l'expérience en cours à jour. Deux appels simultanés n'en font qu'un. */
export function runExperimentEngine(now: Date = new Date()): Promise<void> {
  if (!running) running = run(now).finally(() => (running = null));
  return running;
}

async function run(now: Date): Promise<void> {
  const today = dayKey(now);
  const experiment = runningExperiment(await loadExperiments());
  if (!experiment) {
    await cancelReminders(null);
    return;
  }
  const data = await loadExperimentData(experiment, today, now);
  const schedule = experimentSchedule(experiment, data.periods, today);
  for (const d of schedule.days) {
    if (d.arm !== null && !data.answers.has(d.date)) await saveExperimentArm(experiment.id, d.date, d.arm);
  }

  const progress = experimentProgress(experiment, data);
  if (readyToFinish(progress, data.answers, today)) {
    await finishExperiment(experiment.id, today, experimentResult(experiment, data));
    await cancelReminders(null);
    return;
  }

  const user = await getUserSettings();
  const arm = schedule.todayArm;
  const at =
    arm !== null && user.experimentReminderEnabled
      ? reminderTime(experiment.kind, experiment.hour, arm, today, { start: user.quietStart, end: user.quietEnd })
      : null;
  const id = notificationId('experiment', today);
  await cancelReminders(at !== null && at > now.getTime() ? id : null);
  if (arm === null || at === null || at <= now.getTime()) return;
  if ((await getNotificationPermission()) !== 'granted') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Rappels de saisie',
    importance: AndroidImportance.DEFAULT,
    lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
  });
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: {
      title: EXPERIMENT_NOTIFICATION.title,
      body: EXPERIMENT_NOTIFICATION.body(experiment.kind, experiment.hour, arm),
      data: { url: `/experience?id=${encodeURIComponent(experiment.id)}` },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId: CHANNEL_ID },
  });
}

/** Annule les rappels d'expérience programmés, sauf `keep` (celui qui va être reprogrammé). */
async function cancelReminders(keep: string | null): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
  for (const id of idsToCancel(
    scheduled.map((n) => n.identifier),
    'experiment',
  )) {
    if (id !== keep) await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
  }
}
