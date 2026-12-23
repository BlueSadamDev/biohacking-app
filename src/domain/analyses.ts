// Analyses calculées en silence (lot 5b, étape 4 ; docs/PREUVES.md). Calculs purs, une fois par jour.
// Visibles seulement dans Contrôle des données jusqu'au lot 5c. Liste fermée, dans cet ordre :
// 1. Forme / fatigue (L1) ; 2. Calories de maintien (L12) ; 3. Validation du score (L16) ;
// 4. Alcool et caféine à conditions égales (L4, L5) ; 5. Repas tardif (L10) ;
// 6. Séance intense finie moins d'une heure avant le coucher (L3) ; 7. Écran du soir → coucher (L9) ;
// 8. Durée du jour → sommeil (L13).
// Chaque estimation part de la valeur de départ du référentiel (settings.evidence), corrigée par mes données
// (mise à jour bayésienne) ; fourchette à 95 % ; certitude en mots ; garde-fou de plausibilité.

import { bedtimeMinutes } from './alerts';
import type { DailyWeight } from './daily';
import { cityById, dayLengthMinutes, type City } from './daylight';
import { addDays } from './dates';
import { behaviorStatus, type BehaviorLog } from './journal';
import type { ExerciseSession } from './load';
import type { NightValue, Sample } from './nightly';
import type { DayNutrition } from './nutrition';
import { isTaggedDay, type Period } from './periods';
import { computeRecovery } from './recovery';
import { SETTINGS, type Settings } from './settings';
import {
  blockBootstrap,
  fitBanister,
  interval95,
  linearRegression,
  mean,
  pearson,
  posterior,
  sd,
  type Normal,
} from './stats';
import { estimateOneRepMax, type StrengthEntry } from './strength';

export type AnalysisId =
  | 'fitness-fatigue'
  | 'maintenance'
  | 'score-validation'
  | 'alcohol-caffeine'
  | 'late-meal'
  | 'late-intense-session'
  | 'screen-bedtime'
  | 'daylength';

export type Certainty = 'faible' | 'moyenne' | 'forte';

export type AnalysisEstimate = {
  key: string;
  estimate: number;
  low: number;
  high: number;
  certainty: Certainty;
  /** Sens contraire à une preuve forte (docs/PREUVES.md, section 5). */
  unexpected: boolean;
  /** Effet tiré des seules données, avant la valeur de départ (comportements ; absent des calculs anciens). */
  data?: number;
  /** Lot 6b : autres habitudes prises en compte, et effet sur les mêmes jours sans elles. */
  others?: HabitId[];
  before?: number;
  /** Lot 6b : habitude presque toujours présente avec celle-ci : effet impossible à attribuer. */
  linkedWith?: HabitId;
};

/** Habitudes analysées « à conditions égales » (mêmes identifiants que les expériences F11). */
export type HabitId = 'alcohol' | 'caffeine' | 'late-meal' | 'late-session';

/** Deux habitudes inséparables ; `share` : part du temps où elles vont ensemble. */
export type LinkedHabits = { habits: [HabitId, HabitId]; share: number };

export type AnalysisResult = {
  id: AnalysisId;
  /** Fiche du référentiel (« L4, L5 »). */
  sheet: string;
  /** 'waiting' : pas encore assez de jours (n sur N) ; 'computed' : estimations disponibles. */
  status: 'waiting' | 'computed';
  days: number;
  /** Comportements et séances tardives : jours « oui » parmi les jours étudiés (absent sinon, ou calcul ancien). */
  yes?: number;
  required: number;
  /** Un résultat de sens inattendu demande deux fois plus de jours : il attend, signalé ici. */
  unexpected: boolean;
  /** Raison d'attente autre que le nombre de jours (profil cardiaque incomplet, charge non fiable…). */
  blocked?: 'profile' | 'load' | 'range';
  /** Ce qui manque encore quand les jours suffisent (pesées, jours « oui » ou « non »). */
  missing?: { kind: 'weighings' | 'yes' | 'no'; have: number; need: number };
  estimates: AnalysisEstimate[];
  /** Lot 6b : paires inséparables qui touchent cette analyse. */
  linked?: LinkedHabits[];
};

