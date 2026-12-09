// Expériences (lot 5e, cahier des charges F11). Calculs purs, sans interface.
//
// Une expérience compare des jours « avec » et des jours « sans » un comportement, tirés au sort :
// - tirage par blocs de 4 jours (2 « avec », 2 « sans », ordre au hasard), à partir d'une graine enregistrée :
//   la même graine redonne toujours le même tirage ;
// - chaque jour non étiqueté (période, F7) reçoit la consigne suivante du tirage ; un jour étiqueté n'en reçoit
//   pas et ne fait pas avancer le tirage (les jours prévus sont reportés après la période) ;
// - valeur d'un jour J : mesure de la nuit qui suit (datée J + 1), en écart à la moyenne des 30 nuits
//   précédentes (comme les liens observés du lot 5b) ;
// - résultat : effet = moyenne « avec » − moyenne « sans », fourchette par bootstrap, valeur p par test de
//   permutation fait séparément parmi les jours de semaine et les veilles de jour libre (L6), certitude en mots.
// Aucun résultat n'est présenté comme une preuve ni comme un diagnostic : l'affichage (étape 2) le rappelle.

import { bedtimeMinutes } from './alerts';
import { lateIntenseSession } from './analyses';
import { addDays } from './dates';
import { behaviorStatus, type BehaviorLog } from './journal';
import type { NightValue } from './nightly';
import { isTaggedDay, withoutTaggedNights, type Period } from './periods';
import { SETTINGS, type Settings } from './settings';
import { blockBootstrap, mean, sd, seededRandom, stratifiedPermutationTest } from './stats';

export type ExperimentKind = Settings['experiments']['kinds'][number];
export type Metric = 'sleep' | 'hrv' | 'nightHr' | 'bedtime';
export type Arm = 'with' | 'without';
export type ExperimentStatus = 'running' | 'finished' | 'stopped';

export type Certainty = 'strong' | 'probable' | 'no-effect' | 'inconclusive';

export type ExperimentResult =
  | { status: 'not-enough'; withDays: number; withoutDays: number; removed: RemovedCounts }
  | {
      status: 'computed';
      metric: Metric;
      /** Moyenne « avec » − moyenne « sans », dans l'unité de la mesure (minutes, ms, bpm). */
      effect: number;
      /** Écart moyen à la norme des jours « avec » et des jours « sans » (barres de l'écran Résultat). */
      withMean: number;
      withoutMean: number;
      low: number;
      high: number;
      p: number;
      minEffect: number;
      certainty: Certainty;
      /** Sens contraire à une preuve forte (docs/PREUVES.md, §5). */
      unexpected: boolean;
      /** Plus d'un quart des jours retirés : consigne non suivie. */
      fragile: boolean;
      withDays: number;
      withoutDays: number;
      removed: RemovedCounts;
      /** Mesures d'information (sans verdict) : écart moyen « avec » − « sans ». */
      info: { metric: Metric; effect: number; days: number }[];
    };

export type Experiment = {
  id: string;
  kind: ExperimentKind;
  /** Caféine : heure testée (12, 14 ou 16) ; null pour les autres. */
  hour: number | null;
  seed: number;
  /** Premier jour de l'expérience (le lendemain du lancement). */
  start: string;
  /** Jours prévus au lancement (20 ; 42 pour la séance intense tardive). */
  plannedDays: number;
  extended: boolean;
  /** Premier jour de la prolongation (null : pas prolongée) : les jours d'avant, après la fin prévue, sont sans consigne. */
  extendedFrom: string | null;
  status: ExperimentStatus;
  /** Jour de fin (terminée) ou d'arrêt ; null en cours. */
  end: string | null;
  result: ExperimentResult | null;
};

/** Réponse à « Consigne d'hier suivie ? » (null : pas de réponse). */
export type DayAnswer = { followed: boolean | null; source: 'manual' | 'deduced' | null };

export type RemovedReason = 'not-followed' | 'unknown' | 'period' | 'no-session' | 'no-measure';
export type RemovedCounts = Record<RemovedReason, number>;

const noRemoved = (): RemovedCounts => ({ 'not-followed': 0, unknown: 0, period: 0, 'no-session': 0, 'no-measure': 0 });

// ---------------------------------------------------------------------------
// Tirage
// ---------------------------------------------------------------------------

/** Graine d'une nouvelle expérience (entier positif). */
export function newSeed(now = Date.now()): number {
  return (Math.floor(now / 1000) % 2147483646) + 1;
}

