// Données partagées par les écrans : nuits calculées, récap du jour,
// accès à Health Connect et synchronisation.
// Un seul état pour toute l'app : une synchro lancée depuis un écran
// met à jour tous les autres.

import { loadWakePlan } from '@/db/wakePlan';
import { NO_WAKE_PLAN } from '@/domain/wakePlan';
import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { scheduleMorningNotifications } from '@/background/morningNotification';
import { runAlertEngine } from '@/background/alertEngine';
import { runDailyAnalyses } from '@/background/analysisEngine';
import { runDailyReminders } from '@/background/dailyReminders';
import { runAutoBackup, runBackupReminder } from '@/background/autoBackup';
import { runEffortReachedReminder } from '@/background/effortReachedReminder';
import { runEffortReminder } from '@/background/effortReminder';
import { runExperimentEngine } from '@/background/experimentEngine';
import { runPeriodReminder } from '@/background/periodReminder';
import { captureEveningScreenTime } from '@/background/screenTimeCapture';
import { runStrengthReminder } from '@/background/strengthReminder';
import { loadAlertsOverview, type AlertsOverview } from '@/db/alerts';
import { getUserSettings } from '@/db/appSettings';
import { loadNights } from '@/db/healthData';
import { loadLoadInputs } from '@/db/loadData';
import { loadYesterdayNutrition } from '@/db/nutritionData';
import { loadPeriods } from '@/db/periods';
import { beginSyncRun, endSyncRun, settleWithin } from '@/db/syncRuns';
import type { Period } from '@/domain/periods';
import { SETTINGS } from '@/domain/settings';
import type { SyncOrigin, SyncStep } from '@/domain/syncRuns';
import type { NutritionDayView } from '@/domain/nutrition';
import { dayKey } from '@/domain/dates';
import { withDayAdvice } from '@/domain/dayAdvice';
import { loadActivePains } from '@/db/pain';
import { hasStrongPain } from '@/domain/programPain';
import { buildEffortTarget, type EffortTarget } from '@/domain/effortTarget';
import { buildLoadSummary, type LoadSummary } from '@/domain/load';
import type { NightValue } from '@/domain/nightly';
import { buildRecap, type MorningRecap } from '@/domain/recap';
import { cityById, daylightOn, type Daylight } from '@/domain/daylight';
import { bedtimeReminderAt, buildSleepPrep, reminderMinuteOfDay, type SleepPrep } from '@/domain/sleepPrep';
import {
  checkAccess,
  ESSENTIAL_SYNC_TYPES,
  OTHER_SYNC_TYPES,
  runningSync,
  syncHealthConnect,
  type AccessState,
} from '@/sources/healthConnect';
import { filledJournalDates } from '@/sources/manualEntry';

export type HealthData = {
  loading: boolean;
  syncing: boolean;
  access: AccessState | null;
  nights: NightValue[];
  /** Périodes (lot 5a), de la plus récente à la plus ancienne. */
  periods: Period[];
  recap: MorningRecap | null;
  /** Charge d'entraînement du jour ; null tant qu'elle n'a pas été calculée. */
  load: LoadSummary | null;
  /** Cible d'effort du jour (lot 5e) ; recalculée à chaque relecture, jamais enregistrée. */
  effortTarget: EffortTarget | null;
  /** Préparation de la nuit (lot 6) ; recalculée à chaque relecture, jamais enregistrée. */
  sleepPrep: SleepPrep | null;
  /** Lever, coucher et durée du jour (lot 6, étape 4) ; recalculés à chaque relecture. */
  daylight: Daylight | null;
  /** Heure du rappel du coucher de ce soir (minutes depuis minuit) ; null : pas de rappel ce soir. */
  bedtimeReminderMinutes: number | null;
  /** Alerte du jour et alertes non lues (bouton Alertes de l'accueil). */
  alerts: AlertsOverview | null;
  /** Nutrition d'hier par rapport aux cibles. */
  nutrition: NutritionDayView | null;
  /** Journal du matin du jour déjà enregistré (lot 5a). */
  journalFilled: boolean;
  error: string | null;
  /** Première synchro du lancement terminée (l'écran Aube peut disparaître). */
  launched: boolean;
};