export type AnalysisInputs = {
  nights: NightValue[];
  /** Charge par jour (null : profil incomplet ou charge non fiable). */
  dailyLoad: Map<string, number> | null;
  loadBlocked?: 'profile' | 'load';
  nutrition: Map<string, DayNutrition>;
  weights: Map<string, DailyWeight>;
  behaviorLog: BehaviorLog;
  /** Énergie ressentie du journal du matin, par date (1 à 5). */
  energy: Map<string, number>;
  strength: StrengthEntry[];
  /** Activités (fusionnées) et FC des activités, pour les séances intenses tardives. */
  sessions: ExerciseSession[];
  samples: Sample[];
  hrMax: number | null;
  periods: readonly Period[];
  /** Lot 6, étape 4 : minutes d'écran du soir par jour (le soir du jour J, avant la nuit J + 1) ; absent = aucune réponse. */
  screenMinutes?: Map<string, number>;
  /** Lot 6, étape 4 : ville du calcul de la durée du jour (Paris si absente). */
  city?: City;
  today: string;
};

const HABITS: readonly HabitId[] = ['alcohol', 'caffeine', 'late-meal', 'late-session'];

/** Habitude présente le jour J (nuit suivante `n1`) : oui, non, ou null si inconnue. */
type Exposure = (habit: HabitId, day: string, n1: NightValue) => boolean | null;

function exposureOf(input: AnalysisInputs, settings: Settings): Exposure {
  const ends = intenseSessionEnds(input.sessions, input.samples, input.hrMax, settings);
  return (habit, day, n1) => {
    if (habit === 'late-session') return ends ? lateIntenseSession(ends, n1.sleep.start, settings) : null;
    const id = habit === 'late-meal' ? settings.journal.lateMealBehaviorId : habit;
    const s = behaviorStatus(input.behaviorLog, day, id);
    return s === 'unknown' ? null : s === 'yes';
  };
}

/** Paires d'habitudes presque toujours présentes ensemble (assez de jours connus et de « oui » pour chacune). */
function linkedHabits(input: AnalysisInputs, exposure: Exposure, settings: Settings): LinkedHabits[] {
  const a = settings.analyses;
  const nightByDate = new Map(input.nights.map((n) => [n.date, n]));
  const days = studyDays(input, settings).flatMap((day) => {
    const n1 = nightByDate.get(addDays(day, 1));
    return n1 ? [{ day, n1 }] : [];
  });
  return HABITS.flatMap((x, i) =>
    HABITS.slice(i + 1).flatMap((y): LinkedHabits[] => {
      const known = days.flatMap(({ day, n1 }) => {
        const p = exposure(x, day, n1);
        const q = exposure(y, day, n1);
        return p === null || q === null ? [] : [{ p, q }];
      });
      const yesX = known.filter((d) => d.p).length;
      const yesY = known.filter((d) => d.q).length;
      if (known.length < a.behaviorMinDays || yesX < a.behaviorMinYes || yesY < a.behaviorMinYes) return [];
      const share = known.filter((d) => d.p && d.q).length / known.filter((d) => d.p || d.q).length;
      return share > a.linkedShare ? [{ habits: [x, y], share }] : [];
    }),
  );
}

// ---------------------------------------------------------------------------
// Outils communs
// ---------------------------------------------------------------------------

function certaintyOf(z: number, settings: Settings): Certainty {
  const a = settings.analyses;
  return z >= a.strongZ ? 'forte' : z >= a.moderateZ ? 'moyenne' : 'faible';
}

/** Estimation finale à partir de la loi a posteriori ; `expected` : sens attendu (garde-fou) ou null. */
function fromPosterior(key: string, post: Normal, expected: 1 | -1 | null, settings: Settings): AnalysisEstimate {
  const { low, high } = interval95(post);
  const z = post.sd > 0 ? Math.abs(post.mean) / post.sd : 0;
  const sign = low > 0 ? 1 : high < 0 ? -1 : 0;
  return {
    key,
    estimate: post.mean,
    low,
    high,
    certainty: certaintyOf(z, settings),
    unexpected: expected !== null && sign !== 0 && sign !== expected,
  };
}

type Row = { x: number[]; y: number };

/**
 * Effet « à conditions égales » de la colonne `col` (régression ridge sur `rows`), fourchette par
 * bootstrap par blocs de 7 jours, puis mise à jour bayésienne avec la valeur de départ.
 */
