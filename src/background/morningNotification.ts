// Notification du récap du matin (locale : rien ne passe par Internet).
//
// Une notification Android garde le texte fixé au moment où on la programme.
// On programme donc les 7 prochains matins, et on reprogramme à chaque synchro
// (app ouverte ou tâche de fond) : le matin même, le texte contient le score
// dès que la nuit est synchronisée ; sinon il invite à ouvrir l'app.

import { loadWakePlan } from '@/db/wakePlan';
import { NO_WAKE_PLAN } from '@/domain/wakePlan';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';

import { loadAlerts } from '@/db/alerts';
import { loadExperiments } from '@/db/experiments';
import { loadPrograms } from '@/db/program';
import { loadProgramWeek } from '@/db/programData';
import { todayPlan } from '@/domain/programToday';
import { TODAY_PLAN } from '@/domain/texts/programToday';
import { loadStrengthHistory } from '@/db/strength';
import { getNotificationTime, getUserSettings } from '@/db/appSettings';
import { loadBodyMeasures } from '@/db/bodyMeasures';
import { loadNights } from '@/db/healthData';
import { loadLoadInputs } from '@/db/loadData';
import { loadNutritionView } from '@/db/nutritionData';
import { loadPeriods } from '@/db/periods';
import { filledJournalDates } from '@/sources/manualEntry';
import { addDays, dayKey, startOfWeek } from '@/domain/dates';
import { withDayAdvice } from '@/domain/dayAdvice';
import { loadPainEntries } from '@/db/pain';
import { activePains } from '@/domain/pain';
import { hasStrongPain } from '@/domain/programPain';
import { waistTrend } from '@/domain/bodyMeasures';
import { buildEffortTarget, type EffortTarget } from '@/domain/effortTarget';
import { experimentSchedule } from '@/domain/experiments';
import { runningExperiment } from '@/domain/experimentView';
import { nextOccurrences, notificationText } from '@/domain/notification';
import { idsToCancel, notificationId } from '@/domain/notificationIds';
import { nutritionReminder } from '@/domain/nutrition';
import { withoutTaggedNights } from '@/domain/periods';
import { lightFatigue, strengthRecord, weekSucceeded } from '@/domain/recapHighlights';
import type { StrengthEntry } from '@/domain/strength';
import { RECAP_LINES } from '@/domain/texts/reminders';
import { buildRecap } from '@/domain/recap';
import { buildSleepPrep } from '@/domain/sleepPrep';
import { SETTINGS } from '@/domain/settings';
import { effortTargetRecapLine } from '@/domain/texts/effortTarget';
import { EXPERIMENT_NOTIFICATION } from '@/domain/texts/experiments';
import { BODY_MEASURES } from '@/domain/texts/bodyMeasures';
import { bedtimeRecapLine } from '@/domain/texts/sleepPrep';

import { runBedtimeReminder } from './bedtimeReminder';

const CHANNEL_ID = 'recap-matin';

// App ouverte au moment de la notification : on l'affiche quand même, sans son.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export type NotificationPermission = 'granted' | 'denied' | 'undetermined';

export async function getNotificationPermission(): Promise<NotificationPermission> {
  const { status } = await Notifications.getPermissionsAsync();
  return status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'undetermined';
}

/** Demande l'autorisation d'afficher des notifications (fenêtre Android). */
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  await ensureChannel();
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'undetermined';
}

async function ensureChannel(): Promise<void> {
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Récap du matin',
    importance: AndroidImportance.DEFAULT,
    // Écran verrouillé : le contenu (score) reste masqué.
    lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
  });
}

let queue: Promise<void> = Promise.resolve();

/**
 * (Re)programme les notifications des prochains matins avec le récap le plus récent.
 * Les appels passent l'un après l'autre : deux programmations simultanées
 * créeraient des notifications en double.
 */
export function scheduleMorningNotifications(): Promise<void> {
  const run = queue.then(() => schedule(new Date()));
  queue = run.catch(() => undefined);
  return run;
}

