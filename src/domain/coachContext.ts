// Coach IA (lot 4, étape C2) : résumé chiffré donné au coach. C'est sa SEULE source de chiffres.
// Le coach ne calcule rien : ce résumé reprend les résultats des calculs de l'app (récap, normes,
// charge, zones, nutrition, force, poids, alertes, liens observés, expériences, cible d'effort) et y joint le verdict déjà
// calculé (« sous la cible », « dans ta plage normale »…), écrit en phrases courtes pour un petit
// modèle. Une donnée absente est écrite « non disponible », jamais inventée.

import type { Alert, SelectedAlert } from './alerts';
import { bedtimeMinutes, LEVEL_LABEL } from './alerts';
import type { BodyComposition, WeightTrend } from './bodyComposition';
import type { Link } from './correlations';
import type { Journey } from './insights';
import { experimentFacts, experimentsLine, type CoachExperiments } from './coachExperiments';
import { extractNumbers } from './coachNumbers';
import type { EffortTarget } from './effortTarget';
import type { ProteinMeals } from './proteinMeals';
import type { FatTrend, WaistTrend } from './bodyMeasures';
import type { Daylight } from './daylight';
import type { SleepPrep } from './sleepPrep';
import { addDays } from './dates';
import type { LoadStatus, LoadSummary } from './load';
import type { NightValue } from './nightly';
import { mean, nightsBetween, type NormPosition } from './norms';
import { behaviorFactText, type BehaviorFact } from './journal';
import { periodLength, periodOn, taggedDaysBetween, type Period } from './periods';
import type { NutritionDayView } from './nutrition';
import { computeRecovery } from './recovery';
import type { MorningRecap } from './recap';
import { SETTINGS, type Settings } from './settings';
import { EXERCISE_LABEL, type ExerciseProgress, type StrengthTrend } from './strength';
import { countOf, hoursMinutes } from './texts/common';
import { clock, PROPOSAL } from './texts/experiments';
import { programNow, type Plan, type ProgramAnswers } from './program';
import { isServed, stillPlanned, type ProgramWeekView } from './programWeek';
import { fullDate, PHASES, WEEKDAYS } from './texts/program';
import { plannedDetail, plannedTitle, VERDICT_TEXT } from './texts/programWeek';
import { DISCOVERIES, insightRange, insightSentence } from './texts/insights';
import { SPORT_RECOVERY } from './texts/sportRecovery';
import type { Proposal } from './proposal';
import type { SportRecovery } from './sportRecovery';
import { bodyCoachFacts } from './texts/bodyMeasures';
import { daylightChange } from './texts/daylight';
import { plainText } from './texts/markup';
import { loadComparison, loadPercent } from './texts/today';
import type { WeekActivity } from './zones';

/** Écart signé au rythme habituel : 0,8 → « −20 % », 1,3 → « +30 % ». */
const signedPct = (ratio: number) => {
  const p = loadPercent(ratio);
  return `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p)} %`;
};

/** Ce que le coach reçoit : uniquement des résultats déjà calculés par l'app. */
export type CoachInputs = {
  today: string;
  nights: NightValue[];
  recap: MorningRecap;
  load: LoadSummary | null;
  /** FC max des Réglages (ou d'après l'âge) : fourchette de la zone 2 en battements. */
  hrMax?: number | null;
  /** Nutrition d'hier (avec le compte des jours sous la cible sur 7 jours). */
  nutrition: NutritionDayView | null;
  week: (Pick<WeekActivity, 'weekStart' | 'sessions' | 'zone2Minutes' | 'zone2Target' | 'zone2Reached'> & { sessionsTarget: number }) | null;
  strength: ExerciseProgress[];
  body: (Pick<BodyComposition, 'average7d' | 'trendKgPerWeek' | 'trend' | 'targetKg' | 'gapToTarget' | 'sentence'> & Partial<Pick<BodyComposition, 'weighings'>>) | null;
  alerts: (Pick<Alert, 'date' | 'level' | 'title' | 'finding' | 'cause' | 'action'> & Partial<Pick<SelectedAlert, 'persistent'>>)[];
  links: Pick<Link, 'strength' | 'favorable' | 'days' | 'sentence' | 'action'>[];
  /** Périodes (lot 5a) : période en cours et jours exclus des 7 derniers jours. */
  periods?: readonly Period[];
  /** Journal du matin (lot 5a) : comportements des 7 derniers jours, déjà comptés par l'app. */
  behaviors?: BehaviorFact[];
  /** Découvertes (lot 5c) : liens probables ou confirmés des analyses, avec leur dernière estimation. */
  discoveries?: (Pick<Journey, 'estimateKey' | 'status' | 'last'> & Partial<Pick<Journey, 'unexpected'>>)[];
  /** Lot 5e : expérience en cours (comptages seulement, jamais l'effet) et résultats terminés. */
  experiments?: CoachExperiments | null;
  /** Lot 5e : cible d'effort du jour (recalculée, jamais enregistrée). */
  effortTarget?: EffortTarget | null;
  /** Lot 6 : préparation de la nuit (dette de sommeil, heure de coucher conseillée), recalculée, jamais enregistrée. */
  sleepPrep?: SleepPrep | null;
  /** Lot 6, étape 2 : repas protéinés d'hier (recalculés, jamais enregistrés). */
  proteinMeals?: ProteinMeals | null;
  /** Lot 6, étape 3 : masse grasse et tour de taille (tendances calculées par l'app, jamais enregistrées). */
  /** Lot 6, étape 4 : lever, coucher et durée du jour à la ville des Réglages (recalculés, jamais enregistrés). */
  daylight?: Daylight | null;
  /** Lot 6b : expérience proposée (jamais lancée sans accord) et récupération par sport, recalculées. */
  proposal?: Proposal | null;
  sportRecovery?: readonly SportRecovery[];
  bodyMeasures?: { fat: FatTrend; waist: WaistTrend } | null;
  /** Lot 7 : programme en cours et sa semaine (faits écrits par l'app). */
  program?: CoachProgram | null;
};