function adjustedEffect(key: string, rows: Row[], col: number, prior: Normal, expected: 1 | -1 | null, settings: Settings): AnalysisEstimate | null {
  const a = settings.analyses;
  const fit = linearRegression(rows.map((r) => r.x), rows.map((r) => r.y), a.ridgeLambda);
  if (!fit) return null;
  const ci = blockBootstrap(
    rows,
    (sample) => linearRegression(sample.map((r) => r.x), sample.map((r) => r.y), a.ridgeLambda)?.coefficients[col] ?? null,
    { resamples: a.bootstrapResamples, seed: 1 },
  );
  if (!ci) return null;
  const se = Math.max((ci.high - ci.low) / 3.92, 1e-9);
  const post = posterior(prior, fit.coefficients[col], se, fit.residualSd, settings.evidence.priorWeightDays);
  return { ...fromPosterior(key, post, expected, settings), data: fit.coefficients[col] };
}

/** Jours étudiés : les 90 derniers jours non étiquetés dont la nuit suivante existe. */
function studyDays(input: AnalysisInputs, settings: Settings): string[] {
  const days: string[] = [];
  for (let i = settings.correlations.windowDays; i >= 1; i--) {
    const day = addDays(input.today, -i);
    if (!isTaggedDay(day, input.periods) && !isTaggedDay(addDays(day, 1), input.periods)) days.push(day);
  }
  return days;
}

/** Conditions égales : heure du coucher (heures après 18 h), charge du jour (/100), veille de jour libre. */
function controls(input: AnalysisInputs, day: string, night: NightValue): number[] {
  const weekday = new Date(`${day}T12:00:00`).getDay();
  return [bedtimeMinutes(night.sleep.start) / 60, (input.dailyLoad?.get(day) ?? 0) / 100, weekday === 5 || weekday === 6 ? 1 : 0];
}

function finish(result: Omit<AnalysisResult, 'status' | 'unexpected'>, settings: Settings): AnalysisResult {
  const unexpected = result.estimates.some((e) => e.unexpected);
  const required = unexpected ? result.required * settings.analyses.unexpectedFactor : result.required;
  const ready = !result.blocked && result.days >= required && result.estimates.length > 0;
  // Ce qui manque n'est utile que si les jours suffisent et que le calcul attend encore.
  const missing = !ready && result.days >= required ? result.missing : undefined;
  return { ...result, required, unexpected, missing, status: ready ? 'computed' : 'waiting', estimates: ready ? result.estimates : [] };
}

// ---------------------------------------------------------------------------
// 1. Forme / fatigue (L1)
// ---------------------------------------------------------------------------

/**
 * Certitude de la durée de fatigue : d'après le gain de prévision sur les jours de vérification, mais au plus
 * « faible » quand la fourchette est trop large ou que l'estimation tombe au bord des durées testées (lot 5c).
 */
export function fitnessCertainty(
  gain: number,
  fatigueDays: number,
  range: { low: number; high: number },
  settings: Settings = SETTINGS,
): Certainty {
  const a = settings.analyses;
  const grid = settings.evidence.fitnessFatigue.fatigueGrid;
  const atEdge = fatigueDays <= Math.min(...grid) || fatigueDays >= Math.max(...grid);
  if (atEdge || range.high - range.low > a.fitnessMaxRangeDays) return 'faible';
  return gain >= a.fitnessStrongGain ? 'forte' : gain >= a.fitnessModerateGain ? 'moyenne' : 'faible';
}

export function fitnessFatigueAnalysis(input: AnalysisInputs, settings: Settings = SETTINGS): AnalysisResult {
  const f = settings.evidence.fitnessFatigue;
  const base = { id: 'fitness-fatigue' as const, sheet: 'L1', required: f.minDays };
  if (!input.dailyLoad) return finish({ ...base, days: 0, blocked: input.loadBlocked ?? 'profile', estimates: [] }, settings);
  const nightByDate = new Map(input.nights.map((n) => [n.date, n]));
  const window = f.minDays * 2;
  const days = Array.from({ length: window }, (_, i) => addDays(input.today, -(window - 1 - i)));
  const loads = days.map((d) => (isTaggedDay(d, input.periods) ? 0 : (input.dailyLoad!.get(d) ?? 0)));
  const outcome = days.map((d) => (isTaggedDay(d, input.periods) ? null : (nightByDate.get(d)?.lnRmssd ?? null)));
  const measured = outcome.filter((v) => v !== null).length;
  const fit = measured >= f.minDays ? fitBanister(loads, outcome, { fatigue: f.fatigueGrid, fitness: f.fitnessGrid }, f.holdoutShare) : null;
  const estimates: AnalysisEstimate[] = [];
  if (fit) {
    const gain = fit.baselineRmse > 0 ? 1 - fit.holdoutRmse / fit.baselineRmse : 0;
    estimates.push({
      key: 'fatigueDays',
      estimate: fit.fatigueDays,
      low: fit.fatigueRange.low,
      high: fit.fatigueRange.high,
      certainty: fitnessCertainty(gain, fit.fatigueDays, fit.fatigueRange, settings),
      // Garde-fou : la fatigue doit baisser la VFC (coefficient de la fatigue positif).
      unexpected: fit.coefficients[2] < 0,
    });
  }
  return finish({ ...base, days: measured, estimates }, settings);
}