/**
 * Tirage de `length` consignes : blocs de `blockSize` jours (moitié « avec », moitié « sans », ordre au hasard),
 * puis un dernier bloc plus court s'il reste des jours. Les blocs sont tirés dans l'ordre : un tirage plus long
 * commence toujours par le tirage plus court (même graine), ce qui permet la prolongation.
 */
export function drawPlan(seed: number, length: number, settings: Settings = SETTINGS): Arm[] {
  const size = settings.experiments.blockSize;
  const random = seededRandom(seed);
  const plan: Arm[] = [];
  while (plan.length < length) {
    const n = Math.min(size, length - plan.length);
    const block: Arm[] = Array.from({ length: n }, (_, i) => (i < Math.ceil(n / 2) ? 'with' : 'without'));
    // Bloc impair (jamais avec les durées prévues) : le jour en trop est tiré au sort lui aussi.
    if (n % 2 === 1 && random() < 0.5) block[Math.floor(n / 2)] = 'without';
    for (let i = block.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [block[i], block[j]] = [block[j], block[i]];
    }
    plan.push(...block);
  }
  return plan;
}

/** Jours prévus en tout (prolongation comprise). */
export function totalDays(experiment: Pick<Experiment, 'plannedDays' | 'extended'>, settings: Settings = SETTINGS): number {
  return experiment.plannedDays + (experiment.extended ? settings.experiments.extensionDays : 0);
}

/** Jours prévus au lancement d'une expérience. */
export function plannedDaysFor(kind: ExperimentKind, settings: Settings = SETTINGS): number {
  return kind === 'late-session' ? settings.experiments.sessionMaxDays : settings.experiments.plannedDays;
}

// ---------------------------------------------------------------------------
// Calendrier
// ---------------------------------------------------------------------------

export type ScheduledDay = { date: string; arm: Arm | null; /** Rang dans le tirage (0 = premier), null en pause. */ index: number | null };

export type Schedule = {
  days: ScheduledDay[];
  /** Consigne d'aujourd'hui ; null en pause, avant le début ou après la fin. */
  todayArm: Arm | null;
  /** Jours de consigne déjà donnés (aujourd'hui compris). */
  assigned: number;
  total: number;
  /** Tous les jours prévus ont reçu leur consigne. */
  allAssigned: boolean;
  /** Dernier jour avec une consigne (null : aucun). */
  lastAssigned: string | null;
  paused: boolean;
  /** Jours de pause d'affilée jusqu'à aujourd'hui. */
  pauseDays: number;
  /** Pause plus longue que `maxPauseDays` : l'app propose d'arrêter. */
  longPause: boolean;
};

/**
 * Calendrier d'une expérience jusqu'à aujourd'hui (ou jusqu'à sa fin). Un jour étiqueté n'a pas de consigne et
 * ne consomme pas de tirage. Une expérience arrêtée ou terminée s'arrête à sa date de fin.
 */
export function experimentSchedule(
  experiment: Experiment,
  periods: readonly Period[],
  today: string,
  settings: Settings = SETTINGS,
): Schedule {
  const total = totalDays(experiment, settings);
  const plan = drawPlan(experiment.seed, total, settings);
  const last = experiment.end !== null && experiment.end < today ? experiment.end : today;
  const days: ScheduledDay[] = [];
  let index = 0;
  let pauseDays = 0;
  for (let day = experiment.start; day <= last && index < total; day = addDays(day, 1)) {
    // Entre la fin prévue et la prolongation : aucune consigne (ni pause).
    if (index >= experiment.plannedDays && experiment.extendedFrom !== null && day < experiment.extendedFrom) continue;
    if (isTaggedDay(day, periods)) {
      days.push({ date: day, arm: null, index: null });
      pauseDays++;
    } else {
      days.push({ date: day, arm: plan[index], index });
      index++;
      pauseDays = 0;
    }
  }
  const todayEntry = experiment.status === 'running' ? days.find((d) => d.date === today) : undefined;
  const lastAssigned = [...days].reverse().find((d) => d.arm !== null)?.date ?? null;
  const paused = experiment.status === 'running' && index < total && isTaggedDay(today, periods) && today >= experiment.start;
  return {
    days,
    todayArm: todayEntry?.arm ?? null,
    assigned: index,
    total,
    allAssigned: index >= total,
    lastAssigned,
    paused,
    pauseDays: paused ? pauseDays : 0,
    longPause: paused && pauseDays > settings.experiments.maxPauseDays,
  };
}