export type SectionKey =
  | 'calibration'
  | 'recovery'
  | 'sleep'
  | 'hrv'
  | 'restingHr'
  | 'load'
  | 'zone2'
  | 'nutrition'
  | 'strength'
  | 'weight'
  | 'alerts'
  | 'links'
  | 'period'
  | 'behaviors'
  | 'discoveries'
  | 'experiments'
  | 'effortTarget'
  | 'sleepPrep'
  | 'proposal'
  | 'sportRecovery'
  | 'program';

export type CoachSection = {
  key: SectionKey;
  title: string;
  available: boolean;
  /** Phrase(s) donnée(s) au modèle. */
  line: string;
  /** Mêmes informations en valeurs brutes (objet JSON du résumé). */
  values: Record<string, number | string | boolean | null>;
  /** Rubrique sans verdict possible : ce qui manque (« il faut une pesée récente… »). */
  missing?: string;
};

export type CoachContext = {
  date: string;
  calibrating: boolean;
  sections: CoachSection[];
  /** Texte complet donné au modèle. */
  text: string;
  /** Nombres que le coach a le droit d'écrire (tous ceux du texte). */
  numbers: number[];
};

const NA = 'non disponible';

/** Nombre à la française, sans zéro inutile : 6.4 → « 6,4 », 7.0 → « 7 ». */
export function fr(value: number, digits = 1): string {
  return String(Number(value.toFixed(digits))).replace('.', ',');
}

const hours = (minutes: number) => fr(minutes / 60, 1);

function trendWord(diff: number, margin: number): 'en hausse' | 'en baisse' | 'stable' {
  if (diff > margin) return 'en hausse';
  if (diff < -margin) return 'en baisse';
  return 'stable';
}

const POSITION: Record<NormPosition, string> = {
  below: 'sous ta norme',
  within: 'dans ta norme',
  above: 'au-dessus de ta norme',
};

const LOAD_STATUS: Record<LoadStatus, string> = {
  under: 'en baisse',
  balanced: 'équilibrée',
  rising: 'en hausse',
  high: 'trop élevée',
};

function strengthTrend(trend: StrengthTrend, s: Settings): string {
  switch (trend) {
    case 'rising':
      return 'en hausse';
    case 'falling':
      return 'en baisse';
    case 'stagnant':
      return `stagnation, pas de record depuis ${Math.round(s.strength.stagnationDays / 7)} semaines`;
    case 'steady':
      return 'stable';
    case 'insufficient':
      return 'pas assez de séances saisies pour une tendance';
  }
}

const WEIGHT_TREND: Record<WeightTrend, string> = {
  loss: 'en baisse',
  stable: 'stable',
  'slow-gain': 'en hausse lente',
  'fast-gain': 'en hausse rapide',
};

function section(key: SectionKey, title: string, line: string | null, values: CoachSection['values'] = {}): CoachSection {
  return { key, title, available: line !== null, line: `${title} : ${line ?? NA}.`, values };
}

/** Score de récupération moyen sur les `days` derniers jours (jours calculables seulement). */
function meanScore(nights: NightValue[], today: string, days: number, settings: Settings): { mean: number | null; days: number } {
  const scores = Array.from({ length: days }, (_, i) => computeRecovery(nights, addDays(today, -i), settings).score).filter(
    (s): s is number => s !== null,
  );
  return { mean: scores.length >= settings.coach.context.minNights ? mean(scores) : null, days: scores.length };
}

function recoverySection(i: CoachInputs, s: Settings): CoachSection {
  const c = s.coach.context;
  const score = i.recap.recovery.score;
  const short = meanScore(i.nights, i.today, c.shortDays, s);
  const long = meanScore(i.nights, i.today, c.longDays, s);
  if (score === null && short.mean === null) return section('recovery', 'Récupération', null);
  const parts: string[] = [];
  if (score !== null) {
    parts.push(
      i.recap.calibration.done
        ? `score de ${score} sur 100 aujourd’hui (${i.recap.recommendation.status.toLowerCase()})`
        : `score de ${score} sur 100 aujourd’hui (calibration en cours : pas encore comparé à ta norme)`,
    );
  }
  if (short.mean !== null) parts.push(`moyenne ${Math.round(short.mean)} sur ${c.shortDays} jours`);
  if (long.mean !== null) parts.push(`moyenne ${Math.round(long.mean)} sur ${c.longDays} jours`);
  const trend = short.mean !== null && long.mean !== null ? trendWord(short.mean - long.mean, c.recoveryTrendPoints) : null;
  if (trend) parts.push(trend);
  return section('recovery', 'Récupération', parts.join(', '), {
    score,
    status: i.recap.calibration.done ? i.recap.recommendation.status : null,
    mean7d: short.mean === null ? null : Math.round(short.mean),
    mean30d: long.mean === null ? null : Math.round(long.mean),
    trend,
  });
}