// ---------------------------------------------------------------------------
// 2. Calories de maintien (L12)
// ---------------------------------------------------------------------------

export function maintenanceAnalysis(input: AnalysisInputs, settings: Settings = SETTINGS): AnalysisResult {
  const m = settings.evidence.maintenance;
  const a = settings.analyses;
  const days = Array.from({ length: m.windowDays }, (_, i) => addDays(input.today, -(m.windowDays - i))).filter(
    (d) => !isTaggedDay(d, input.periods),
  );
  const kcals = days.map((d) => input.nutrition.get(d)).filter((n): n is DayNutrition => !!n && n.energyKcal !== null);
  const median = (() => {
    const v = kcals.map((n) => n.energyKcal as number).sort((x, y) => x - y);
    return v.length ? v[v.length >> 1] : 0;
  })();
  // Jours exclus : saisie incomplète (moins de 2 repas, ou moins de la moitié de la médiane).
  const complete = kcals.filter((n) => n.meals >= 2 && (n.energyKcal as number) >= median / 2);
  const weightDays = days.filter((d) => input.weights.has(d));
  const base = { id: 'maintenance' as const, sheet: 'L12', required: m.windowDaysMin };
  const estimates: AnalysisEstimate[] = [];
  const missing =
    weightDays.length < a.maintenanceMinWeighings
      ? { kind: 'weighings' as const, have: weightDays.length, need: a.maintenanceMinWeighings }
      : undefined;
  if (complete.length >= m.windowDaysMin && !missing) {
    // Tendance du poids : droite ajustée sur les pesées de la fenêtre (le lissage du poids). Ajustée sur les
    // pesées brutes plutôt que sur une moyenne mobile : la fourchette reste honnête (une moyenne mobile
    // rend les jours dépendants entre eux et rétrécit faussement la fourchette).
    const x = weightDays.map((d) => [1, (new Date(`${d}T12:00:00`).getTime() - new Date(`${days[0]}T12:00:00`).getTime()) / 86_400_000]);
    const fit = linearRegression(x, weightDays.map((d) => input.weights.get(d)!.kg));
    const intakes = complete.map((n) => n.energyKcal as number);
    const intake = mean(intakes);
    const intakeSe = sd(intakes) / Math.sqrt(intakes.length);
    if (fit && fit.standardErrors[1] !== null) {
      const slope = fit.coefficients[1];
      const se = fit.standardErrors[1] as number;
      // Fourchette : pente du poids à ± 1,96 erreur type, énergie d'un kg de 1 800 à 9 400 kcal, et
      // incertitude de la moyenne des calories mangées.
      const combos = [slope - 1.96 * se, slope + 1.96 * se].flatMap((s) =>
        [m.kcalPerKgLow, m.kcalPerKgHigh].flatMap((k) => [intake - 1.96 * intakeSe - s * k, intake + 1.96 * intakeSe - s * k]),
      );
      const estimate = intake - slope * m.kcalPerKg;
      const low = Math.min(estimate, ...combos);
      const high = Math.max(estimate, ...combos);
      const width = high - low;
      estimates.push({
        key: 'maintenanceKcal',
        estimate,
        low,
        high,
        certainty: width <= a.maintenanceStrongWidth ? 'forte' : width <= a.maintenanceModerateWidth ? 'moyenne' : 'faible',
        unexpected: false,
      });
    }
  }
  return finish({ ...base, days: complete.length, missing, estimates }, settings);
}

