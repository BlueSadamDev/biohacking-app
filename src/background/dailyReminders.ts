// Notifications du lot 10 (F17) : bracelet silencieux, protéines du soir, séances restantes, bilan prêt.
// Lancé après chaque synchro. Les règles sont dans src/domain/reminders.ts. Rien pendant les heures de
// silence ; protéines et séances se taisent aussi pendant une période étiquetée.

import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';

import { getUserSettings } from '@/db/appSettings';
import { loadActivePains } from '@/db/pain';
import { loadPeriods } from '@/db/periods';
import { loadPrograms } from '@/db/program';
import { loadNutritionView } from '@/db/nutritionData';
import { loadProgramWeek } from '@/db/programData';
import { getNotifiedDay, loadBraceletFreshness, setNotifiedDay, type ReminderKind } from '@/db/reminderData';
import { isQuietTime } from '@/domain/alerts';
import { dayKey } from '@/domain/dates';
import { notificationId } from '@/domain/notificationIds';
import { isTaggedDay } from '@/domain/periods';
import { hasStrongPain } from '@/domain/programPain';
import type { UserSettings } from '@/domain/profile';
import { inWindow, isBraceletSilent, missingProtein, remainingSessions } from '@/domain/reminders';
import { SETTINGS } from '@/domain/settings';
import { REMINDER_NOTIFICATION } from '@/domain/texts/reminders';

import { getNotificationPermission } from './morningNotification';

const CHANNEL_ID = 'rappels';

async function send(kind: ReminderKind, today: string, title: string, body: string, url: string): Promise<void> {
  if ((await getNotificationPermission()) !== 'granted') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Rappels de saisie',
    importance: AndroidImportance.DEFAULT,
    lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
  });
  await Notifications.scheduleNotificationAsync({
    identifier: notificationId(kind, today),
    content: { title, body, data: { url } },
    trigger: { channelId: CHANNEL_ID },
  });
  await setNotifiedDay(kind, today);
}

async function bracelet(now: Date, today: string): Promise<void> {
  const [{ latestDataMs, lastSyncMs }, last] = await Promise.all([loadBraceletFreshness(), getNotifiedDay('bracelet')]);
  if (!isBraceletSilent(latestDataMs, lastSyncMs, now, last)) return;
  const t = REMINDER_NOTIFICATION.bracelet;
  await send('bracelet', today, t.title, t.body, '/sources');
}

async function protein(now: Date, today: string): Promise<void> {
  if (!inWindow(now, SETTINGS.reminders.proteinTime) || (await getNotifiedDay('protein')) === today) return;
  const view = await loadNutritionView(today, today, now);
  const grams = missingProtein(view.protein.value, view.day?.meals ?? 0, view.protein.target);
  if (grams === null) return;
  const t = REMINDER_NOTIFICATION.protein;
  await send('protein', today, t.title, t.body(grams), '/');
}

async function sessions(now: Date, today: string): Promise<void> {
  const r = SETTINGS.reminders;
  if (!inWindow(now, r.sessionsTime, r.sessionsWeekday) || (await getNotifiedDay('sessions')) === today) return;
  // Gêne forte (lot 11) : pas de rappel des séances restantes.
  if (hasStrongPain(await loadActivePains(today))) return;
  const { active } = await loadPrograms(today);
  if (!active || today < active.plan.start) return;
  const loaded = await loadProgramWeek(active, today, now);
  if (!loaded || loaded.view.paused) return;
  const left = remainingSessions(loaded.view.current.sessions);
  if (left.count === 0) return;
  const t = REMINDER_NOTIFICATION.sessions;
  await send('sessions', today, t.title, t.body(left.count, left.long), '/programme');
}

async function review(now: Date, today: string, user: UserSettings): Promise<void> {
  const r = SETTINGS.reminders;
  if (!user.coachEnabled || !inWindow(now, r.reviewTime, r.reviewWeekday)) return;
  if ((await getNotifiedDay('review')) === today) return;
  const t = REMINDER_NOTIFICATION.review;
  await send('review', today, t.title, t.body, '/coach');
}

export async function runDailyReminders(now: Date = new Date()): Promise<void> {
  const today = dayKey(now);
  const user = await getUserSettings();
  if (isQuietTime({ hour: now.getHours(), minute: now.getMinutes() }, user.quietStart, user.quietEnd)) return;
  const tagged = isTaggedDay(today, await loadPeriods());
  // L'échec de l'une n'empêche pas les autres.
  if (user.braceletReminderEnabled) await bracelet(now, today).catch(() => undefined);
  if (user.proteinReminderEnabled && !tagged) await protein(now, today).catch(() => undefined);
  if (user.sessionsReminderEnabled && !tagged) await sessions(now, today).catch(() => undefined);
  if (user.reviewReminderEnabled) await review(now, today, user).catch(() => undefined);
}
