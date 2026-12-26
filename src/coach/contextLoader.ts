// Coach IA (lot 4, étape C2) : rassemble, depuis la base locale, les résultats déjà calculés par
// l'app (mêmes fonctions que les écrans Aujourd'hui, Sport et Tendances), puis construit le
// résumé chiffré du coach. Rien ne sort du téléphone. Une source en erreur devient « non disponible ».

import { loadWakePlan } from '@/db/wakePlan';
import { NO_WAKE_PLAN } from '@/domain/wakePlan';
import { loadSportRecovery } from '@/db/sportRecovery';
import { proposeExperiment } from '@/domain/proposal';
import { loadAlerts } from '@/db/alerts';
import { loadDiscoveryHistory, loadLatestAnalysisRun } from '@/db/analyses';
import { loadExperimentData } from '@/db/experimentData';
import { loadExperimentSkips, loadExperiments } from '@/db/experiments';
import { loadPrograms } from '@/db/program';
import { loadProgramWeek } from '@/db/programData';
import { loadNights } from '@/db/healthData';
import { loadLoadInputs } from '@/db/loadData';
import { loadYesterdayNutrition, loadYesterdayProteinMeals } from '@/db/nutritionData';
import { loadBodyComposition, loadBodyExtras, loadSportWeek } from '@/db/sportData';
import { loadStrengthHistory } from '@/db/strength';
import { loadCorrelations } from '@/db/trendsData';
import { buildCoachContext, type CoachContext } from '@/domain/coachContext';
import { coachExperiments } from '@/domain/coachExperiments';
import { buildEffortTarget } from '@/domain/effortTarget';
import { cityById, daylightOn } from '@/domain/daylight';
import { buildSleepPrep } from '@/domain/sleepPrep';
import { experimentProgress } from '@/domain/experiments';
import { runningExperiment } from '@/domain/experimentView';
import { addDays, dayKey } from '@/domain/dates';
import { discoveryJourneys } from '@/domain/insights';
import { behaviorFacts } from '@/domain/journal';
import { getUserSettings } from '@/db/appSettings';
import { loadBehaviorLog, loadBehaviors } from '@/db/behaviors';
import { buildLoadSummary } from '@/domain/load';
import { withoutTaggedNights } from '@/domain/periods';
import { buildRecap } from '@/domain/recap';
import { SETTINGS } from '@/domain/settings';
import { loadPeriods } from '@/db/periods';
import { strengthProgress } from '@/domain/strength';

const orNull = <T>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

export async function loadCoachContext(now: Date = new Date()): Promise<CoachContext> {
  const today = dayKey(now);
  const [allNights, periods, behaviors, behaviorLog] = await Promise.all([
    loadNights(),
    loadPeriods().catch(() => []),
    loadBehaviors().catch(() => []),
    loadBehaviorLog(addDays(today, -(SETTINGS.journal.coachDays + 1))).catch(() => new Map()),
  ]);
  // Moyennes et normes du coach sans les jours étiquetés (la nuit du jour reste, comme sur l'accueil).
  const nights = withoutTaggedNights(allNights, periods, today);
  const recap = buildRecap(allNights, today, SETTINGS, periods);
  const userSettings = await getUserSettings().catch(() => null);
  const sleepNeed = userSettings?.sleepNeedMinutes ?? SETTINGS.sleepPrep.needDefaultMinutes;
  const [loadInputs, nutrition, proteinMeals, week, entries, alerts, correlations, discoveries, experiments] = await Promise.all([
    orNull(loadLoadInputs(allNights, today, now)),
    orNull(loadYesterdayNutrition(today, now)),
    orNull(loadYesterdayProteinMeals(today, now)),
    orNull(loadSportWeek(now)),
    orNull(loadStrengthHistory(now)),
    orNull(loadAlerts()),
    orNull(loadCorrelations(now)),
    // Découvertes (lot 5c) : liens suivis, d'après l'historique et le dernier calcul des analyses.
    orNull(
      Promise.all([loadDiscoveryHistory(), loadLatestAnalysisRun()]).then(([history, run]) => discoveryJourneys(history, run?.results).followed),
    ),
    // Lot 5e : expérience en cours (comptages seulement) et résultats terminés.
    orNull(
      loadExperiments().then(async (list) => {
        const running = runningExperiment(list);
        if (!running) return coachExperiments(list, null);
        const data = await loadExperimentData(running, today);
        return coachExperiments(list, { experiment: running, progress: experimentProgress(running, data) });
      }),
    ),
  ]);
  const safely = <T>(compute: () => T): T | null => {
    try {
      return compute();
    } catch {
      return null;
    }
  };
  const load = loadInputs ? safely(() => buildLoadSummary(loadInputs)) : null;
  // Lot 5e : cible d'effort du jour, recalculée comme sur l'accueil (jamais enregistrée).
  const effortTarget = loadInputs ? safely(() => buildEffortTarget(loadInputs, recap)) : null;
  const strength = entries ? strengthProgress(entries, today) : [];
  const body = await orNull(loadBodyComposition(strength, now));
  const extras = await orNull(loadBodyExtras(now));
  // Lot 6b : expérience proposée et récupération par sport, comme à l'écran.
  const proposal = await orNull(
    Promise.all([loadLatestAnalysisRun(), loadExperiments(), loadExperimentSkips()]).then(([run, list, skips]) =>
      proposeExperiment({ results: run?.results ?? [], links: correlations?.links ?? [], experiments: list, skips, periods, today }),
    ),
  );
  const sports = await orNull(loadSportRecovery(now));
  // Lot 7 : programme en cours et sa semaine, comme dans l'onglet Programme.
  const program = await orNull(
    loadPrograms(today).then(async ({ active }) => {
      const week = active && (await loadProgramWeek(active, today, now));
      return active && week ? { answers: active.answers, plan: active.plan, view: week.view } : null;
    }),
  );
  const wakePlan = await loadWakePlan().catch(() => NO_WAKE_PLAN);
  return buildCoachContext({
    today,
    nights,
    recap,
    load,
    hrMax: loadInputs?.hrMax ?? null,
    nutrition,
    proteinMeals,
    week,
    strength,
    body,
    bodyMeasures: extras ? { fat: extras.fat, waist: extras.waist } : null,
    alerts: alerts ?? [],
    links: correlations?.links ?? [],
    periods,
    behaviors: behaviorFacts(behaviors, behaviorLog, today),
    discoveries: discoveries ?? [],
    experiments,
    effortTarget,
    proposal,
    sportRecovery: sports ?? [],
    program,
    // Lot 6 : dette de sommeil et heure de coucher conseillée (recalculées, jamais enregistrées).
    // Toutes les nuits : celles des jours étiquetés comptent dans la dette (la dette est réelle).
    daylight: safely(() => daylightOn(today, cityById(userSettings?.cityId))),
    sleepPrep: safely(() => buildSleepPrep(allNights, today, periods, sleepNeed, SETTINGS, wakePlan)),
  });
}