// ---------------------------------------------------------------------------
// 3. Validation du score de récupération (L16)
// ---------------------------------------------------------------------------

/** Corrélation avec fourchette (transformation de Fisher), corrigée par la valeur de départ. */
function correlationEstimate(key: string, x: number[], y: number[], prior: Normal, settings: Settings): AnalysisEstimate | null {
  const r = pearson(x, y);
  if (r === null || x.length < 4) return null;
  const z = Math.atanh(Math.max(-0.999, Math.min(0.999, r)));
  const priorZ = { mean: Math.atanh(prior.mean), sd: prior.sd };
  const post = posterior(priorZ, z, 1 / Math.sqrt(x.length - 3), 1, settings.evidence.priorWeightDays);
  const e = fromPosterior(key, post, null, settings);
  return { ...e, estimate: Math.tanh(e.estimate), low: Math.tanh(e.low), high: Math.tanh(e.high) };
}

export function scoreValidationAnalysis(input: AnalysisInputs, settings: Settings = SETTINGS): AnalysisResult {
  const a = settings.analyses;
  const days = studyDays(input, settings).map((d) => addDays(d, 1));
  const energyPairs = days
    .map((d) => ({ score: computeRecovery(input.nights, d, settings).score, energy: input.energy.get(d) }))
    .filter((p): p is { score: number; energy: number } => p.score !== null && p.energy !== undefined);

  // Force : écart (%) du 1RM d'une séance à la moyenne des séances précédentes du même exercice.
  const strengthPairs: { score: number; deviation: number }[] = [];
  const done = input.strength.filter((e) => !e.skipped && e.loadKg !== null && e.reps !== null).sort((x, y) => x.date.localeCompare(y.date));
  for (const [i, e] of done.entries()) {
    const previous = done.slice(0, i).filter((p) => p.exercise === e.exercise).slice(-a.strengthTrendSessions);
    if (previous.length < a.strengthTrendSessions) continue;
    const trend = mean(previous.map((p) => estimateOneRepMax(p.loadKg as number, p.reps as number)));
    const score = computeRecovery(input.nights, e.date, settings).score;
    if (score === null || trend <= 0) continue;
    strengthPairs.push({ score, deviation: ((estimateOneRepMax(e.loadKg as number, e.reps as number) - trend) / trend) * 100 });
  }

  const estimates: AnalysisEstimate[] = [];
  if (energyPairs.length >= a.scoreEnergyMinDays) {
    const e = correlationEstimate('scoreEnergy', energyPairs.map((p) => p.score), energyPairs.map((p) => p.energy), a.scoreEnergyPrior, settings);
    if (e) estimates.push(e);
  }
  if (strengthPairs.length >= a.scoreStrengthMinSessions) {
    const e = correlationEstimate('scoreStrength', strengthPairs.map((p) => p.score), strengthPairs.map((p) => p.deviation), a.scoreStrengthPrior, settings);
    if (e) estimates.push(e);
  }
  return finish({ id: 'score-validation', sheet: 'L16', required: a.scoreEnergyMinDays, days: energyPairs.length, estimates }, settings);
}

// ---------------------------------------------------------------------------
// 4 à 6. Comportements et séances tardives, à conditions égales
// ---------------------------------------------------------------------------

type Outcome = { key: string; value: (night1: NightValue, night2: NightValue | undefined) => number | null; prior: Normal; expected: 1 | -1 | null };

/**
 * Effet d'une exposition (oui / non par jour J) sur les nuits suivantes, à conditions égales.
 * `exposure` renvoie null pour un jour inconnu (exclu).
 */
