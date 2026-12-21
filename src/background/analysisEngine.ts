// Analyses calculées en silence (lot 5b, étape 4) : au plus une fois par jour, après la première synchro
// du matin (la nuit du jour est arrivée, ou il est déjà `runWithoutNightHour` heures), puis enregistrées
// en base. Jamais recalculées à l'affichage. Rien n'est affiché ailleurs que dans Contrôle des données.

import { hasAnalysisRun, loadEnergyByDay, loadLatestDiscoveries, saveAnalysisRun } from '@/db/analyses';
import { getUserSettings } from '@/db/appSettings';
import { loadScreenEvenings } from '@/db/screenTime';
import { loadBehaviorLogForLinks } from '@/db/behaviors';
import { loadMeals, loadNights, loadWeights } from '@/db/healthData';
import { loadLoadInputs } from '@/db/loadData';
import { loadPeriods } from '@/db/periods';
import { loadStrengthEntries } from '@/db/strength';
import { runAnalyses, type AnalysisInputs } from '@/domain/analyses';
import { cityById } from '@/domain/daylight';
import { weightByDay } from '@/domain/daily';
import { addDays, dayKey } from '@/domain/dates';
import { discoveriesOfDay } from '@/domain/discoveries';
import { dailyLoads, isUnreliable, sessionLoads, unmeasuredMinutes } from '@/domain/load';
import { nutritionByDay } from '@/domain/nutrition';
import { SETTINGS } from '@/domain/settings';

const DAY_MS = 24 * 60 * 60 * 1000;

let running: Promise<boolean> | null = null;

/** Calcule et enregistre les analyses du jour si ce n'est pas déjà fait. Renvoie vrai si un calcul a eu lieu. */
export function runDailyAnalyses(now: Date = new Date()): Promise<boolean> {
  if (!running) running = run(now).finally(() => (running = null));
  return running;
}

async function run(now: Date): Promise<boolean> {
  const today = dayKey(now);
  if (await hasAnalysisRun(today)) return false;
  const nights = await loadNights();
  // Après la première synchro du matin : la nuit du jour est là (ou il est déjà tard, nuit manquante).
  if (!nights.some((n) => n.date === today) && now.getHours() < SETTINGS.analyses.runWithoutNightHour) return false;

  const window = SETTINGS.correlations.windowDays + 10;
  const loadInputs = await loadLoadInputs(nights, today, now, window);
  let dailyLoad: Map<string, number> | null = null;
  let loadBlocked: AnalysisInputs['loadBlocked'];
  if (loadInputs.hrMax === null || loadInputs.coefficient === null) loadBlocked = 'profile';
  else {
    const loads = sessionLoads(loadInputs.sessions, loadInputs.samples, nights, loadInputs.hrMax, loadInputs.coefficient, SETTINGS, loadInputs.effort);
    if (isUnreliable(unmeasuredMinutes(loads, today))) loadBlocked = 'load';
    else dailyLoad = dailyLoads(loads);
  }
  const since = now.getTime() - window * DAY_MS;
  const days = Array.from({ length: SETTINGS.correlations.windowDays + 1 }, (_, i) => addDays(today, -i));
  const [meals, weights, behaviorLog, energy, strength, periods, screens, user] = await Promise.all([
    loadMeals(since),
    loadWeights(since),
    loadBehaviorLogForLinks(today),
    loadEnergyByDay(addDays(today, -window)),
    loadStrengthEntries(addDays(today, -365)),
    loadPeriods(),
    loadScreenEvenings(days).catch(() => new Map()),
    getUserSettings().catch(() => null),
  ]);
  // Lot 6, étape 4 : minutes d'écran du soir (réponse du journal, sinon mesure) et ville du calcul du soleil.
  const screenMinutes = new Map<string, number>();
  for (const [day, s] of screens) {
    const minutes = s.manualMinutes ?? s.measuredMinutes;
    if (minutes !== null) screenMinutes.set(day, minutes);
  }
  const results = runAnalyses({
    nights,
    dailyLoad,
    loadBlocked,
    nutrition: nutritionByDay(meals),
    weights: weightByDay(weights),
    behaviorLog,
    energy,
    strength,
    sessions: loadInputs.sessions,
    samples: loadInputs.samples,
    hrMax: loadInputs.hrMax,
    periods,
    screenMinutes,
    city: cityById(user?.cityId),
    today,
  });
  const discoveries = discoveriesOfDay(results, await loadLatestDiscoveries(), today);
  await saveAnalysisRun(today, now.getTime(), results, discoveries);
  return true;
}