// ---------------------------------------------------------------------------
// Consigne suivie : déduction à partir des données existantes (pré-remplissage du journal, étape 2)
// ---------------------------------------------------------------------------

export type AdherenceInputs = {
  /** Journal (comportements), repas tardif calculé déjà fusionné (`withComputedLateMeal`). */
  behaviorLog: BehaviorLog;
  /** Minutes d'écran du soir par jour (réponse du journal si elle existe, sinon mesure du téléphone). */
  screenMinutes: ReadonlyMap<string, number>;
  /** Fins des activités intenses (L3) ; null : FC max inconnue. */
  intenseEnds: readonly number[] | null;
  /** Nuits (date du réveil). */
  nights: readonly NightValue[];
};

const yesNo = (log: BehaviorLog, day: string, id: string): boolean | null => {
  const s = behaviorStatus(log, day, id);
  return s === 'unknown' ? null : s === 'yes';
};

/** Activités intenses finies le jour `day` (avant minuit le lendemain). */
function intenseEndsOn(day: string, ends: readonly number[]): number[] {
  const [y, m, d] = day.split('-').map(Number);
  const from = new Date(y, m - 1, d).getTime();
  const to = new Date(y, m - 1, d + 1).getTime();
  return ends.filter((e) => e >= from && e < to);
}

/** Le jour `day` compte-t-il pour la séance intense tardive (au moins une activité intense) ? null : inconnu. */
export function hasIntenseSession(day: string, intenseEnds: readonly number[] | null): boolean | null {
  if (intenseEnds === null) return null;
  return intenseEndsOn(day, intenseEnds).length > 0;
}

/**
 * Consigne du jour `day` suivie, d'après les données : null quand elles ne permettent pas de le dire.
 * - Caféine : comportement « Caféine après 14 h ». À 14 h, coché = café pris (« avec » suivi, « sans » non suivi).
 *   À une autre heure, seulement ce qui s'en déduit sûrement.
 * - Alcool : comportement « Alcool » (« avec » sans alcool = non suivi).
 * - Dernier repas : repas tardif (journal, sinon calculé d'après Suivi macro).
 * - Écran : minutes après 21 h (« sans » suivi jusqu'à `screenToleranceMinutes`).
 * - Séance intense tardive : fin de la séance intense et coucher de la nuit qui suit.
 */
export function deduceFollowed(
  kind: ExperimentKind,
  hour: number | null,
  arm: Arm,
  day: string,
  inputs: AdherenceInputs,
  settings: Settings = SETTINGS,
): boolean | null {
  const e = settings.experiments;
  const withArm = arm === 'with';
  switch (kind) {
    case 'caffeine': {
      const after = yesNo(inputs.behaviorLog, day, 'caffeine');
      if (after === null) return null;
      const h = hour ?? e.caffeineDefaultHour;
      const ref = e.caffeineBehaviorHour;
      if (h === ref) return withArm ? after : !after;
      // Pas de caféine après 14 h → rien non plus après une heure plus tardive.
      if (!after && h > ref) return !withArm;
      // Caféine après 14 h → aussi après une heure plus matinale : un jour « sans » n'est pas suivi.
      if (after && h < ref && !withArm) return false;
      return null;
    }
    case 'alcohol': {
      const drank = yesNo(inputs.behaviorLog, day, 'alcohol');
      return drank === null ? null : withArm ? drank : !drank;
    }
    case 'late-meal': {
      const late = yesNo(inputs.behaviorLog, day, settings.journal.lateMealBehaviorId);
      return late === null ? null : withArm ? late : !late;
    }
    case 'screen': {
      const minutes = inputs.screenMinutes.get(day);
      if (minutes === undefined) return null;
      const none = minutes <= e.screenToleranceMinutes;
      return withArm ? !none : none;
    }
    case 'late-session': {
      if (inputs.intenseEnds === null) return null;
      const ends = intenseEndsOn(day, inputs.intenseEnds);
      const night = inputs.nights.find((n) => n.date === addDays(day, 1));
      if (ends.length === 0 || !night) return null;
      const bedtime = night.sleep.start;
      if (withArm) return lateIntenseSession(ends, bedtime, settings);
      const limit = e.earlySessionBeforeMinutes * 60_000;
      return ends.every((end) => bedtime - end >= limit);
    }
  }
}

// ---------------------------------------------------------------------------
// Valeur de chaque jour
// ---------------------------------------------------------------------------