function exposureAnalysis(
  input: AnalysisInputs,
  id: AnalysisId,
  sheet: string,
  habit: HabitId,
  outcomes: Outcome[],
  settings: Settings,
  blocked?: 'profile',
): AnalysisResult {
  const a = settings.analyses;
  const exposure = exposureOf(input, settings);
  const linked = linkedHabits(input, exposure, settings).filter((p) => p.habits.includes(habit));
  const partners = linked.map((p) => p.habits.find((h) => h !== habit)!);
  const nightByDate = new Map(input.nights.map((n) => [n.date, n]));
  const rows: { day: string; exposed: boolean; c: number[]; n1: NightValue; n2?: NightValue }[] = [];
  for (const day of studyDays(input, settings)) {
    const n1 = nightByDate.get(addDays(day, 1));
    if (!n1) continue;
    // Séance tardive sans FC max : l'analyse est bloquée, les jours restent comptés.
    const exposed = exposure(habit, day, n1) ?? (habit === 'late-session' ? false : null);
    if (exposed === null) continue;
    rows.push({ day, exposed, c: controls(input, day, n1), n1, n2: nightByDate.get(addDays(day, 2)) });
  }
  const yes = rows.filter((r) => r.exposed).length;
  const no = rows.length - yes;
  const missing =
    yes < a.behaviorMinYes
      ? { kind: 'yes' as const, have: yes, need: a.behaviorMinYes }
      : no < a.behaviorMinYes
        ? { kind: 'no' as const, have: no, need: a.behaviorMinYes }
        : undefined;
  // Lot 6b : autres habitudes ajoutées aux conditions égales, tant qu'il reste assez de jours.
  const enough = (list: typeof rows, flags: boolean[]) => {
    const n = flags.filter(Boolean).length;
    return n >= a.behaviorMinYes && list.length - n >= a.behaviorMinYes;
  };
  let used = rows;
  const others: HabitId[] = [];
  for (const other of HABITS) {
    if (other === habit || partners.includes(other)) continue;
    const known = used.filter((r) => exposure(other, r.day, r.n1) !== null);
    if (known.length < a.behaviorMinDays) continue;
    if (!enough(known, known.map((r) => exposure(other, r.day, r.n1) === true)) || !enough(known, known.map((r) => r.exposed))) continue;
    used = known;
    others.push(other);
  }
  const extra = (r: (typeof rows)[number]) => others.map((o) => (exposure(o, r.day, r.n1) ? 1 : 0));

  const estimates: AnalysisEstimate[] = [];
  if (!blocked && rows.length >= a.behaviorMinDays && yes >= a.behaviorMinYes && rows.length - yes >= a.behaviorMinYes) {
    for (const o of outcomes) {
      const dataOf = (list: typeof rows, withOthers: boolean) =>
        list
          .map((r) => ({ x: [1, r.exposed ? 1 : 0, ...r.c, ...(withOthers ? extra(r) : [])], y: o.value(r.n1, r.n2) }))
          .filter((r): r is Row => r.y !== null && Number.isFinite(r.y));
      const effect = (data: Row[]) => (data.length < a.behaviorMinDays ? null : adjustedEffect(o.key, data, 1, o.prior, o.expected, settings));
      // Sans assez de jours avec les autres habitudes, le calcul sans elles est gardé.
      const together = others.length ? effect(dataOf(used, true)) : null;
      const before = together ? effect(dataOf(used, false)) : null;
      const e = together && before ? { ...together, others, before: before.estimate } : effect(dataOf(rows, false));
      if (e) estimates.push(partners.length ? { ...e, linkedWith: partners[0] } : e);
    }
  }
  const result = finish({ id, sheet, required: a.behaviorMinDays, days: rows.length, yes, blocked, missing, estimates }, settings);
  return linked.length ? { ...result, linked } : result;
}

const hrv1 = (n1: NightValue) => n1.hrvMs;
const rhr1 = (n1: NightValue) => n1.restingHr;
const sleep1 = (n1: NightValue) => n1.asleepMinutes;

export function alcoholCaffeineAnalysis(input: AnalysisInputs, settings: Settings = SETTINGS): AnalysisResult {
  const ev = settings.evidence;
  const alcohol = exposureAnalysis(
    input,
    'alcohol-caffeine',
    'L4, L5',
    'alcohol',
    [
      { key: 'alcoholHrv', value: hrv1, prior: ev.alcohol.hrvMs, expected: -1 },
      { key: 'alcoholNightHr', value: rhr1, prior: ev.alcohol.nightHrBpm, expected: 1 },
      { key: 'alcoholSleep', value: sleep1, prior: ev.alcohol.sleepMin, expected: null },
      { key: 'alcoholHrvDay2', value: (_n1, n2) => n2?.hrvMs ?? null, prior: ev.alcohol.hrvMsDay2, expected: null },
    ],
    settings,
  );
  const caffeine = exposureAnalysis(
    input,
    'alcohol-caffeine',
    'L4, L5',
    'caffeine',
    [
      { key: 'caffeineSleep', value: sleep1, prior: ev.caffeineLate.sleepMin, expected: -1 },
      { key: 'caffeineHrv', value: hrv1, prior: ev.caffeineLate.hrvMs, expected: null },
    ],
    settings,
  );
  // Une seule carte : les deux comportements ; « calculée » dès que l'un des deux l'est. Jours et jours
  // nécessaires : ceux du comportement le plus noté (garde-fou compris).
  const computed = [alcohol, caffeine].filter((r) => r.status === 'computed');
  const main = alcohol.days >= caffeine.days ? alcohol : caffeine;
  return {
    id: 'alcohol-caffeine',
    sheet: 'L4, L5',
    status: computed.length ? 'computed' : 'waiting',
    days: main.days,
    yes: main.yes,
    required: main.required,
    missing: computed.length ? undefined : main.missing,
    unexpected: alcohol.unexpected || caffeine.unexpected,
    estimates: computed.flatMap((r) => r.estimates),
    linked: [...(alcohol.linked ?? []), ...(caffeine.linked ?? [])].filter(
      (p, i, all) => all.findIndex((q) => q.habits.join() === p.habits.join()) === i,
    ),
  };
}