function sleepSection(i: CoachInputs, s: Settings): CoachSection {
  const c = s.coach.context;
  const minutesOf = (days: number) => nightsBetween(i.nights, addDays(i.today, -(days - 1)), i.today).map((n) => n.asleepMinutes);
  const short = minutesOf(c.shortDays);
  const long = minutesOf(c.longDays);
  if (short.length < c.minNights) return section('sleep', 'Sommeil', null);
  const shortMean = mean(short)!;
  const longMean = long.length >= c.minNights ? mean(long) : null;
  const shortNights = short.filter((m) => m < s.alerts.sleepShortMinutes).length;
  const parts = [`${hours(shortMean)} h par nuit en moyenne sur ${c.shortDays} jours`];
  if (longMean !== null) parts.push(`${hours(longMean)} h sur ${c.longDays} jours`);
  parts.push(
    `${shortNights} nuit${shortNights > 1 ? 's' : ''} sous ${hours(s.alerts.sleepShortMinutes)} h sur les ${short.length} dernières`,
  );
  const belowTarget = shortMean < s.recovery.sleepTargetMinutes;
  parts.push(
    belowTarget
      ? `sous la durée visée de ${hours(s.recovery.sleepTargetMinutes)} h`
      : `durée visée de ${hours(s.recovery.sleepTargetMinutes)} h atteinte`,
  );
  const trend = longMean !== null ? trendWord(shortMean - longMean, c.sleepTrendMinutes) : null;
  if (trend) parts.push(`${trend} par rapport à d’habitude`);
  return section('sleep', 'Sommeil', parts.join(', '), {
    minutes7d: Math.round(shortMean),
    targetMinutes: s.recovery.sleepTargetMinutes,
    hours7d: Number(hours(shortMean).replace(',', '.')),
    hours30d: longMean === null ? null : Number(hours(longMean).replace(',', '.')),
    shortNights7d: shortNights,
    belowTarget,
    trend,
    ...bedtimeValues(i, s),
  });
}

/**
 * Couchers des dernières nuits, pour la réponse écrite « Mon coucher est-il régulier ? » (même fenêtre que l'alerte
 * « Coucher irrégulier »). Valeurs seulement : la phrase donnée au modèle ne change pas. Heures en minutes après minuit.
 */
function bedtimeValues(i: CoachInputs, s: Settings): Record<string, number | string | null> {
  const from = addDays(i.today, -(s.alerts.bedtimeWindowNights - 1));
  const beds = nightsBetween(i.nights, from, i.today).map((n) => ({ date: n.date, at: bedtimeMinutes(n.sleep.start) }));
  if (beds.length === 0) return { bedNights: 0 };
  const sorted = beds.map((b) => b.at).sort((a, b) => a - b);
  const half = sorted.length >> 1;
  const usual = sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
  const far = beds.reduce((a, b) => (Math.abs(b.at - usual) > Math.abs(a.at - usual) ? b : a));
  const clockMinutes = (at: number) => Math.round(at + 18 * 60) % 1440;
  // La nuit est datée du matin : le coucher a eu lieu la veille au soir.
  const [y, m, d] = addDays(far.date, -1).split('-').map(Number);
  return {
    bedNights: beds.length,
    bedSpreadMinutes: Math.round(sorted[sorted.length - 1] - sorted[0]),
    bedUsualMinutes: clockMinutes(usual),
    bedFarMinutes: clockMinutes(far.at),
    bedFarDay: WEEKDAYS[new Date(y, m - 1, d, 12).getDay()].toLowerCase(),
  };
}

function hrvSection(i: CoachInputs, s: Settings): CoachSection {
  const h = i.recap.hrv;
  if (h.shortMean === null) return section('hrv', 'HRV de la nuit', null);
  const ms = Math.round(Math.exp(h.shortMean));
  const parts = [`${ms} ms en moyenne sur ${s.norms.hrvShortWindowDays} jours`];
  const values: CoachSection['values'] = { ms7d: ms, low: null, high: null, position: null };
  // Pendant la calibration, la norme repose sur trop peu de nuits : ni norme ni jugement.
  if (!i.recap.calibration.done) {
    parts.push('calibration en cours : pas encore de norme ni de jugement');
  } else if (h.baseline) {
    const low = Math.round(Math.exp(h.baseline.low));
    const high = Math.round(Math.exp(h.baseline.high));
    parts.push(`norme de ${low} à ${high} ms`);
    Object.assign(values, { low, high });
    if (h.position) {
      parts.push(POSITION[h.position]);
      values.position = h.position;
    }
  }
  return section('hrv', 'HRV de la nuit', parts.join(', '), values);
}

function restingHrSection(i: CoachInputs, s: Settings): CoachSection {
  const r = i.recap.restingHr;
  if (r.tonight === null) return section('restingHr', 'FC au repos', null);
  const parts = [`${Math.round(r.tonight)} bpm cette nuit`];
  if (r.baselineMean !== null && r.delta !== null) {
    parts.push(`moyenne ${Math.round(r.baselineMean)} bpm sur ${s.norms.restingHrBaselineDays} jours`);
    const d = Math.round(r.delta);
    if (Math.abs(r.delta) < s.coach.context.restingHrUsualBpm) parts.push('comme d’habitude');
    else parts.push(`${Math.abs(d)} bpm ${d > 0 ? 'au-dessus' : 'en dessous'} de ta moyenne sur ${s.norms.restingHrBaselineDays} jours`);
  }
  return section('restingHr', 'FC au repos', parts.join(', '), {
    tonight: Math.round(r.tonight),
    mean30d: r.baselineMean === null ? null : Math.round(r.baselineMean),
    delta: r.delta === null ? null : Math.round(r.delta),
  });
}