function metricOf(night: NightValue, metric: Metric): number | null {
  switch (metric) {
    case 'sleep':
      return night.asleepMinutes;
    case 'hrv':
      return night.hrvMs;
    case 'nightHr':
      return night.restingHr;
    case 'bedtime':
      return bedtimeMinutes(night.sleep.start);
  }
}

/**
 * Écart de la nuit `date` à la moyenne des `normDays` nuits précédentes (au moins `normMinNights`), comme les
 * liens observés du lot 5b. `nights` : nuits déjà sans les jours étiquetés. null sans mesure ou sans norme.
 */
export function nightDeviation(nights: readonly NightValue[], date: string, metric: Metric, settings: Settings = SETTINGS): number | null {
  const c = settings.correlations;
  const night = nights.find((n) => n.date === date);
  const value = night ? metricOf(night, metric) : null;
  if (value === null) return null;
  const from = addDays(date, -c.normDays);
  const previous = nights
    .filter((n) => n.date >= from && n.date < date)
    .map((n) => metricOf(n, metric))
    .filter((v): v is number => v !== null);
  if (previous.length < c.normMinNights) return null;
  return value - mean(previous);
}

/** Veille de jour libre (vendredi, samedi) : même définition que les analyses du lot 5b. */
export function isFreeEve(day: string): boolean {
  const weekday = new Date(`${day}T12:00:00`).getDay();
  return weekday === 5 || weekday === 6;
}

export type DayEvaluation = {
  date: string;
  arm: Arm;
  /** Jour utilisé dans le calcul. */
  used: boolean;
  /** Raison du retrait ; null si utilisé ou si la nuit n'est pas encore arrivée (`pending`). */
  removed: RemovedReason | null;
  /** La nuit qui suit n'est pas encore là (ou pas encore passée) : ni utilisé, ni retiré. */
  pending: boolean;
  /** Écart de la mesure principale (jour utilisé). */
  value: number | null;
  freeEve: boolean;
};

export type EvaluationInputs = {
  nights: readonly NightValue[];
  periods: readonly Period[];
  /** Réponses enregistrées, par jour. */
  answers: ReadonlyMap<string, DayAnswer>;
  intenseEnds: readonly number[] | null;
  today: string;
};

/** Évalue chaque jour qui a reçu une consigne : utilisé, retiré (avec sa raison) ou en attente de la nuit. */
export function evaluateDays(
  experiment: Experiment,
  schedule: Schedule,
  inputs: EvaluationInputs,
  metric: Metric = SETTINGS.experiments.definitions[experiment.kind].primary,
  settings: Settings = SETTINGS,
): DayEvaluation[] {
  const nights = withoutTaggedNights([...inputs.nights], inputs.periods);
  const evaluations: DayEvaluation[] = [];
  for (const d of schedule.days) {
    if (d.arm === null) continue;
    const next = addDays(d.date, 1);
    const base = { date: d.date, arm: d.arm, freeEve: isFreeEve(d.date), value: null };
    if (isTaggedDay(next, inputs.periods)) {
      evaluations.push({ ...base, used: false, removed: 'period', pending: false });
      continue;
    }
    const followed = inputs.answers.get(d.date)?.followed ?? null;
    const hasNight = nights.some((n) => n.date === next);
    if (next > inputs.today || (!hasNight && next === inputs.today)) {
      // Nuit pas encore passée, ou pas encore synchronisée ce matin.
      evaluations.push({ ...base, used: false, removed: null, pending: true });
      continue;
    }
    if (experiment.kind === 'late-session' && hasIntenseSession(d.date, inputs.intenseEnds) === false) {
      evaluations.push({ ...base, used: false, removed: 'no-session', pending: false });
      continue;
    }
    if (followed === false) {
      evaluations.push({ ...base, used: false, removed: 'not-followed', pending: false });
      continue;
    }
    if (followed === null) {
      evaluations.push({ ...base, used: false, removed: 'unknown', pending: false });
      continue;
    }
    const value = nightDeviation(nights, next, metric, settings);
    if (value === null) {
      evaluations.push({ ...base, used: false, removed: 'no-measure', pending: false });
      continue;
    }
    evaluations.push({ ...base, used: true, removed: null, pending: false, value });
  }
  return evaluations;
}

export function countRemoved(evaluations: readonly DayEvaluation[]): RemovedCounts {
  const counts = noRemoved();
  for (const e of evaluations) if (e.removed) counts[e.removed]++;
  return counts;
}