export function lateMealAnalysis(input: AnalysisInputs, settings: Settings = SETTINGS): AnalysisResult {
  const ev = settings.evidence;
  return exposureAnalysis(
    input,
    'late-meal',
    'L10',
    'late-meal',
    [
      { key: 'lateMealNightHr', value: rhr1, prior: ev.lateMeal.nightHrBpm, expected: null },
      { key: 'lateMealHrv', value: hrv1, prior: ev.lateMeal.hrvMs, expected: null },
    ],
    settings,
  );
}

/**
 * Fins des activités intenses (L3, décision du 1er décembre 2026) : FC moyenne d'au moins
 * `intenseHrMaxShare` de la FC max. Calculé une seule fois (mesures triées, parcours unique).
 * null sans FC max.
 */
export function intenseSessionEnds(
  sessions: readonly ExerciseSession[],
  samples: readonly Sample[],
  hrMax: number | null,
  settings: Settings = SETTINGS,
): number[] | null {
  if (hrMax === null) return null;
  const sorted = [...samples].sort((a, b) => a.time - b.time);
  const ends: number[] = [];
  for (const s of sessions) {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid].time < s.start) lo = mid + 1;
      else hi = mid;
    }
    let sum = 0;
    let count = 0;
    for (let i = lo; i < sorted.length && sorted[i].time <= s.end; i++) {
      sum += sorted[i].value;
      count++;
    }
    if (count > 0 && sum / count >= settings.evidence.lateIntenseSession.intenseHrMaxShare * hrMax) ends.push(s.end);
  }
  return ends;
}

/** Une activité intense s'est terminée moins de `minutesBeforeBed` avant ce coucher. */
export function lateIntenseSession(intenseEnds: readonly number[], bedtime: number, settings: Settings = SETTINGS): boolean {
  const limit = settings.evidence.lateIntenseSession.minutesBeforeBed * 60_000;
  return intenseEnds.some((end) => end <= bedtime && bedtime - end <= limit);
}

export function lateIntenseSessionAnalysis(input: AnalysisInputs, settings: Settings = SETTINGS): AnalysisResult {
  const ev = settings.evidence.lateIntenseSession;
  return exposureAnalysis(
    input,
    'late-intense-session',
    'L3',
    'late-session',
    [
      { key: 'lateSessionSleep', value: sleep1, prior: ev.sleepMin, expected: null },
      { key: 'lateSessionHrv', value: hrv1, prior: ev.hrvMs, expected: null },
    ],
    settings,
    input.hrMax === null ? 'profile' : undefined,
  );
}

// ---------------------------------------------------------------------------
// 7. Écran du soir → coucher → sommeil (L9, lot 6 étape 4)
// ---------------------------------------------------------------------------

/**
 * Chaque heure d'écran après 21 h retarde-t-elle le coucher (minutes par heure) ? Et, à heure de coucher égale,
 * le sommeil change-t-il ? Conditions égales : charge du jour, veille de jour libre. Les soirs sans réponse au
 * journal (ni mesure) sont exclus.
 */