function loadSection(i: CoachInputs, s: Settings): CoachSection {
  const l = i.load;
  const title = 'Charge d’entraînement';
  if (!l) return section('load', title, null);
  switch (l.state) {
    case 'profile-missing':
      return section('load', title, `${NA} (sexe ou FC max à renseigner dans les Réglages)`, { state: l.state });
    case 'calibrating':
      return section('load', title, `calibration en cours (${l.days} jours sur ${l.required})`, { state: l.state });
    case 'no-load':
      return section('load', title, `aucune séance avec fréquence cardiaque sur les 7 derniers jours (${countOf(l.sessions7d, 'séance')} au total)`, {
        state: l.state,
        sessions7d: l.sessions7d,
      });
    case 'unreliable':
      // Comme « profil incomplet » : aucun chiffre de charge donné au coach, donc aucun verdict de charge.
      return section('load', title, `${NA} (trop de séances sans fréquence cardiaque)`, { state: l.state });
    case 'ok':
      return section(
        'load',
        title,
        `ces derniers jours, tu t’entraînes ${plainText(loadComparison(l.ratio))}, charge ${LOAD_STATUS[l.status]} (équilibrée entre ${signedPct(
          s.load.underMax,
        )} et ${signedPct(s.load.balancedMax)} par rapport à ton rythme habituel, trop élevée au-delà de ${signedPct(s.load.highMin)}), ${countOf(
          l.sessions7d,
          'séance',
        )} sur les 7 derniers jours`,
        { ratio: Number(l.ratio.toFixed(2)), status: l.status, sessions7d: l.sessions7d },
      );
  }
}

function zone2Section(i: CoachInputs, s: Settings): CoachSection {
  const w = i.week;
  const title = 'Activité de la semaine';
  // Fourchette de la zone 2 en battements, d'après la FC max (réponse « Quelles activités comptent en zone 2 ? »).
  const [low, high] = s.heartZones.lowerBounds;
  const range = {
    zone2LowBpm: i.hrMax ? Math.round(i.hrMax * low) : null,
    zone2HighBpm: i.hrMax ? Math.round(i.hrMax * high) : null,
  };
  if (!w) return section('zone2', title, null, range);
  const parts = [`${w.sessions} séance${w.sessions > 1 ? 's' : ''} depuis lundi pour ${w.sessionsTarget} visées par semaine`];
  if (w.zone2Minutes === null) parts.push(`zone 2 ${NA} (FC max inconnue)`);
  else
    parts.push(
      `${Math.round(w.zone2Minutes)} min en zone 2 pour ${w.zone2Target} min visées (${w.zone2Reached ? 'cible atteinte' : 'sous la cible'})`,
    );
  return section('zone2', title, parts.join(', '), {
    sessions: w.sessions,
    sessionsTarget: w.sessionsTarget,
    zone2Minutes: w.zone2Minutes === null ? null : Math.round(w.zone2Minutes),
    zone2Target: w.zone2Target,
    zone2Reached: w.zone2Reached,
    ...range,
  });
}

function nutritionSection(i: CoachInputs, s: Settings): CoachSection {
  const n = i.nutrition;
  const title = 'Nutrition';
  if (!n) return section('nutrition', title, null);
  if (!n.day && n.proteinDaysKnown === 0 && n.protein.target !== null) {
    // Rien à commenter, mais on dit pourquoi (plutôt que « non disponible »).
    const empty = section('nutrition', title, `aucun repas enregistré sur les ${s.nutrition.weekDays} derniers jours dans Suivi macro`);
    return { ...empty, available: false };
  }
  const parts: string[] = [];
  const p = n.protein;
  if (!n.day) parts.push('aucun repas enregistré hier');
  else if (p.value !== null) {
    parts.push(
      p.target === null
        ? `protéines hier : ${Math.round(p.value)} g`
        : `protéines hier : ${Math.round(p.value)} g pour une cible de ${Math.round(p.target)} g (${p.reached ? 'cible atteinte' : 'sous la cible'})`,
    );
  }
  // Verdict sur la semaine seulement avec une cible (elle dépend du poids) et assez de jours de repas.
  const known = n.proteinDaysKnown;
  const weekVerdict = p.target !== null && known >= s.coach.context.minNutritionDays;
  const plural = (x: number) => (x > 1 ? 's' : '');
  if (p.target === null) {
    parts.push('cible de protéines non calculable : il faut une pesée récente');
  } else if (weekVerdict) {
    const reached = known - n.proteinDaysBelow;
    parts.push(
      `protéines dans la cible ${reached} jour${plural(reached)} sur ${known} jours avec repas (${s.nutrition.weekDays} derniers jours), sous la cible ${n.proteinDaysBelow} jour${plural(n.proteinDaysBelow)}`,
    );
  } else {
    parts.push(`repas enregistrés seulement ${known} jour${plural(known)} sur ${s.nutrition.weekDays} : pas de verdict sur la semaine`);
  }
  const k = n.calories;
  if (n.day && k.value !== null) {
    parts.push(
      k.target === null
        ? `calories hier : ${Math.round(k.value)} kcal (cible de calories pas encore indiquée dans les Réglages)`
        : `calories hier : ${Math.round(k.value)} kcal pour un plafond de ${Math.round(k.target)} kcal (${
            k.reached ? 'plafond respecté' : 'au-dessus du plafond'
          })`,
    );
  }
  // Lot 6, étape 2 (fiche L18) : repas protéinés d'hier, un repère sans verdict ni promesse de muscle.
  const meals = i.proteinMeals;
  if (meals?.state === 'ok') {
    const avg = meals.weekAverage === null ? '' : `, ${fr(Math.round(meals.weekAverage * 10) / 10, 1)} par jour en moyenne sur ${meals.weekDays} jours`;
    parts.push(
      `repas protéinés hier : ${meals.count} repas sur ${meals.meals.length} apportent assez de protéines (un repas compte à partir de ${meals.thresholdG} g, repère de ${meals.benchmark} par jour)${avg}`,
    );
    parts.push('c’est un repère et non un verdict : le total du jour compte plus que la répartition');
  }
  const result = section('nutrition', title, parts.join(', '), {
    proteinMealsCount: meals?.state === 'ok' ? meals.count : null,
    proteinMealsTotal: meals?.state === 'ok' ? meals.meals.length : null,
    proteinMealThresholdG: meals?.state === 'ok' ? meals.thresholdG : null,
    proteinG: p.value === null ? null : Math.round(p.value),
    proteinTargetG: p.target === null ? null : Math.round(p.target),
    proteinReached: p.reached,
    proteinDaysBelow7d: weekVerdict ? n.proteinDaysBelow : null,
    proteinDaysKnown7d: known,
    caloriesKcal: k.value === null ? null : Math.round(k.value),
    caloriesTargetKcal: k.target === null ? null : Math.round(k.target),
    caloriesWithinCeiling: k.reached,
  });
  // Sans cible de protéines, pas de verdict : l'app le dit elle-même au lieu de faire répondre le modèle.
  return p.target === null ? { ...result, missing: 'il faut une pesée récente pour calculer ta cible de protéines' } : result;
}