// ---------------------------------------------------------------------------
// Avancement
// ---------------------------------------------------------------------------

export type Progress = {
  schedule: Schedule;
  evaluations: DayEvaluation[];
  withDays: number;
  withoutDays: number;
  removed: RemovedCounts;
  /** Le résultat peut être calculé (tous les jours prévus ont leur nuit, ou assez de jours pour la séance tardive). */
  complete: boolean;
};

export function experimentProgress(experiment: Experiment, inputs: EvaluationInputs, settings: Settings = SETTINGS): Progress {
  const schedule = experimentSchedule(experiment, inputs.periods, inputs.today, settings);
  const evaluations = evaluateDays(experiment, schedule, inputs, undefined, settings);
  const used = evaluations.filter((e) => e.used);
  const withDays = used.filter((e) => e.arm === 'with').length;
  const withoutDays = used.filter((e) => e.arm === 'without').length;
  const min = settings.experiments.minPerGroup;
  const nightsDone = schedule.allAssigned && evaluations.every((e) => !e.pending);
  const enough = experiment.kind === 'late-session' && withDays >= min && withoutDays >= min;
  return { schedule, evaluations, withDays, withoutDays, removed: countRemoved(evaluations), complete: nightsDone || enough };
}

/** Prolongation possible : une seule fois, quand il manque des jours (pas pour la séance tardive, déjà longue). */
export function canExtend(experiment: Experiment, result: ExperimentResult | null): boolean {
  return !experiment.extended && experiment.kind !== 'late-session' && result?.status === 'not-enough';
}

// ---------------------------------------------------------------------------
// Résultat
// ---------------------------------------------------------------------------

/**
 * Plus petit changement de VFC qui compte (M2) : `hrvSwcFactor` × écart-type de la moyenne glissante sur 7 nuits,
 * sur les `hrvSwcDays` nuits avant `before` ; à défaut, `hrvSwcFallbackPct` % de la moyenne.
 */
export function hrvSmallestChange(nights: readonly NightValue[], before: string, settings: Settings = SETTINGS): number | null {
  const from = addDays(before, -settings.experiments.hrvSwcDays);
  const values = nights
    .filter((n) => n.date >= from && n.date < before && n.hrvMs !== null)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((n) => n.hrvMs as number);
  if (values.length === 0) return null;
  const rolling: number[] = [];
  for (let i = 6; i < values.length; i++) rolling.push(mean(values.slice(i - 6, i + 1)));
  if (rolling.length >= 2) {
    const spread = sd(rolling);
    if (spread > 0) return settings.evidence.hrvSwcFactor * spread;
  }
  return (settings.evidence.hrvSwcFallbackPct / 100) * mean(values);
}

/** Taille d'effet qui compte pour une mesure. */
export function minEffectFor(metric: Metric, nights: readonly NightValue[], start: string, settings: Settings = SETTINGS): number | null {
  return metric === 'hrv' ? hrvSmallestChange(nights, start, settings) : settings.experiments.minEffect[metric];
}

/** Certitude en mots (F11). */
export function certaintyOf(effect: number, low: number, high: number, p: number, minEffect: number, settings: Settings = SETTINGS): Certainty {
  const e = settings.experiments;
  const big = Math.abs(effect) >= minEffect;
  if (big && p < e.strongP && (low > 0 || high < 0)) return 'strong';
  if (big && p < e.probableP) return 'probable';
  if (low >= -minEffect && high <= minEffect) return 'no-effect';
  return 'inconclusive';
}

function seedFor(experiment: Experiment, salt: number): number {
  return ((experiment.seed + salt * 7919) % 2147483646) + 1;
}

/** Écart moyen « avec » − « sans » sur des lignes (null si un groupe est vide). */
function diffOfMeans(rows: readonly { arm: Arm; value: number }[]): number | null {
  const w = rows.filter((r) => r.arm === 'with').map((r) => r.value);
  const wo = rows.filter((r) => r.arm === 'without').map((r) => r.value);
  return w.length && wo.length ? mean(w) - mean(wo) : null;
}

/**
 * Résultat d'une expérience, figé à sa fin. `not-enough` sous `minPerGroup` jours valables dans un groupe.
 * Les mesures d'information sont calculées sur les mêmes jours (consigne suivie), sans verdict.
 */
