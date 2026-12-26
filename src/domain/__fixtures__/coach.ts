// Données FICTIVES pour les tests et le banc d'essai du coach. Aucune vraie donnée de santé.
// Semaine fictive : HRV en baisse, sommeil court, charge en hausse, protéines sous la cible.

import type { CoachInputs, CoachProgram } from '../coachContext';
import type { CoachExperiments } from '../coachExperiments';
import { addDays } from '../dates';
import { buildPlan, type SummitAnswers } from '../program';
import { programWeekView, type ProgramWeekInputs } from '../programWeek';
import type { EffortTarget } from '../effortTarget';
import { targetProgress } from '../nutrition';
import { buildRecap } from '../recap';
import { proteinMeals } from '../proteinMeals';
import { cityById, daylightOn } from '../daylight';
import { fatTrend, waistTrend, type BodyMeasure } from '../bodyMeasures';
import { buildSleepPrep } from '../sleepPrep';
import { series } from './nights';

export const COACH_TODAY = '2026-11-08';

/** 60 nuits : 53 nuits habituelles, puis 7 nuits plus difficiles (dont 3 sous 6 h). */
const LAST_WEEK_SLEEP = [350, 420, 340, 450, 355, 400, 380];
export const COACH_NIGHTS = series(COACH_TODAY, 60, (i) =>
  i < 53
    ? { hrvMs: 48 + (i % 5), restingHr: 52 + (i % 3), asleepMinutes: 430 + (i % 4) * 10 }
    : { hrvMs: 40 + (i % 3), restingHr: 56, asleepMinutes: LAST_WEEK_SLEEP[i - 53] },
);

export function coachInputs(overrides: Partial<CoachInputs> = {}): CoachInputs {
  return {
    today: COACH_TODAY,
    nights: COACH_NIGHTS,
    recap: buildRecap(COACH_NIGHTS, COACH_TODAY),
    load: { state: 'ok', acute: 71, chronic: 50, ratio: 1.42, status: 'rising', sessions7d: 5, sessionsWithoutHr: 0, estimated7d: 0 },
    nutrition: {
      date: '2026-11-07',
      day: { date: '2026-11-07', energyKcal: 2350, proteinG: 118, carbsG: 260, fatG: 80, meals: 4, origins: ['exemple.suivi.macro'] },
      protein: targetProgress(118, 140),
      calories: targetProgress(2350, 2600),
      proteinDaysBelow: 4,
      proteinDaysKnown: 7,
    },
    week: { weekStart: '2026-11-02', sessions: 5, sessionsTarget: 4, zone2Minutes: 45, zone2Target: 120, zone2Reached: false },
    strength: [
      { exercise: 'squat', current: 112, trend: 'rising', weekly: [] },
      { exercise: 'bench', current: 84, trend: 'stagnant', weekly: [] },
      { exercise: 'deadlift', current: 138, trend: 'steady', weekly: [] },
    ],
    body: {
      average7d: 78.4,
      trendKgPerWeek: 0.18,
      trend: 'slow-gain',
      targetKg: 80,
      gapToTarget: -1.6,
      sentence: 'Prise lente et force en hausse : monte tes protéines pour que la prise soit surtout du muscle.',
    },
    alerts: [
      {
        date: '2026-11-08',
        level: 'watch',
        title: 'Charge en hausse',
        finding: 'Ratio de charge 7 j / 28 j à 1,42, au-dessus de 1,3.',
        cause: '5 séances cette semaine pour 4 visées.',
        action: 'Une séance légère ou de mobilité demain.',
      },
    ],
    links: [
      {
        strength: 'moderate',
        favorable: false,
        days: 34,
        sentence: 'Les soirs de séance après 20 h, ta HRV de la nuit est inférieure de 12 % en moyenne.',
        action: 'Place tes séances intenses avant 20 h quand c’est possible.',
      },
    ],
    // Lot 6 : dette de sommeil et heure de coucher conseillée (sommeil visé de 7 h 30).
    sleepPrep: buildSleepPrep(COACH_NIGHTS, COACH_TODAY, [], 450),
    // Lot 6, étape 2 : 4 repas hier (Suivi macro), 2 repas protéinés pour un poids moyen de 78,4 kg (seuil 31 g).
    proteinMeals: proteinMeals(
      [[8, 25], [12, 40], [16, 13], [20, 40]].map(([hour, g]) => ({
        start: new Date(2026, 10, 7, hour, 0).getTime(),
        energyKcal: 500,
        proteinG: g,
        carbsG: 50,
        fatG: 15,
        origin: 'exemple.suivi.macro',
      })),
      '2026-11-07',
      78.4,
    ),
    // Lot 6, étape 4 : durée du jour à Paris au 8 novembre (heure d'hiver).
    daylight: daylightOn(COACH_TODAY, cityById('paris'), 60),
    // Lot 6, étape 3 : tour de taille en baisse de 2 cm en un mois, masse grasse sans assez de saisies.
    bodyMeasures: {
      fat: fatTrend([], COACH_TODAY),
      waist: waistTrend(
        [
          { kind: 'waist', date: '2026-10-08', value: 86 },
          { kind: 'waist', date: '2026-11-05', value: 84 },
        ] satisfies BodyMeasure[],
        COACH_TODAY,
      ),
    },
    ...overrides,
  };
}

/** Lot 5e : expérience fictive en cours (comptages seulement) et cible d'effort fictive. */
export const COACH_EXPERIMENTS: CoachExperiments = {
  running: { kind: 'caffeine', hour: 14, day: 8, total: 20, withDays: 4, withoutDays: 3, removed: 1, paused: false },
  finished: [],
};

export const COACH_EFFORT_TARGET: EffortTarget = {
  state: 'ok',
  low: 30,
  high: 50,
  done: 0,
  minutesLow: 25,
  minutesHigh: 40,
  progress: 'none',
  band: 'mid',
  score: 46,
  capped: false,
  gaugeMax: 70,
  detail: { base: 50, acuteYesterday: 70, factors: [0.6, 1], cap: 60, rawLow: 30, rawHigh: 50, rawDone: 0, perModerateMinute: 1.2 },
};

/** Programme fictif, commencé 5 semaines plus tôt ; aucune activité faite sauf demande. */
export function coachProgram(offsetWeeks = 5, periods: ProgramWeekInputs['periods'] = []): CoachProgram {
  const answers: SummitAnswers = {
    name: 'Sommet fictif', date: addDays(COACH_TODAY, 130), altitudeM: 4000, days: 2, climbM: 1000, hours: 5, weekdays: [2, 3, 4, 6], longDay: 6,
    kept: [], unavailable: [], pain: 'none', medicalOk: true, guide: 'yes', longestMinutes: 240, altitudeExperience: 'several',
    gear: true, climbPlaces: ['stairs'], relief: 'some', packKg: 8,
  };
  const plan = buildPlan(answers, { weeklyMinutes: 200, longestWalk: 120, types: [] }, addDays(COACH_TODAY, -7 * offsetWeeks))!;
  const inputs: ProgramWeekInputs = { activities: [], periods, links: new Map(), moves: new Map(), strength: [], zones: new Map(), efforts: new Map() };
  return { answers, plan, view: programWeekView(plan, answers, inputs, COACH_TODAY < plan.start ? plan.start : COACH_TODAY, COACH_TODAY)! };
}