function strengthSection(i: CoachInputs, s: Settings): CoachSection {
  const done = i.strength.filter((e) => e.current !== null);
  if (done.length === 0) return section('strength', 'Force (1RM estimé)', null);
  const line = done
    .map((e) => `${EXERCISE_LABEL[e.exercise].toLowerCase()} ${Math.round(e.current!)} kg (${strengthTrend(e.trend, s)})`)
    .join(', ');
  const values: CoachSection['values'] = {};
  for (const e of done) {
    values[`${e.exercise}Kg`] = Math.round(e.current!);
    values[`${e.exercise}Trend`] = e.trend;
  }
  return section('strength', 'Force (1RM estimé)', line, values);
}

function weightSection(i: CoachInputs): CoachSection {
  const b = i.body;
  // Lot 6, étape 3 : masse grasse (estimation) et tour de taille, faits écrits par l'app, jamais interprétés.
  const measures = i.bodyMeasures ? bodyCoachFacts(i.bodyMeasures.fat, i.bodyMeasures.waist).map((f) => f.replace(/\.$/, '')) : [];
  const fat = i.bodyMeasures?.fat;
  const extra = {
    weighings: b?.weighings ?? null,
    fatChange: fat?.state === 'ok' ? fat.change : null,
    fatDirection: fat?.state === 'ok' ? fat.direction : null,
  };
  if (!b || b.average7d === null) {
    return measures.length > 0
      ? section('weight', 'Poids', measures.join(', '), { kg7d: null, trendKgPerWeek: null, targetKg: null, ...extra })
      : section('weight', 'Poids', null, extra);
  }
  const parts = [`${fr(b.average7d, 1)} kg en moyenne sur 7 jours`];
  if (b.trendKgPerWeek !== null && b.trend) parts.push(`${WEIGHT_TREND[b.trend]} (${fr(b.trendKgPerWeek, 2)} kg par semaine)`);
  if (b.targetKg !== null && b.gapToTarget !== null) parts.push(`poids visé ${fr(b.targetKg, 1)} kg`);
  if (b.sentence) parts.push(`lecture de l’app : ${b.sentence.replace(/\.$/, '')}`);
  parts.push(...measures);
  return section('weight', 'Poids', parts.join(', '), {
    kg7d: Number(b.average7d.toFixed(1)),
    trendKgPerWeek: b.trendKgPerWeek === null ? null : Number(b.trendKgPerWeek.toFixed(2)),
    targetKg: b.targetKg,
    trend: b.trend,
    reading: b.sentence || null,
    ...extra,
  });
}

function alertsSection(i: CoachInputs, s: Settings): CoachSection {
  const since = addDays(i.today, -(s.coach.context.alertDays - 1));
  const recent = i.alerts.filter((a) => a.date >= since && a.date <= i.today);
  const title = `Alertes des ${s.coach.context.alertDays} derniers jours`;
  if (recent.length === 0) return section('alerts', title, 'aucune', { count: 0, persistent: 0 });
  const line = recent
    .map(
      (a) =>
        // Texte nu : le modèle ne doit pas voir (ni recopier) le balisage du relief.
        `« ${a.title} » (${LEVEL_LABEL[a.level]}, le ${a.date}) : observé : ${plainText(a.finding).replace(/\.$/, '')} ; cause probable : ${a.cause.replace(
          /\.$/,
          '',
        )} ; action proposée : ${plainText(a.action).replace(/\.$/, '')}${a.persistent ? ' ; cette alerte revient souvent : un avis médical peut être utile' : ''}`,
    )
    .join(' | ');
  return section('alerts', title, line, { count: recent.length, persistent: recent.filter((a) => a.persistent).length });
}

function linksSection(i: CoachInputs): CoachSection {
  const title = 'Liens observés (90 derniers jours)';
  if (i.links.length === 0) return section('links', title, 'aucun lien assez régulier', { count: 0 });
  const STRENGTH: Record<Link['strength'], string> = { strong: 'fort', moderate: 'modéré', weak: 'faible' };
  const line = i.links
    .map((l) => `lien ${STRENGTH[l.strength]} (${l.days} jours comparés) : ${plainText(l.sentence).replace(/\.$/, '')} ; action : ${plainText(l.action).replace(/\.$/, '')}`)
    .join(' | ');
  return section('links', title, line, { count: i.links.length });
}