let state: HealthData = {
  loading: true,
  syncing: false,
  access: null,
  nights: [],
  periods: [],
  recap: null,
  load: null,
  effortTarget: null,
  sleepPrep: null,
  daylight: null,
  bedtimeReminderMinutes: null,
  alerts: null,
  nutrition: null,
  journalFilled: false,
  error: null,
  launched: false,
};
const listeners = new Set<() => void>();

function setState(patch: Partial<HealthData>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

/** Un calcul qui échoue ne bloque pas l'accueil : la carte concernée est simplement masquée. */
function safely<T>(compute: () => T): T | null {
  try {
    return compute();
  } catch {
    return null;
  }
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Relit la base locale et recalcule le récap du jour (rapide, sans Health Connect). */
export async function reloadFromDb(): Promise<void> {
  try {
    const [nights, periods] = await Promise.all([loadNights(), loadPeriods()]);
    const now = new Date();
    const today = dayKey(now);
    const [loadInputs, alerts, nutrition, filled, user] = await Promise.all([
      loadLoadInputs(nights, today, now).catch(() => null),
      loadAlertsOverview(today).catch(() => null),
      loadYesterdayNutrition(today, now).catch(() => null),
      filledJournalDates([today]).catch(() => new Set<string>()),
      getUserSettings().catch(() => null),
    ]);
    const recap = buildRecap(nights, today, SETTINGS, periods);
    const load = loadInputs ? safely(() => buildLoadSummary(loadInputs)) : null;
    const effortTarget = loadInputs ? safely(() => buildEffortTarget(loadInputs, recap)) : null;
    const wakePlan = await loadWakePlan().catch(() => NO_WAKE_PLAN);
    const strongPain = hasStrongPain(await loadActivePains(today).catch(() => []));
    const sleepPrep = safely(() => buildSleepPrep(nights, today, periods, user?.sleepNeedMinutes, SETTINGS, wakePlan));
    const reminderAt = sleepPrep && (user?.bedtimeReminderEnabled ?? true) ? bedtimeReminderAt(sleepPrep, now.getTime()) : null;
    setState({
      nights,
      periods,
      // Un seul conseil : la nuit, la semaine et l'effort déjà fait réunis.
      recap: withDayAdvice(recap, effortTarget, SETTINGS, strongPain),
      load,
      effortTarget,
      sleepPrep,
      daylight: safely(() => daylightOn(today, cityById(user?.cityId))),
      bedtimeReminderMinutes: reminderAt === null ? null : reminderMinuteOfDay(reminderAt),
      alerts,
      nutrition,
      journalFilled: filled.has(today),
      loading: false,
    });
  } catch (e) {
    setState({ loading: false, error: message(e) });
  }
}

/**
 * Vérifie l'accès à Health Connect, synchronise si possible, puis recalcule.
 * `origin` : ouverture de l'app (ou retour depuis Zepp) ou bouton, pour la mesure de la synchro (lot 5b).
 */
export async function syncNow(origin: SyncOrigin = 'button'): Promise<void> {
  if (state.syncing) return;
  setState({ syncing: true, error: null });
  const { recorder, owner } = beginSyncRun(origin);
  /** Chronomètre une étape hors lecture des types (durée seulement, jamais de valeur). */
  const timed = async <T>(step: SyncStep, task: () => Promise<T>): Promise<T> => {
    const start = Date.now();
    try {
      return await task();
    } finally {
      recorder.addStep(step, Date.now() - start);
    }
  };
  try {
    const access = await timed('access', () => checkAccess());
    setState({ access });
    if (access === 'ok' || access === 'partial') {
      if (origin === 'launch') {
        // Lot 5b : à l'ouverture, la dernière nuit d'abord (accueil à jour au plus vite), puis le reste.
        // Décembre 2026 : si une synchro tourne déjà (tâche de fond), l'accueil la suit dès que la nuit y
        // est relue, sans attendre sa fin ; et pas de second passage si elle relit déjà tout.
        const joined = runningSync();
        if (joined) await joined.nightReady;
        else await syncHealthConnect(Date.now(), { types: ESSENTIAL_SYNC_TYPES, heartRateScope: 'last-night' });
        await timed('home-reload', () => reloadFromDb());
        setState({ launched: true });
        recorder.markHomeReady();
        if (joined) await joined.done.catch(() => undefined);
        // Synchro rejointe complète : seule la FC est relue si elle venait de la tâche de fond (rattrapage
        // de la FC des séances, fait seulement app ouverte).
        const rest = !joined?.coversEverything ? OTHER_SYNC_TYPES : joined.interactive ? [] : (['HeartRate'] as const);
        if (rest.length > 0) await syncHealthConnect(Date.now(), { types: rest, heartRateScope: 'rest' });
      } else {
        await syncHealthConnect();
      }
    }
  } catch (e) {
    setState({ error: message(e) });
  } finally {
    // Alertes calculées sur les données fraîches (sans effet pendant la calibration).
    await timed('alerts', () => runAlertEngine()).catch(() => undefined);
    await timed('strength-reminder', () => runStrengthReminder()).catch(() => undefined);
    await timed('effort-reminder', () => runEffortReminder()).catch(() => undefined);
    await timed('effort-reached', () => runEffortReachedReminder()).catch(() => undefined);
    // Lot 5d : temps d'écran du soir (total seulement), tant qu'Android garde les événements.
    await timed('screen-time', () => captureEveningScreenTime()).catch(() => undefined);
    await timed('period-reminder', () => runPeriodReminder()).catch(() => undefined);
    // Lot 5e : consigne du jour, résultat figé à la fin, rappel du jour.
    await timed('experiments', () => runExperimentEngine()).catch(() => undefined);
    await timed('final-reload', () => reloadFromDb());
    setState({ syncing: false, launched: true });
    recorder.markHomeReady();
    // Le texte de la notification du matin suit les dernières données. Le relevé l'attend au plus
    // quelques secondes : il est toujours enregistré, même si cette étape ne répond pas.
    await timed('morning-notification', () =>
      settleWithin(scheduleMorningNotifications(), SETTINGS.sync.runFinishWaitSeconds),
    );
    if (owner) await endSyncRun(recorder);
    // Analyses du jour (lot 5b), une fois par jour après la première synchro du matin ; en silence.
    runDailyAnalyses().catch(() => undefined);
    // Lot 10 : notifications du jour, hors du relevé de synchro.
    runDailyReminders().catch(() => undefined);
    // Lot 10 : sauvegarde de la semaine puis son rappel, sans retarder l'affichage.
    runAutoBackup()
      .catch(() => undefined)
      .then(() => runBackupReminder())
      .catch(() => undefined);
  }
}

let started = false;

export function useHealthData(): HealthData & {
  sync: () => Promise<void>;
  /** Synchro au retour depuis Zepp (comptée comme une ouverture dans la mesure de la synchro). */
  syncOnReturn: () => Promise<void>;
  reload: () => Promise<void>;
} {
  const snapshot = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );

  useEffect(() => {
    // Au premier affichage : on montre tout de suite la base, puis on synchronise.
    if (started) return;
    started = true;
    reloadFromDb().then(() => syncNow('launch'));
  }, []);

  const sync = useCallback(() => syncNow('button'), []);
  const syncOnReturn = useCallback(() => syncNow('launch'), []);
  const reload = useCallback(() => reloadFromDb(), []);
  return { ...snapshot, sync, syncOnReturn, reload };
}