export function screenBedtimeAnalysis(input: AnalysisInputs, settings: Settings = SETTINGS): AnalysisResult {
  const ev = settings.evidence.screen;
  const nightByDate = new Map(input.nights.map((n) => [n.date, n]));
  const screens = input.screenMinutes ?? new Map<string, number>();
  type ScreenRow = { hours: number; bed: number; load: number; free: number; sleep: number | null };
  const rows: ScreenRow[] = [];
  for (const day of studyDays(input, settings)) {
    const minutes = screens.get(day);
    const n1 = nightByDate.get(addDays(day, 1));
    if (minutes === undefined || !n1) continue;
    const weekday = new Date(`${day}T12:00:00`).getDay();
    rows.push({
      hours: minutes / 60,
      bed: bedtimeMinutes(n1.sleep.start),
      load: (input.dailyLoad?.get(day) ?? 0) / 100,
      free: weekday === 5 || weekday === 6 ? 1 : 0,
      sleep: n1.asleepMinutes,
    });
  }
  const estimates: AnalysisEstimate[] = [];
  if (rows.length >= ev.minDays) {
    const bedtime = adjustedEffect('screenBedtime', rows.map((r) => ({ x: [1, r.hours, r.load, r.free], y: r.bed })), 1, ev.bedtimeMinPerHour, 1, settings);
    if (bedtime) estimates.push(bedtime);
    const withSleep = rows.filter((r): r is ScreenRow & { sleep: number } => r.sleep !== null);
    if (withSleep.length >= ev.minDays) {
      const direct = adjustedEffect(
        'screenSleep',
        withSleep.map((r) => ({ x: [1, r.hours, r.bed / 60, r.load, r.free], y: r.sleep })),
        1,
        ev.directSleepMin,
        null,
        settings,
      );
      if (direct) estimates.push(direct);
    }
  }
  return finish({ id: 'screen-bedtime', sheet: 'L9', required: ev.minDays, days: rows.length, estimates }, settings);
}

// ---------------------------------------------------------------------------
// 8. Durée du jour → sommeil (L13, lot 6 étape 4)
// ---------------------------------------------------------------------------

/**
 * Minutes de sommeil par heure de jour en plus. Résultat seulement après `minDays` nuits couvrant au moins
 * `minRangeHours` heures d'écart de durée du jour (donc plusieurs mois) ; la nuit est celle qui suit le jour.
 */
export function daylengthAnalysis(input: AnalysisInputs, settings: Settings = SETTINGS): AnalysisResult {
  const ev = settings.evidence.daylength;
  const city = input.city ?? cityById(settings.daylight.defaultCity, settings);
  const since = addDays(input.today, -365);
  type DayRow = { hours: number; free: number; sleep: number };
  const rows: DayRow[] = [];
  for (const n of input.nights) {
    if (n.date < since || n.date > input.today || isTaggedDay(n.date, input.periods) || n.asleepMinutes === null) continue;
    const length = dayLengthMinutes(n.date, city, settings);
    if (length === null) continue;
    const weekday = new Date(`${addDays(n.date, -1)}T12:00:00`).getDay();
    rows.push({ hours: length / 60, free: weekday === 5 || weekday === 6 ? 1 : 0, sleep: n.asleepMinutes });
  }
  const range = rows.length > 0 ? Math.max(...rows.map((r) => r.hours)) - Math.min(...rows.map((r) => r.hours)) : 0;
  const enoughDays = rows.length >= ev.minDays;
  const estimates: AnalysisEstimate[] = [];
  if (enoughDays && range >= ev.minRangeHours) {
    const e = adjustedEffect('daylengthSleep', rows.map((r) => ({ x: [1, r.hours, r.free], y: r.sleep })), 1, ev.sleepMinPerHour, null, settings);
    if (e) estimates.push(e);
  }
  return finish(
    { id: 'daylength', sheet: 'L13', required: ev.minDays, days: rows.length, blocked: enoughDays && range < ev.minRangeHours ? 'range' : undefined, estimates },
    settings,
  );
}

/** Les huit analyses, dans l'ordre de la liste fermée. */
export function runAnalyses(input: AnalysisInputs, settings: Settings = SETTINGS): AnalysisResult[] {
  return [
    fitnessFatigueAnalysis(input, settings),
    maintenanceAnalysis(input, settings),
    scoreValidationAnalysis(input, settings),
    alcoholCaffeineAnalysis(input, settings),
    lateMealAnalysis(input, settings),
    lateIntenseSessionAnalysis(input, settings),
    screenBedtimeAnalysis(input, settings),
    daylengthAnalysis(input, settings),
  ];
}