/**
 * Découvertes (lot 5c) : liens probables ou confirmés des analyses (« à conditions égales »), avec
 * l'estimation et sa fourchette écrites par l'app. Sans découverte assez sûre : non disponible.
 */
function discoveriesSection(i: CoachInputs): CoachSection {
  const title = 'Découvertes de tes analyses (probables ou confirmées)';
  const list = (i.discoveries ?? []).filter((d) => (d.status === 'probable' || d.status === 'confirmed') && d.last);
  if (list.length === 0) return section('discoveries', title, null, { count: 0 });
  const line = list
    .map((d) => {
      const e = { key: d.estimateKey, ...d.last! };
      const status = d.status === 'confirmed' ? 'confirmé' : 'probable';
      return `${DISCOVERIES.name(d.estimateKey).toLowerCase()} (${status}) : ${plainText(insightSentence(e)).replace(/\.$/, '')}, ${insightRange(e).replace(/\.$/, '').toLowerCase()}`;
    })
    .join(' | ');
  const values: CoachSection['values'] = { count: list.length };
  // Un lien de sens contraire à la recherche n'est jamais repris comme explication (réponses écrites).
  for (const d of list) if (!d.unexpected) values[d.estimateKey] = d.last!.estimate;
  return section('discoveries', title, line, values);
}

/**
 * Période (lot 5a) : période en cours et jours étiquetés des 7 derniers jours. Ce n'est ni un succès
 * ni un échec : les jours étiquetés sont simplement mis à part (normes, alertes, liens observés).
 */
function periodSection(i: CoachInputs, s: Settings): CoachSection {
  const periods = i.periods ?? [];
  const days = s.coach.context.shortDays;
  const title = 'Période particulière';
  const excluded = taggedDaysBetween(addDays(i.today, -(days - 1)), i.today, periods);
  const current = periodOn(i.today, periods);
  if (!current && excluded === 0) return section('period', title, 'aucune', { current: null, excludedDays7d: 0 });
  const plural = (x: number) => (x > 1 ? 's' : '');
  const parts: string[] = [];
  if (current) {
    const length = periodLength(current, i.today);
    parts.push(
      `${s.periods.labels[current.type].toLowerCase()} en cours depuis ${length} jour${plural(length)}, normes et alertes en pause`,
    );
  }
  parts.push(
    `${excluded} jour${plural(excluded)} sur les ${days} derniers mis à part (exclus des normes, pas un échec)`,
  );
  return section('period', title, parts.join(', '), {
    current: current ? current.type : null,
    excludedDays7d: excluded,
  });
}

/** Comportements du journal (lot 5a), sous forme de faits : « Alcool : 2 jours sur 7 ». */
function behaviorsSection(i: CoachInputs, s: Settings): CoachSection {
  const title = `Comportements notés dans le journal (${s.journal.coachDays} derniers jours)`;
  const facts = i.behaviors ?? [];
  if (facts.length === 0 || facts.every((f) => f.known === 0)) return section('behaviors', title, 'aucun journal rempli', { known: 0 });
  const values: CoachSection['values'] = {};
  for (const f of facts) {
    values[`${f.id}Yes`] = f.yes;
    values[`${f.id}Known`] = f.known;
  }
  return section('behaviors', title, facts.map(behaviorFactText).join(' ; '), values);
}

/** Expériences (lot 5e) : en cours (comptages, jamais l'effet) et résultats terminés avec une conclusion. */
function experimentsSection(i: CoachInputs, s: Settings): CoachSection {
  const x = i.experiments;
  const last = x?.finished[0];
  return section('experiments', 'Expériences sur toi (tirées au sort)', experimentsLine(x, s), {
    running: !!x?.running,
    day: x?.running?.day ?? null,
    total: x?.running?.total ?? null,
    withDays: x?.running?.withDays ?? null,
    withoutDays: x?.running?.withoutDays ?? null,
    finished: x?.finished.length ?? 0,
    lastResult: last ? experimentFacts(last.kind, last.hour, last.result, s).join(' ') : null,
  });
}

/** Expérience proposée (lot 6b) : le soupçon et sa solidité. Rien n'est lancé sans accord. */
function proposalSection(i: CoachInputs): CoachSection {
  const title = 'Expérience proposée (pas encore lancée)';
  const p = i.proposal;
  if (!p) return section('proposal', title, null, { kind: null });
  const reason = plainText(PROPOSAL.finding(p.kind, p.metric)).replace(' On le vérifie ?', '');
  const line = `${PROPOSAL.length(p.kind).replace(/\.$/, '')}. Raison : ${reason} ${PROPOSAL.evidence(p.certainty, p.source, p.days, p.yes).replace(/\.$/, '')}`;
  return section('proposal', title, line, { kind: p.kind, metric: p.metric });
}

/** Récupération par sport (lot 6b) : jours pour que la HRV revienne dans la norme. */
function sportRecoverySection(i: CoachInputs): CoachSection {
  const title = 'Récupération par sport (retour de la HRV dans ma norme après une séance)';
  const ready = (i.sportRecovery ?? []).flatMap((s) => (s.status === 'ready' ? [s] : []));
  if (ready.length === 0) return section('sportRecovery', title, null, { count: 0 });
  const line = [
    ...ready.map((s) => `${SPORT_RECOVERY.name(s.sport).toLowerCase()} : ${SPORT_RECOVERY.duration(s.days)}`),
    SPORT_RECOVERY.certainty(ready).replace(/\.$/, ''),
  ].join(' ; ');
  const values: CoachSection['values'] = { count: ready.length };
  for (const s of ready) values[s.sport] = s.days;
  return section('sportRecovery', title, line, values);
}

