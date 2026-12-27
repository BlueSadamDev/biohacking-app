// Lecture des données d'un bilan sportif et rédaction des bilans dus (lot 8, étape 1). Rien en arrière-plan : les bilans
// sont écrits à l'ouverture de l'onglet Coach, par l'app seule, sans charger le modèle.

import { addDays, dayKey, daysBetween, startOfWeek } from '@/domain/dates';
import { sessionLoads } from '@/domain/load';
import type { Sample } from '@/domain/nightly';
import { mean } from '@/domain/norms';
import { nutritionByDay } from '@/domain/nutrition';
import { isTaggedDay } from '@/domain/periods';
import { averageWeight, proteinTargetGrams } from '@/domain/profile';
import { groupMealsByDay } from '@/domain/proteinMeals';
import { weightByDay } from '@/domain/daily';
import type { PlannedFact, ReviewData } from '@/domain/reviewData';
import { milestoneState, type Milestone } from '@/domain/program';
import { buildProgramSynthesis, type ProgramSynthesis } from '@/domain/programSynthesis';
import { isServed } from '@/domain/programWeek';
import { SETTINGS } from '@/domain/settings';
import { buildReview, lastPeriods, periodAt, sportReviewId, type ReviewKind, type SportReview } from '@/domain/sportReview';
import { buildSportWeek } from '@/domain/sportWeek';
import { followUpRows } from '@/domain/weekFollow';
import type { WeeklyReview } from '@/domain/weeklyReview';
import { buildWeekStory } from '@/domain/weekStory';
import { zoneMap } from '@/domain/workZone';
import { sessionZones } from '@/domain/zones';

import { getUserSettings } from './appSettings';
import { loadWeeklyReviews, saveWeeklyReview } from './coachWeekly';
import { getDb } from './database';
import { loadRunningExperiment } from './experiments';
import { loadMeals, loadNights, loadWeights } from './healthData';
import { loadLoadInputs } from './loadData';
import { loadPeriods } from './periods';
import { loadPrograms } from './program';
import { loadProgramWeek } from './programData';
import { loadSportRecovery } from './sportRecovery';
import { loadZoneAnswers } from './workZones';
import { loadSportReview, loadSportReviews, loadTrackedActions, saveSportReview } from './sportReview';
import { loadStrengthEntries } from './strength';

/** Jours lus avant la première période : norme de la HRV, mise en route de la charge, stagnation de la force. */
const MARGIN_DAYS = 100;
/** FC max de remplacement, seulement pour savoir si la séance est assez mesurée. */
const ANY_HR_MAX = 200;

const msOf = (day: string): number => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
};

/** Séances prévues des semaines finies du programme en cours ; null sans programme. */
async function loadPlanned(today: string, now: Date): Promise<PlannedFact[] | null> {
  const { active } = await loadPrograms(today);
  if (!active) return null;
  const loaded = await loadProgramWeek(active, today, now);
  if (!loaded) return null;
  return loaded.view.past
    .flatMap((w) => w.sessions)
    .filter((s) => !isTaggedDay(s.day, loaded.inputs.periods))
    .map((s) => ({
      date: s.day,
      long: s.kind === 'long',
      minutes: s.minutes,
      done: isServed(s),
      doneMinutes: isServed(s) && s.activity ? (s.activity.end - s.activity.start) / 60_000 : null,
    }));
}

