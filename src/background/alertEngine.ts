// Moteur d'alertes branché sur la base : lancé après chaque synchro (app ouverte ou tâche de fond).
// Les règles et la sélection sont dans src/domain/alerts.ts (calcul pur, testé).
// Les alertes « Important » hors plage silencieuse partent en notification immédiate ;
// les autres sont enregistrées et regroupées dans le récap du matin.
// Relancer le moteur le même jour ne crée pas de doublon (anti-répétition de la sélection).

import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';

import { saveAlerts, loadAlertHistory } from '@/db/alerts';
import { loadTuningDecisions } from '@/db/alertTuning';
import { getUserSettings } from '@/db/appSettings';
import { loadMeals, loadNights, loadWeights } from '@/db/healthData';
import { loadLoadInputs } from '@/db/loadData';
import { loadStrengthHistory } from '@/db/strength';
import { evaluateAlerts, LEVEL_LABEL, selectAlerts, type SelectedAlert } from '@/domain/alerts';
import { currentLevels } from '@/domain/alertTuning';
import { calibrationStatus } from '@/domain/calibration';
import { weightByDay } from '@/domain/daily';
import { addDays, dayKey, daysBetween } from '@/domain/dates';
import { dailyLoads, isUnreliable, sessionLoads, unmeasuredMinutes } from '@/domain/load';
import { nutritionByDay } from '@/domain/nutrition';
import { isTaggedDay, withoutTaggedNights } from '@/domain/periods';
import { loadPeriods } from '@/db/periods';
import { SETTINGS } from '@/domain/settings';
import { notificationId } from '@/domain/notificationIds';
import { plainText } from '@/domain/texts/markup';

import { getNotificationPermission } from './morningNotification';

const DAY_MS = 24 * 60 * 60 * 1000;
const CHANNEL_ID = 'alertes';

async function notify(alerts: SelectedAlert[]): Promise<void> {
  if (alerts.length === 0 || (await getNotificationPermission()) !== 'granted') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Alertes',
    importance: AndroidImportance.HIGH,
    // Écran verrouillé : le contenu reste masqué.
    lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
  });
  for (const a of alerts) {
    await Notifications.scheduleNotificationAsync({
      identifier: notificationId('alert', a.id),
      // Une notification n'a pas de relief : texte nu.
      content: { title: `${LEVEL_LABEL[a.level]} · ${a.title}`, body: plainText(`${a.finding} ${a.action}`) },
      trigger: { channelId: CHANNEL_ID },
    });
  }
}

let running: Promise<SelectedAlert[]> | null = null;

/** Calcule, enregistre et envoie les alertes du jour. Renvoie les alertes ajoutées. */
export function runAlertEngine(now: Date = new Date()): Promise<SelectedAlert[]> {
  // Une seule exécution à la fois (synchro de l'app et tâche de fond peuvent se croiser).
  if (!running) running = run(now).finally(() => (running = null));
  return running;
}

async function run(now: Date): Promise<SelectedAlert[]> {
  const a = SETTINGS.alerts;
  const today = dayKey(now);
  const [nights, user, periods] = await Promise.all([loadNights(), getUserSettings(), loadPeriods()]);
  // Période en cours : alertes en pause, rien n'est calculé, envoyé ni enregistré.
  if (isTaggedDay(today, periods)) return [];

  const loadInputs = await loadLoadInputs(nights, today, now, a.underloadDays);
  const loads =
    loadInputs.hrMax !== null && loadInputs.coefficient !== null
      ? sessionLoads(loadInputs.sessions, loadInputs.samples, nights, loadInputs.hrMax, loadInputs.coefficient, SETTINGS, loadInputs.effort)
      : null;
  // Charge non fiable (trop de minutes d'activité sans fréquence cardiaque) : pas d'alerte de charge.
  const dailyLoad = loads && !isUnreliable(unmeasuredMinutes(loads, today)) ? dailyLoads(loads) : null;
  const loadHistoryDays = loadInputs.historyStart ? daysBetween(loadInputs.historyStart, today) + 1 : 0;

  const weeks = 7 * (a.weightWeeks + 1) + 1;
  const [weights, meals, strength, decisions] = await Promise.all([
    loadWeights(now.getTime() - weeks * DAY_MS),
    loadMeals(now.getTime() - (a.proteinWindowDays + 2) * DAY_MS),
    loadStrengthHistory(now),
    loadTuningDecisions(),
  ]);

  const candidates = evaluateAlerts({
    nights,
    dailyLoad,
    loadHistoryDays,
    weights: weightByDay(weights),
    nutrition: nutritionByDay(meals),
    proteinGPerKg: user.proteinGPerKg,
    strength,
    periods,
    // Lot 5c (étape 4) : seuils assouplis acceptés dans Réglages > Notifications.
    tuning: currentLevels(decisions),
    today,
  });

  const selected = selectAlerts(candidates, {
    calibrationDone: calibrationStatus(withoutTaggedNights(nights, periods), today).done,
    alertsEnabled: user.alertsEnabled,
    history: await loadAlertHistory(addDays(today, -a.persistentWindowDays)),
    today,
    now: { hour: now.getHours(), minute: now.getMinutes() },
    quietStart: user.quietStart,
    quietEnd: user.quietEnd,
  });

  await saveAlerts(selected, now.getTime());
  await notify(selected.filter((s) => s.delivery === 'now')).catch(() => undefined);
  return selected;
}