const BAND: Record<'high' | 'mid' | 'low', string> = { high: 'bonne', mid: 'moyenne', low: 'basse' };

/** Raison de l'absence de cible, écrite par l'app (réponse directe aux questions sur la cible). */
function noTargetReason(t: Exclude<EffortTarget, { state: 'ok' }>, s: Settings): string {
  switch (t.state) {
    case 'period':
      return `pas de cible pendant ta période « ${s.periods.labels[t.type].toLowerCase()} »`;
    case 'profile-missing':
      return 'pas de cible tant que ton sexe et ta fréquence cardiaque max ou ton année de naissance ne sont pas indiqués dans Réglages';
    case 'calibrating':
      return `pas de cible avant ${t.required} jours de données (${t.days} sur ${t.required} pour l’instant)`;
    case 'not-measured':
      return 'pas de cible aujourd’hui : ta charge n’est pas assez mesurée, porte le bracelet pendant tes séances';
    case 'no-score':
      return 'pas de cible tant que ta nuit n’est pas synchronisée';
  }
}

/**
 * Cible d'effort du jour (lot 5e, fiche L17) : fourchette, déjà fait, tranche du score, plafond ; ou la
 * raison de l'absence de cible (rubrique sans verdict possible : l'app répond elle-même).
 */
function effortTargetSection(i: CoachInputs, s: Settings): CoachSection {
  const title = 'Cible d’effort du jour';
  const t = i.effortTarget;
  if (!t) return section('effortTarget', title, null, { state: null });
  if (t.state !== 'ok') {
    const reason = noTargetReason(t, s);
    return { ...section('effortTarget', title, reason, { state: t.state }), missing: reason };
  }
  const range =
    t.high === 0 ? 'repos ou effort très léger aujourd’hui' : t.low === 0 ? `${t.high} de charge au plus aujourd’hui` : `entre ${t.low} et ${t.high} de charge aujourd’hui`;
  const parts = [range];
  if (t.high > 0 && t.minutesHigh !== null && t.minutesLow !== null && t.minutesHigh > 0) {
    parts.push(t.low === 0 || t.minutesLow === 0 ? `environ ${t.minutesHigh} min d’effort modéré au plus` : `environ ${t.minutesLow} à ${t.minutesHigh} min d’effort modéré`);
  }
  parts.push(`déjà fait aujourd’hui : ${t.done}`);
  parts.push(`récupération ${BAND[t.band]} ce matin (score ${t.score} sur 100)`);
  parts.push(`calculée d’après ta charge habituelle de ${Math.round(t.detail.base)} par jour`);
  if (t.capped) parts.push('réduite parce que tes derniers jours sont déjà plus chargés que d’habitude, pour éviter une hausse brutale');
  if (t.progress === 'within') parts.push('tu es dans ta fourchette');
  if (t.progress === 'above') parts.push('tu as dépassé le haut de ta fourchette : repos pour le reste de la journée');
  parts.push('c’est un repère de prudence, pas une promesse de résultat');
  return section('effortTarget', title, parts.join(', '), {
    state: 'ok',
    low: t.low,
    high: t.high,
    done: t.done,
    band: t.band,
    score: t.score,
    base: Math.round(t.detail.base),
    capped: t.capped,
    progress: t.progress,
  });
}

/**
 * Préparation de la nuit (lot 6, étape 1 ; fiches L7 et L19) : dette de sommeil et heure de coucher conseillée
 * avec sa raison, écrites par l'app. Le coach ne calcule rien : il reformule ces faits, sans aucun chiffre.
 */