/** Toutes les données utiles depuis `from`. */
export async function loadReviewData(from: string, now: Date): Promise<ReviewData> {
  const today = dayKey(now);
  const since = msOf(from);
  const nights = await loadNights(daysBetween(from, today) + 1);
  const [inputs, meals, weights, user, periods, strength, recovery, planned, experiment, answers] = await Promise.all([
    loadLoadInputs(nights, today, now, daysBetween(from, today)),
    loadMeals(since),
    loadWeights(since),
    getUserSettings(),
    loadPeriods(),
    loadStrengthEntries(from),
    loadSportRecovery(now, { byZone: false }).catch(() => []),
    loadPlanned(today, now),
    loadRunningExperiment().catch(() => null),
    loadZoneAnswers(),
  ]);
  const workZones = zoneMap(answers);
  const { hrMax, coefficient } = inputs;
  const samples = [...inputs.samples].sort((a, b) => a.time - b.time);
  /** Mesures d'une séance, par recherche dichotomique : une année de mesures serait trop longue à relire à chaque fois. */
  const between = (start: number, end: number): Sample[] => {
    const at = (time: number) => {
      let [lo, hi] = [0, samples.length];
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (samples[mid].time < time) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    };
    return samples.slice(at(start), at(end + 1));
  };
  const byDay = weightByDay(weights);
  const targets = new Map<string, number | null>();
  return {
    sessions: inputs.sessions
      .filter((s) => s.end > s.start)
      .map((s) => {
        const list = between(s.start, s.end);
        const zones = sessionZones(s, list, hrMax ?? ANY_HR_MAX);
        return {
          ...s,
          date: dayKey(s.start),
          minutes: (s.end - s.start) / 60_000,
          zones: hrMax === null ? null : zones,
          workZone: workZones.get(s.id),
          avgHr: zones ? mean(list.map((p) => p.value)) : (s.watch?.avgHr ?? null),
        };
      }),
    nights,
    loads: hrMax !== null && coefficient !== null ? sessionLoads(inputs.sessions, samples, nights, hrMax, coefficient, SETTINGS, inputs.effort) : null,
    nutrition: nutritionByDay(meals),
    meals: groupMealsByDay(meals),
    proteinTarget: (day) => {
      if (!targets.has(day)) targets.set(day, proteinTargetGrams(user.proteinGPerKg, averageWeight(byDay, day)));
      return targets.get(day) ?? null;
    },
    strength,
    recovery,
    periods,
    hrMax,
    user,
    historyStart: inputs.historyStart,
    planned,
    experiment: experiment?.kind ?? null,
  };
}

/** Premier jour avec une nuit ou une activité ; null sans donnée. */
async function firstDay(): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ t: number | null }>(
    'SELECT MIN(t) AS t FROM (SELECT MIN(end_ms) AS t FROM hc_sleep UNION ALL SELECT MIN(start_ms) AS t FROM hc_exercise)',
  );
  return row?.t ? dayKey(row.t) : null;
}

const dataFrom = (first: string, kind: ReviewKind, from: string): string => {
  const wanted = addDays(periodAt(kind, from, -1).from, -MARGIN_DAYS);
  return first > wanted ? first : wanted;
};

async function write(data: ReviewData, kind: ReviewKind, period: SportReview['period'], today: string, now: Date, existing: SportReview | null): Promise<void> {
  const id = sportReviewId(kind, period);
  const createdMs = existing?.createdMs ?? now.getTime();
  const built = buildReview(data, kind, period, today, await loadTrackedActions(), dayKey(createdMs));
  await saveSportReview({ id, kind, period, createdMs }, built);
}

let running: Promise<void> | null = null;

/**
 * Rédige les bilans dus : la dernière période finie de chaque type, si elle n'a pas encore son bilan et si elle contient
 * des données. `onStart` : appelé seulement s'il y a quelque chose à rédiger.
 */
export function writeDueSportReviews(now: Date, onStart: () => void): Promise<void> {
  running ??= (async () => {
    const today = dayKey(now);
    const [existing, first] = await Promise.all([loadSportReviews(), firstDay()]);
    if (first === null) return;
    const due = lastPeriods(today).filter(({ kind, period }) => first <= period.to && !existing.some((r) => r.id === sportReviewId(kind, period)));
    if (due.length === 0) return;
    onStart();
    const from = due.map(({ kind, period }) => dataFrom(first, kind, period.from)).sort()[0];
    const data = await loadReviewData(from, now);
    // Du mois à l'année : le trimestre et l'année comptent les actions que le mois vient de vérifier.
    for (const { kind, period } of due) await write(data, kind, period, today, now, null);
  })().finally(() => {
    running = null;
  });
  return running;
}

/**
 * Bilan de la semaine, écrit par l'app (sans le modèle), puis enregistré ; null sans données. Après les bilans dus : la
 * partie « Sport » reprend l'action du mois.
 */