export function experimentResult(experiment: Experiment, inputs: EvaluationInputs, settings: Settings = SETTINGS): ExperimentResult {
  const e = settings.experiments;
  const definition = e.definitions[experiment.kind];
  const progress = experimentProgress(experiment, inputs, settings);
  const used = progress.evaluations.filter((d): d is DayEvaluation & { value: number } => d.used && d.value !== null);
  const removed = progress.removed;
  if (progress.withDays < e.minPerGroup || progress.withoutDays < e.minPerGroup) {
    return { status: 'not-enough', withDays: progress.withDays, withoutDays: progress.withoutDays, removed };
  }
  const nights = withoutTaggedNights([...inputs.nights], inputs.periods);
  const minEffect = minEffectFor(definition.primary, nights, experiment.start, settings) ?? Number.POSITIVE_INFINITY;
  const rows = used.map((d) => ({ arm: d.arm, value: d.value }));
  const effect = diffOfMeans(rows) as number;
  const ci = blockBootstrap(rows, (sample) => diffOfMeans(sample), { blockSize: 1, resamples: e.resamples, seed: seedFor(experiment, 1) }) ?? {
    low: effect,
    high: effect,
  };
  const strata = [false, true].map((free) => ({
    study: used.filter((d) => d.freeEve === free && d.arm === 'with').map((d) => d.value),
    reference: used.filter((d) => d.freeEve === free && d.arm === 'without').map((d) => d.value),
  }));
  const p = stratifiedPermutationTest(strata, { permutations: e.permutations, seed: seedFor(experiment, 2) });
  const certainty = certaintyOf(effect, ci.low, ci.high, p, minEffect, settings);
  const shown = certainty === 'strong' || certainty === 'probable';
  const unexpected = shown && definition.expectedSign !== null && Math.sign(effect) === -definition.expectedSign;
  const notFollowed = removed['not-followed'];
  const fragile = notFollowed / (used.length + notFollowed) > e.maxNotFollowedShare;
  const info = definition.info.map((metric) => {
    const values = progress.evaluations
      .filter((d) => d.used)
      .flatMap((d) => {
        const v = nightDeviation(nights, addDays(d.date, 1), metric, settings);
        return v === null ? [] : [{ arm: d.arm, value: v }];
      });
    return { metric, effect: diffOfMeans(values), days: values.length };
  });
  return {
    status: 'computed',
    metric: definition.primary,
    effect,
    withMean: mean(rows.filter((r) => r.arm === 'with').map((r) => r.value)),
    withoutMean: mean(rows.filter((r) => r.arm === 'without').map((r) => r.value)),
    low: ci.low,
    high: ci.high,
    p,
    minEffect: Number.isFinite(minEffect) ? minEffect : 0,
    certainty,
    unexpected,
    fragile,
    withDays: progress.withDays,
    withoutDays: progress.withoutDays,
    removed,
    info: info.filter((i): i is { metric: Metric; effect: number; days: number } => i.effect !== null),
  };
}

// ---------------------------------------------------------------------------
// Heure limite de la caféine
// ---------------------------------------------------------------------------

/**
 * Heure à proposer pour l'expérience caféine suivante : pas d'effet notable → l'heure plus tardive ;
 * effet (« net » ou « probable », sommeil plus court) → l'heure plus matinale ; sinon la même heure.
 * null : plus d'heure à tester dans ce sens.
 */
export function nextCaffeineHour(hour: number, result: ExperimentResult | null, settings: Settings = SETTINGS): number | null {
  const hours = [...settings.experiments.caffeineHours].sort((a, b) => a - b);
  const i = hours.indexOf(hour);
  if (i < 0 || !result || result.status !== 'computed') return hour;
  if (result.certainty === 'no-effect') return hours[i + 1] ?? null;
  if ((result.certainty === 'strong' || result.certainty === 'probable') && result.effect < 0) return hours[i - 1] ?? null;
  return hour;
}

/** Heure limite retenue : la plus tardive testée sans effet notable ; null si aucune. */
export function caffeineLimit(experiments: readonly Experiment[]): number | null {
  const ok = experiments
    .filter((x) => x.kind === 'caffeine' && x.hour !== null && x.result?.status === 'computed' && x.result.certainty === 'no-effect')
    .map((x) => x.hour as number);
  return ok.length ? Math.max(...ok) : null;
}

/** Heures entre l'heure limite et le coucher moyen (`bedtime` : minutes après 18 h). */
export function hoursBeforeBedtime(limitHour: number, bedtime: number): number {
  const bed = 18 * 60 + bedtime;
  return Math.round(((bed - limitHour * 60) / 60) * 2) / 2;
}