async function schedule(now: Date): Promise<void> {
  if ((await getNotificationPermission()) !== 'granted') return;
  await ensureChannel();
  const today = dayKey(now);
  const [time, user, nights, alerts, periods, experiments] = await Promise.all([
    getNotificationTime(),
    getUserSettings(),
    loadNights(),
    loadAlerts().catch(() => []),
    loadPeriods().catch(() => []),
    loadExperiments().catch(() => []),
  ]);
  // Lot 5e : consigne du jour de l'expérience en cours, dans le récap de ce matin-là seulement.
  const experiment = runningExperiment(experiments);
  // Lot 5e : données de charge pour la cible d'effort (une ligne seulement quand il y a une cible).
  const loadInputs = await loadLoadInputs(nights, today, now).catch(() => null);
  // Lot 6 : mesures du corps pour le rappel du tour de taille (une ligne dans le récap, pas de notification en plus).
  const measures = await loadBodyMeasures(addDays(today, -400)).catch(() => []);
  const mornings = nextOccurrences(now, time, SETTINGS.notification.daysAhead);
  // Lot 10 : saisies de force (record d'hier) et programme en cours (semaine réussie, le lundi).
  const strength = user.goodNewsLineEnabled ? await loadStrengthHistory(now).catch(() => []) : [];
  // Journal du matin déjà rempli (on reprogramme aussi après chaque enregistrement du journal).
  const filled = await filledJournalDates(mornings.map((d) => dayKey(d))).catch(() => new Set<string>());
  // N'annule que les récaps : les autres notifications programmées (notes de séance…) restent.
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const id of idsToCancel(scheduled.map((n) => n.identifier), 'recap')) {
    await Notifications.cancelScheduledNotificationAsync(id);
  }
  const wakePlan = await loadWakePlan().catch(() => NO_WAKE_PLAN);
  // Lot 12 : ce que le programme prévoit chaque matin (rien sans programme en cours).
  const planned = user.plannedLineEnabled ? await plannedLines(mornings.map((d) => dayKey(d)), today, now).catch(() => new Map<string, string>()) : new Map<string, string>();
  // Lot 11 : une gêne forte fait taire les encouragements à bouger.
  const painEntries = await loadPainEntries(today).catch(() => []);
  for (const date of mornings) {
    const key = dayKey(date);
    // Une période en cours couvre aussi les matins à venir : texte « en pause » jusqu'à sa fin.
    const recap = buildRecap(nights, key, SETTINGS, periods);
    const effortTarget = loadInputs ? effortTargetOf(loadInputs, recap, key) : null;
    // Alertes non urgentes de la veille et de la nuit, regroupées dans ce récap.
    const watchAlerts = alerts
      .filter((a) => a.delivery === 'recap' && (a.date === key || a.date === addDays(key, -1)))
      .map((a) => a.title);
    // Rappel nutrition : seulement quand la veille de ce récap est aujourd'hui ou déjà passée.
    const yesterday = addDays(key, -1);
    const nutrition =
      yesterday <= today ? await loadNutritionView(yesterday, today, now).catch(() => null) : null;
    await Notifications.scheduleNotificationAsync({
      identifier: notificationId('recap', key),
      content: notificationText(withDayAdvice(recap, effortTarget, SETTINGS, hasStrongPain(activePains(painEntries, key))), {
        watchAlerts,
        nutritionReminder: nutrition ? nutritionReminder(nutrition) : null,
        journalMissing: !filled.has(key),
        experimentLine: experimentLine(experiment, periods, key),
        effortTargetLine: effortTargetRecapLine(effortTarget),
        fatigueLine:
          user.fatigueLineEnabled && recap.night && !recap.period && recap.calibration.done &&
          lightFatigue(withoutTaggedNights(nights, periods, key), key, alerts.filter((a) => a.date === key).map((a) => a.rule))
            ? RECAP_LINES.fatigue
            : null,
        goodNewsLine: user.goodNewsLineEnabled && !recap.period ? await goodNews(strength, key, today, now) : null,
        // Une gêne forte fait taire aussi cette ligne.
        plannedLine: recap.period || hasStrongPain(activePains(painEntries, key)) ? null : (planned.get(key) ?? null),
        // Lot 6 : l'heure de coucher du soir, une fois la nuit de ce matin-là connue.
        waistLine: waistTrend(measures, key).reminderDue ? BODY_MEASURES.recapWaist : null,
        bedtimeLine: recap.night ? bedtimeRecapLine(buildSleepPrep(nights, key, periods, user.sleepNeedMinutes, SETTINGS, wakePlan)) : null,
      }),
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL_ID },
    });
  }
  // Lot 6 : le rappel du coucher suit les mêmes moments (synchro, période, réglages).
  await runBedtimeReminder(now).catch(() => undefined);
}

/** « Prévu aujourd'hui » pour chacun des matins à programmer. */
async function plannedLines(days: readonly string[], today: string, now: Date): Promise<Map<string, string>> {
  const lines = new Map<string, string>();
  const { active } = await loadPrograms(today);
  if (!active) return lines;
  const weeks = new Map<string, Awaited<ReturnType<typeof loadProgramWeek>>>();
  for (const day of days) {
    if (day < active.plan.start) continue;
    const monday = startOfWeek(day);
    if (!weeks.has(monday)) weeks.set(monday, await loadProgramWeek(active, day, now));
    const current = weeks.get(monday)?.view.current;
    const items = current ? todayPlan(current.sessions, current.added ?? [], day) : [];
    if (items.length) lines.set(day, TODAY_PLAN.recap(items));
  }
  return lines;
}

/** Bonne nouvelle du matin `day` : record de force de la veille, sinon (le lundi) semaine du programme réussie. */
async function goodNews(strength: StrengthEntry[], day: string, today: string, now: Date): Promise<string | null> {
  const yesterday = addDays(day, -1);
  // La veille n'est connue que pour aujourd'hui et demain.
  if (yesterday > today) return null;
  const exercise = strengthRecord(strength, day);
  if (exercise) return RECAP_LINES.record(exercise);
  if (startOfWeek(day) !== day) return null; // lundi seulement
  try {
    const { active } = await loadPrograms(today);
    if (!active || yesterday < active.plan.start) return null;
    const loaded = await loadProgramWeek(active, yesterday, now);
    return loaded && weekSucceeded(loaded.view.current.sessions) ? RECAP_LINES.week : null;
  } catch {
    return null;
  }
}

/** Ligne « Expérience : … » du récap du matin `day` (null : pas de consigne ce jour-là). */
function experimentLine(
  experiment: ReturnType<typeof runningExperiment>,
  periods: Parameters<typeof experimentSchedule>[1],
  day: string,
): string | null {
  if (!experiment || day < experiment.start) return null;
  const arm = experimentSchedule(experiment, periods, day).todayArm;
  return arm ? EXPERIMENT_NOTIFICATION.recap(experiment.kind, experiment.hour, arm) : null;
}

/** Cible d'effort du matin `day` (null : calcul impossible) : sert au conseil du jour et à la ligne « Cible d'effort ». */
function effortTargetOf(
  inputs: Awaited<ReturnType<typeof loadLoadInputs>>,
  recap: ReturnType<typeof buildRecap>,
  day: string,
): EffortTarget | null {
  try {
    return buildEffortTarget({ ...inputs, today: day }, recap);
  } catch {
    return null;
  }
}