function sleepPrepSection(i: CoachInputs): CoachSection {
  const title = 'Préparation de la nuit';
  const p = i.sleepPrep;
  if (!p) return section('sleepPrep', title, null, { hasDebt: null, debtMinutes: null, hasAdvice: false, bedMinutes: null, bedtimeLimited: null });
  const parts: string[] = [];
  if (p.debt.state === 'ok') {
    parts.push(
      p.debt.minutes === 0
        ? 'dette de sommeil nulle sur les 7 dernières nuits (aucune dette)'
        : `dette de sommeil de ${hoursMinutes(p.debt.minutes)} sur les ${p.debt.nights.length} dernières nuits`,
    );
  } else {
    parts.push('dette de sommeil non calculable : il manque des nuits mesurées cette semaine');
  }
  const a = p.advice;
  if (a.state === 'ok') {
    const why = [
      `réveil ${a.chosen ? 'que j’ai choisi pour' : 'prévu'} demain vers ${clock(a.wakeMinutes)}`,
      `sommeil visé de ${hoursMinutes(a.needMinutes)}`,
      `${SETTINGS.sleepPrep.fallAsleepMinutes} minutes pour s’endormir`,
    ];
    if (a.catchUpMinutes > 0) why.push(`${a.catchUpMinutes} minutes de rattrapage de la dette`);
    parts.push(`heure de coucher conseillée ce soir : ${clock(a.bedMinutes)} (${why.join(', ')})`);
    if (a.limited) parts.push('avancer davantage le coucher le rendrait irrégulier : le reste de la dette se rattrape les soirs suivants');
  } else {
    parts.push('pas d’heure de coucher conseillée ce soir : il manque des nuits pour connaître ton heure de lever');
  }
  // Lot 6, étape 4 : durée du jour, fait écrit par l'app (jamais un conseil sur la lumière).
  if (i.daylight) parts.push(`durée du jour : ${hoursMinutes(Math.round(i.daylight.lengthMinutes))}, ${daylightChange(i.daylight.changeMinutes)}`);
  const built = section('sleepPrep', title, parts.join(', '), {
    hasDebt: p.debt.state === 'ok' ? p.debt.minutes > 0 : null,
    debtMinutes: p.debt.state === 'ok' ? p.debt.minutes : null,
    debtNights: p.debt.nights.length,
    hasAdvice: a.state === 'ok',
    // Réponse de l'app aux questions sur la dette (sans le modèle).
    bedMinutes: a.state === 'ok' ? a.bedMinutes : null,
    bedtimeLimited: a.state === 'ok' ? a.limited : null,
    wakeMinutes: a.state === 'ok' ? a.wakeMinutes : null,
    wakeChosen: a.state === 'ok' ? a.chosen : null,
    needMinutes: a.state === 'ok' ? a.needMinutes : null,
    catchUpMinutes: a.state === 'ok' ? a.catchUpMinutes : null,
  });
  // Ni dette calculable ni heure conseillée : l'app répond elle-même (rien d'utile à reformuler).
  return p.debt.state !== 'ok' && a.state !== 'ok'
    ? { ...built, missing: 'il manque des nuits mesurées pour calculer ta dette de sommeil et ton heure de coucher conseillée' }
    : built;
}

export type CoachProgram = { answers: ProgramAnswers; plan: Plan; view: ProgramWeekView };

/** Programme (lot 7, étape 5) : objectif, phase, verdict et séances de la semaine. Rubrique absente sans programme. */
function programSection(i: CoachInputs): CoachSection[] {
  const x = i.program;
  if (!x) return [];
  const now = programNow(x.plan, i.today);
  if (now.state !== 'running' && now.state !== 'before') return [];
  const { current, paused, verdict } = x.view;
  const running = now.state === 'running';
  // Sortie longue pas faite au jour prévu : elle reste la prochaine, on peut encore changer son jour.
  const sessions = stillPlanned(current.sessions);
  const left = sessions.filter((s) => !isServed(s) && !s.passed);
  const next = running && !paused ? (left.find((s) => s.day >= i.today) ?? left.find((s) => s.kind === 'long') ?? null) : null;
  const done = sessions.filter(isServed).length;
  const parts = [`objectif « ${x.answers.name} » le ${fullDate(x.answers.date)}`];
  if (running) parts.push(`phase ${PHASES[now.week.phase].name}, semaine ${now.index + 1} sur ${x.plan.weeks.length}${now.week.light ? ' (semaine légère)' : ''}`);
  else parts.push(`départ le ${fullDate(x.plan.start)}`);
  if (paused) parts.push('en pause pendant ta période, rien n’est compté en retard');
  else if (verdict) parts.push(`avancement : ${VERDICT_TEXT[verdict].toLowerCase()}`);
  if (running && sessions.length) parts.push(`séances faites cette semaine : ${done} sur ${sessions.length}${current.others.length ? `, plus ${current.others.length} en plus` : ''}`);
  if (next) parts.push(`prochaine séance : ${plannedTitle(next).toLowerCase()} (${plannedDetail(next).toLowerCase()})`);
  return [
    section('program', 'Programme', parts.join(', '), {
      state: now.state,
      paused,
      verdict: verdict ? VERDICT_TEXT[verdict] : null,
      name: x.answers.name,
      start: fullDate(x.plan.start),
      phase: running ? PHASES[now.week.phase].name : null,
      week: running ? now.index + 1 : null,
      weeks: x.plan.weeks.length,
      done,
      planned: sessions.length,
      extra: current.others.length,
      next: next ? plannedTitle(next) : null,
      nextDetail: next ? plannedDetail(next) : null,
    }),
  ];
}

/** Construit le résumé chiffré du coach à partir des résultats de l'app. */
export function buildCoachContext(i: CoachInputs, settings: Settings = SETTINGS): CoachContext {
  const cal = i.recap.calibration;
  const sections: CoachSection[] = [
    section(
      'calibration',
      'Calibration',
      cal.done
        ? 'terminée, les comparaisons à ta norme sont fiables'
        : `en cours (${cal.nights} nuits sur ${cal.required}) : les comparaisons à ta norme ne sont pas encore fiables`,
      { nights: cal.nights, required: cal.required, done: cal.done },
    ),
    recoverySection(i, settings),
    sleepSection(i, settings),
    hrvSection(i, settings),
    restingHrSection(i, settings),
    loadSection(i, settings),
    zone2Section(i, settings),
    nutritionSection(i, settings),
    strengthSection(i, settings),
    weightSection(i),
    alertsSection(i, settings),
    linksSection(i),
    periodSection(i, settings),
    behaviorsSection(i, settings),
    discoveriesSection(i),
    experimentsSection(i, settings),
    effortTargetSection(i, settings),
    sleepPrepSection(i),
    proposalSection(i),
    sportRecoverySection(i),
    ...programSection(i),
  ];
  const text = [`Résumé de mes données calculé par l’app Aube (au ${i.today}) :`, ...sections.map((s) => `- ${s.line}`)].join('\n');
  return { date: i.today, calibrating: !cal.done, sections, text, numbers: [...new Set(extractNumbers(text))] };
}