export async function writeWeekReview(period: { weekStart: string; weekEnd: string }, kind: 'week' | 'on-demand', now: Date): Promise<WeeklyReview | null> {
  await writeDueSportReviews(now, () => undefined).catch(() => undefined);
  const first = await firstDay();
  if (first === null || first > period.weekEnd) return null;
  // Huit semaines d'endurance, ou deux fois 4 semaines et une de plus ; puis la marge des normes.
  const weeks = Math.max(SETTINGS.weekStory.bestOfWeeks, 2 * SETTINGS.sportReview.weeks + 1);
  const wanted = addDays(period.weekEnd, -7 * weeks - MARGIN_DAYS);
  const data = await loadReviewData(first > wanted ? first : wanted, now);
  const week = { from: period.weekStart, to: period.weekEnd };
  let sport = buildSportWeek(data, week, await loadTrackedActions());
  const reviews = await loadWeeklyReviews();
  const earlier = reviews.filter((r) => r.kind === 'week' && r.weekEnd < period.weekStart).sort((a, b) => b.weekEnd.localeCompare(a.weekEnd));
  // Actions du dernier bilan du dimanche, vérifiées sur les 7 jours qui ont suivi, une fois ceux-ci passés.
  const last = earlier[0];
  if (last?.sport?.follow && last.weekEnd >= addDays(period.weekStart, -8)) {
    sport = { ...sport, previous: followUpRows(data, last.sport.follow, { from: addDays(last.weekEnd, 1), to: addDays(last.weekEnd, 7) }) };
  }
  const story = buildWeekStory(data, week, sport, earlier);
  if (sport.follow) sport = { ...sport, follow: { ...sport.follow, rest: story.rest } };
  const review: WeeklyReview = {
    ...period,
    headline: story.headline,
    synthesis: story.sentences.join(' '),
    remark: story.remark,
    actions: [sport.action, story.action].filter((a): a is string => !!a),
    worked: [],
    stuck: [],
    facts: story.facts,
    source: 'app',
    createdMs: now.getTime(),
    kind,
    sport,
  };
  await saveWeeklyReview(review);
  return review;
}

export type LoadedSynthesis = { synthesis: ProgramSynthesis; week: number; of: number; next: { step: Milestone; by: string } | null };

/**
 * Synthèse de la semaine finie du programme ; null avant la fin de la première semaine, après la fin, pendant une
 * période, ou sans programme.
 */
export async function loadProgramSynthesis(now: Date = new Date()): Promise<LoadedSynthesis | null> {
  const today = dayKey(now);
  const { active } = await loadPrograms(today);
  if (!active) return null;
  const { plan } = active;
  const from = addDays(startOfWeek(today), -7);
  const index = plan.weeks.findIndex((w) => w.monday === from);
  if (index < 0) return null;
  const loaded = await loadProgramWeek(active, today, now);
  if (!loaded || loaded.view.paused) return null;
  const state = loaded.view.past.find((w) => w.week.monday === from);
  if (!state) return null;
  await writeDueSportReviews(now, () => undefined).catch(() => undefined);
  const first = await firstDay();
  if (first === null) return null;
  const week = { from, to: addDays(from, 6) };
  const wanted = addDays(week.to, -7 * (2 * SETTINGS.sportReview.weeks + 1) - MARGIN_DAYS);
  const data = await loadReviewData(first > wanted ? first : wanted, now);
  const facts = {
    planned: state.sessions.length,
    done: state.sessions.filter(isServed).length,
    extra: state.extras.filter((x) => !isTaggedDay(x.day, loaded.inputs.periods)).length,
    longMissed: state.sessions.some((s) => s.kind === 'long' && !isServed(s)),
  };
  const { activities, strength } = loaded.inputs;
  const step = plan.milestones.find((m) => {
    const phase = plan.phases.find((p) => p.key === m.phase);
    return m.by >= today && phase && milestoneState(m, phase.start, activities, today, strength) !== 'done';
  });
  return {
    synthesis: buildProgramSynthesis(data, week, facts, await loadTrackedActions()),
    week: index + 1,
    of: plan.weeks.length,
    next: step ? { step, by: step.by } : null,
  };
}

/** Seul le dernier bilan de chaque type peut être réécrit : les actions des suivants en dépendent. */
export const canUpdate = (r: Pick<SportReview, 'id'>, now: Date): boolean =>
  lastPeriods(dayKey(now)).some(({ kind, period }) => sportReviewId(kind, period) === r.id);

/** « Mettre à jour » : réécrit le bilan avec les données d'aujourd'hui. */
export async function updateSportReview(review: SportReview, now: Date = new Date()): Promise<SportReview | null> {
  const first = await firstDay();
  if (first === null) return review;
  const data = await loadReviewData(dataFrom(first, review.kind, review.period.from), now);
  await write(data, review.kind, review.period, dayKey(now), now, review);
  return loadSportReview(review.id);
}
