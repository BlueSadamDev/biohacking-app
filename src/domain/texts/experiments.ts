// Textes des expériences (lot 5e, étape 2 ; F11 et DESIGN.md « Écrans du lot 5e ») : consignes, présentation,
// suivi, résultat, journal, rappels, Réglages et Contrôle des données. Les chiffres arrivent déjà calculés par
// src/domain/experiments.ts : ici, seulement leur mise en mots. Le relief est balisé par astérisques ; les
// notifications utilisent le texte nu (plainText).
//
// Règles propres aux expériences (F11) :
// - alcool : la consigne « avec » n'est jamais une incitation (« verre permis », 2 au plus) ;
// - séance intense tardive : la consigne porte sur l'heure de la séance, jamais sur le fait de s'entraîner ;
// - aucun résultat n'est présenté comme une preuve.

import type { Certainty as AnalysisCertainty } from '../analyses';
import type { Arm, Certainty, ExperimentKind, ExperimentResult, Metric, RemovedCounts, RemovedReason } from '../experiments';
import type { PeriodType } from '../periods';
import { SETTINGS, type Settings } from '../settings';
import { countOf, joinList } from './common';
import { CERTAINTY, INSIGHTS } from './insights';
import { capitalize } from './journal';
import { plainText } from './markup';

/** « 14 h », « 13 h 30 » (minutes après minuit). */
export function clock(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest === 0 ? `${h} h` : `${h} h ${String(rest).padStart(2, '0')}`;
}

/** Nombre au format français, une décimale sous 10 (« 2,5 »), aucune au-delà. */
function amount(v: number): string {
  const a = Math.abs(v);
  const text = a < 10 ? String(Math.round(a * 10) / 10) : String(Math.round(a));
  return text.replace('.', ',');
}

// ---------------------------------------------------------------------------------------------
// Noms et mesures

const NAMES: Record<ExperimentKind, string> = {
  caffeine: 'Heure limite de la caféine',
  alcohol: 'Alcool',
  'late-meal': 'Dernier repas',
  screen: 'Écran du soir',
  'late-session': 'Séance intense tardive',
};

/** Nom court (libellé du journal : « Expérience · caféine »). */
const SHORT_NAMES: Record<ExperimentKind, string> = {
  caffeine: 'caféine',
  alcohol: 'alcool',
  'late-meal': 'dernier repas',
  screen: 'écran du soir',
  'late-session': 'séance tardive',
};

const METRICS: Record<Metric, string> = {
  sleep: 'durée du sommeil',
  hrv: 'HRV de la nuit',
  nightHr: 'fréquence cardiaque de la nuit',
  bedtime: 'heure du coucher',
};

/** La mesure avec son déterminant (« ta durée du sommeil », « ton heure du coucher »). */
const MY_METRICS: Record<Metric, string> = {
  sleep: 'ta durée du sommeil',
  hrv: 'ta HRV de la nuit',
  nightHr: 'ta fréquence cardiaque de la nuit',
  bedtime: 'ton heure du coucher',
};

/** Ce qu'on cherche à savoir (phrase d'aide de la présentation). */
const QUESTIONS: Record<ExperimentKind, string> = {
  caffeine: 'Savoir jusqu’à quelle heure un café ne raccourcit pas ta nuit.',
  alcohol: 'Savoir ce qu’un ou deux verres le soir changent à ta récupération de la nuit.',
  'late-meal': 'Savoir si dîner tard change ta fréquence cardiaque de la nuit.',
  screen: 'Savoir si les écrans du soir retardent ton coucher.',
  'late-session': 'Savoir si une séance intense juste avant le coucher raccourcit ta nuit.',
};

/** Résumé de la fiche de docs/PREUVES.md, sans chiffre. */
const RESEARCH: Record<ExperimentKind, string> = {
  caffeine:
    'La caféine reste active plusieurs heures : prise l’après-midi, elle raccourcit souvent le sommeil. Le temps qu’il faut pour l’éliminer varie beaucoup d’une personne à l’autre : ton heure limite est personnelle.',
  alcohol:
    'Même en petite quantité, l’alcool du soir fait souvent baisser la HRV de la nuit et monter la fréquence cardiaque, d’autant plus que la quantité augmente.',
  'late-meal':
    'Manger peu avant le coucher est associé à plus de réveils et à une fréquence cardiaque de la nuit plus haute. Les études sont encore peu nombreuses : ton expérience dira ce qu’il en est chez toi.',
  screen:
    'Les écrans du soir semblent surtout retarder l’heure du coucher. Les études comparent surtout des personnes entre elles : comparer tes propres soirs est plus parlant.',
  'late-session':
    'Une séance le soir ne gêne pas le sommeil de la plupart des gens. Finie moins d’une heure avant le coucher, une séance intense peut retarder l’endormissement et raccourcir la nuit.',
};

// ---------------------------------------------------------------------------------------------
// Consignes

type Tense = 'today' | 'yesterday' | 'rule';

/** Heure testée de la caféine (14 h par défaut). */
const caffeineHour = (hour: number | null, settings: Settings) => hour ?? settings.experiments.caffeineDefaultHour;

/**
 * La consigne, avec la partie qui change en relief.
 * - `today` : carte de l'accueil et rappel (« Aujourd’hui : *aucune caféine après 14 h*. ») ;
 * - `yesterday` : rappel du journal (« Hier : aucune caféine après 14 h. »), texte nu ;
 * - `rule` : présentation, après la pastille « avec » ou « sans ».
 */
export function instruction(kind: ExperimentKind, hour: number | null, arm: Arm, tense: Tense, settings: Settings = SETTINGS): string {
  const w = arm === 'with';
  const h = caffeineHour(hour, settings);
  const window = `entre ${clock(h * 60)} et ${clock((h + settings.experiments.caffeineWindowHours) * 60)}`;
  const minutes = settings.journal.lateMealHours;
  let core: string;
  switch (kind) {
    case 'caffeine':
      core = w ? `*un café ${window}*` : `*aucune caféine après ${clock(h * 60)}*`;
      break;
    case 'alcohol':
      if (tense === 'yesterday') return w ? 'Hier : verre permis, 2 au plus.' : 'Hier : aucun alcool.';
      core = w ? '*verre permis ce soir* (1 à 2 au plus), si tu en as envie' : '*aucun alcool ce soir*';
      break;
    case 'late-meal':
      core = w ? `*dernier repas moins de ${minutes} h avant ton coucher*` : `*dernier repas au moins ${minutes} h avant ton coucher*`;
      break;
    case 'screen':
      core = w ? '*écran comme d’habitude* après 21 h' : '*aucun écran après 21 h*';
      break;
    case 'late-session': {
      const limit = w ? 'moins d’une heure' : `au moins ${settings.experiments.earlySessionBeforeMinutes / 60} h`;
      if (tense === 'today') return `Si tu fais une séance intense aujourd’hui : *finis-la ${limit} avant ton coucher*.`;
      if (tense === 'yesterday') return `Hier : séance intense, s’il y en avait une, finie ${limit} avant ton coucher.`;
      return `Si tu fais une séance intense ce jour-là : *finis-la ${limit} avant ton coucher*.`;
    }
  }
  if (tense === 'today') return `Aujourd’hui : ${core}.`;
  if (tense === 'yesterday') return `Hier : ${plainText(core)}.`;
  // Majuscule à la première lettre, même quand la phrase commence par le relief.
  return `${core.replace(/^(\*?)(.)/, (_m, star: string, c: string) => star + c.toUpperCase())}.`;
}

// ---------------------------------------------------------------------------------------------
// Résultat

/** Les jours « avec », en tête du constat. */
const WITH_DAYS: Record<ExperimentKind, (hour: number | null, settings: Settings) => string> = {
  caffeine: (hour, s) => {
    const h = caffeineHour(hour, s);
    return `Les jours avec un café entre ${clock(h * 60)} et ${clock((h + s.experiments.caffeineWindowHours) * 60)}`;
  },
  alcohol: () => 'Les soirs avec alcool',
  'late-meal': (_h, s) => `Les soirs où ton dernier repas était moins de ${s.journal.lateMealHours} h avant le coucher`,
  screen: () => 'Les soirs avec écran après 21 h',
  'late-session': () => 'Les soirs où ta séance intense finissait moins d’une heure avant le coucher',
};

const UNITS: Record<Metric, (v: number) => string> = {
  sleep: (v) => `${amount(v)} min`,
  hrv: (v) => `${amount(v)} ms`,
  nightHr: (v) => countOf(Number(amount(v).replace(',', '.')), 'battement'),
  bedtime: (v) => `${amount(v)} min`,
};

/** « +12 min », « −3 ms » : écart signé, barres de l'écran Résultat. */
export function signedValue(metric: Metric, v: number): string {
  const sign = Math.abs(v) < 0.05 ? '' : v > 0 ? '+' : '−';
  return `${sign}${UNITS[metric](v)}`;
}

/** Effet défavorable : sommeil plus court, HRV plus basse, fréquence cardiaque plus haute, coucher plus tard. */
export function isUnfavorable(metric: Metric, effect: number): boolean {
  return metric === 'nightHr' || metric === 'bedtime' ? effect > 0 : effect < 0;
}

function effectPhrase(metric: Metric, effect: number): string {
  const up = effect > 0;
  const v = UNITS[metric](effect);
  switch (metric) {
    case 'sleep':
      return `tu as dormi *${v} de ${up ? 'plus' : 'moins'}*`;
    case 'hrv':
      return `ta HRV de la nuit a été *${v} plus ${up ? 'haute' : 'basse'}*`;
    case 'nightHr':
      return `ta fréquence cardiaque de la nuit a été *${v} plus ${up ? 'haute' : 'basse'}*`;
    case 'bedtime':
      return `ton coucher est arrivé *${v} plus ${up ? 'tard' : 'tôt'}*`;
  }
}

/** Action quand l'effet est défavorable et net ou probable. */
const ACTIONS: Record<ExperimentKind, (hour: number | null, settings: Settings) => string> = {
  caffeine: (hour, s) => `*Garde la caféine pour avant ${clock(caffeineHour(hour, s) * 60)}.*`,
  alcohol: () => '*Garde des soirs sans alcool avant tes journées importantes.*',
  'late-meal': (_h, s) => `*Finis ton dîner au moins ${s.journal.lateMealHours} h avant ton coucher.*`,
  screen: () => '*Coupe les écrans plus tôt les soirs où tu veux te coucher tôt.*',
  'late-session': (_h, s) => `*Finis tes séances intenses au moins ${s.experiments.earlySessionBeforeMinutes / 60} h avant ton coucher.*`,
};

const PILLS: Record<Certainty, string> = {
  strong: 'Net',
  probable: 'Probable',
  'no-effect': 'Pas d’effet notable',
  inconclusive: 'Pas de conclusion',
};

const REMOVED: Record<RemovedReason, string> = {
  'not-followed': 'consigne non suivie',
  unknown: 'pas de réponse',
  period: 'période',
  'no-session': 'pas de séance intense',
  'no-measure': 'pas de mesure',
};

/** « 1 retiré (consigne non suivie) », « 3 retirés (2 consigne non suivie, 1 période) » ; vide sans retrait. */
export function removedText(removed: RemovedCounts): string {
  const parts = (Object.keys(REMOVED) as RemovedReason[]).filter((r) => removed[r] > 0);
  const total = parts.reduce((n, r) => n + removed[r], 0);
  if (total === 0) return '';
  const detail = parts.length === 1 ? REMOVED[parts[0]] : parts.map((r) => `${removed[r]} ${REMOVED[r]}`).join(', ');
  return `${countOf(total, 'retiré')} (${detail})`;
}

/** Ligne de comptage : « Jours valables : 4 avec, 3 sans · 1 retiré (consigne non suivie) ». */
export function countsText(withDays: number, withoutDays: number, removed: RemovedCounts): string {
  const r = removedText(removed);
  return `Jours valables : ${withDays} avec, ${withoutDays} sans${r ? ` · ${r}` : ''}`;
}

export type ResultCard = {
  /** Pastille d'état. */
  pill: string;
  tone: 'good' | 'info' | 'mid' | 'neutral' | 'outline';
  /** Constat (chiffre clé en relief). */
  finding: string;
  /** Fourchette en mots (vide sans fourchette). */
  range: string;
  /** Certitude en mots (vide quand il manque des jours). */
  certainty: string;
  /** Action (dernière ligne) ; null quand un encadré « à confirmer » la remplace. */
  action: string | null;
  /** Encadré `mid` : contraire à la recherche, ou résultat fragile. */
  warnings: string[];
};

/** Carte « Résultat » d'une expérience terminée. `canExtend` : bouton « Prolonger » disponible. */
export function resultCard(
  kind: ExperimentKind,
  hour: number | null,
  result: ExperimentResult,
  canExtend: boolean,
  settings: Settings = SETTINGS,
): ResultCard {
  const e = settings.experiments;
  if (result.status === 'not-enough') {
    return {
      pill: 'Pas assez de jours',
      tone: 'neutral',
      finding: `Il manque des jours valables : *${result.withDays} avec et ${result.withoutDays} sans*, pour ${e.minPerGroup} de chaque côté au minimum.`,
      range: '',
      certainty: '',
      action: canExtend
        ? `*Prolonge de ${e.extensionDays} jours* pour atteindre le minimum.`
        : '*Relance l’expérience* quand tu pourras suivre les consignes.',
      warnings: [],
    };
  }
  const metric = result.metric;
  const withDays = WITH_DAYS[kind](hour, settings);
  const sameSign = (result.low >= 0 && result.high >= 0) || (result.low <= 0 && result.high <= 0);
  const [a, b] = sameSign
    ? [Math.abs(result.low), Math.abs(result.high)].sort((x, y) => x - y)
    : [result.low, result.high];
  const show = (x: number) => (sameSign ? amount(x) : `${x < 0 ? '−' : '+'}${amount(x)}`);
  const unit = metric === 'nightHr' ? 'battements' : metric === 'hrv' ? 'ms' : 'min';
  const range = `Entre ${show(a)} et ${show(b)} ${unit}, comparé aux jours sans.`;
  const warnings: string[] = [];
  if (result.unexpected) warnings.push(INSIGHTS.unexpected);
  if (result.fragile) warnings.push(RESULT.fragile);
  switch (result.certainty) {
    case 'strong':
    case 'probable': {
      const unfavorable = isUnfavorable(metric, result.effect);
      return {
        pill: result.unexpected ? `${PILLS[result.certainty]} · inattendu` : PILLS[result.certainty],
        tone: result.unexpected ? 'mid' : result.certainty === 'strong' ? 'good' : 'info',
        finding: `${withDays}, ${effectPhrase(metric, result.effect)}.`,
        range,
        certainty: CERTAINTY[result.certainty === 'strong' ? 'forte' : 'moyenne'],
        action: result.unexpected ? null : unfavorable ? ACTIONS[kind](hour, settings) : RESULT.noNeed,
        warnings,
      };
    }
    case 'no-effect':
      return {
        pill: PILLS['no-effect'],
        tone: 'outline',
        finding: `${withDays}, ${MY_METRICS[metric]} *ne change pas* de façon notable.`,
        range,
        certainty: RESULT.noEffect,
        action: RESULT.noNeed,
        warnings,
      };
    case 'inconclusive':
      return {
        pill: PILLS.inconclusive,
        tone: 'neutral',
        finding: 'L’écart entre les jours avec et les jours sans reste *trop incertain* pour conclure.',
        range,
        certainty: RESULT.inconclusive,
        action: '*Relance l’expérience* plus tard si tu veux trancher.',
        warnings,
      };
  }
}

/** Pastille d'une ligne « Terminées » de Mes expériences. */
export function resultPill(status: 'finished' | 'stopped', result: ExperimentResult | null): { label: string; tone: ResultCard['tone'] } {
  if (status === 'stopped' || !result) return { label: 'Arrêtée', tone: 'neutral' };
  if (result.status === 'not-enough') return { label: 'Pas assez de jours', tone: 'neutral' };
  if (result.certainty === 'strong' || result.certainty === 'probable') {
    if (result.unexpected) return { label: `${PILLS[result.certainty]} · inattendu`, tone: 'mid' };
    return { label: PILLS[result.certainty], tone: result.certainty === 'strong' ? 'good' : 'info' };
  }
  return { label: PILLS[result.certainty], tone: result.certainty === 'no-effect' ? 'outline' : 'neutral' };
}

/** Heure de caféine suivante proposée après un résultat (null : rien à proposer). */
export function nextHourText(next: number | null, current: number): string | null {
  if (next === null || next === current) return null;
  return `Prochaine étape proposée : *teste ${clock(next * 60)}*.`;
}

/** Heure limite retenue de la caféine, aussi en heures avant le coucher moyen. */
export function caffeineLimitText(limitHour: number, hoursBefore: number | null): string {
  const before = hoursBefore === null ? '' : `, soit environ ${String(hoursBefore).replace('.', ',')} h avant ton coucher moyen`;
  return `Ton heure limite de la caféine : *${clock(limitHour * 60)}*${before}.`;
}

export const RESULT = {
  title: 'Résultat',
  noEffect: 'Pas d’effet notable chez toi sur cette période.',
  inconclusive: 'Pas de conclusion sur cette période.',
  noNeed: '*Pas besoin de changer* cette habitude pour ta nuit.',
  fragile: 'Résultat fragile : plus d’un quart des jours ont été retirés.',
  extend: (days: number) => `Prolonger de ${days} jours`,
  extendFailed: 'La prolongation n’a pas été enregistrée. *Réessaie dans un instant.*',
  barsTitle: (metric: Metric) => `${capitalize(METRICS[metric])} : écart à ta moyenne`,
  barWith: 'Avec',
  barWithout: 'Sans',
  barsHelp: 'Écart moyen à ta moyenne des 30 nuits d’avant, les jours avec et les jours sans.',
  daysTitle: 'Jours utilisés',
  days: (withDays: number, withoutDays: number, removed: RemovedCounts) => {
    const r = removedText(removed);
    return `${countOf(withDays, 'jour')} avec et ${withoutDays} sans ont servi au calcul.${r ? ` ${capitalize(r)}.` : ''}`;
  },
  info: (items: { metric: Metric; effect: number }[]) =>
    `À titre d’information, sans verdict : ${joinList(items.map((i) => `${METRICS[i.metric]} ${signedValue(i.metric, i.effect)} les jours avec`))}.`,
  ended: (date: string, days: number) => `Terminée le ${date} · ${countOf(days, 'jour')}`,
  stopped: (date: string) => `Arrêtée le ${date}.`,
  stoppedBody: 'Cette expérience a été arrêtée avant la fin : pas de résultat.',
  pending: 'Toutes les consignes sont données : le résultat arrive après la dernière nuit.',
} as const;

// ---------------------------------------------------------------------------------------------
// Textes des écrans

const days = (kind: ExperimentKind, settings: Settings) =>
  kind === 'late-session'
    ? `jusqu’à ${settings.experiments.sessionMaxDays} jours`
    : `${settings.experiments.plannedDays} jours`;

export const EXPERIMENTS = {
  name: (kind: ExperimentKind) => NAMES[kind],
  shortName: (kind: ExperimentKind) => SHORT_NAMES[kind],
  metric: (metric: Metric) => METRICS[metric],
  question: (kind: ExperimentKind) => QUESTIONS[kind],
  research: (kind: ExperimentKind) => RESEARCH[kind],
  /** « Heure limite de la caféine · 14 h » (libellé de la carte en cours). */
  label: (kind: ExperimentKind, hour: number | null) => (kind === 'caffeine' && hour !== null ? `${NAMES[kind]} · ${clock(hour * 60)}` : NAMES[kind]),
  dayOf: (day: number, total: number) => `jour ${day} sur ${total}`,
  chooseRow: (kind: ExperimentKind, metric: Metric, settings: Settings = SETTINGS) => `mesure : ${METRICS[metric]} · ${days(kind, settings)}`,

  // Mes expériences
  title: 'Mes expériences',
  help: 'Teste un comportement sur toi : chaque jour est tiré au sort « avec » ou « sans ».',
  running: 'En cours',
  finished: 'Terminées',
  choose: 'Choisir une expérience',
  oneAtATime: 'Une expérience à la fois : termine ou arrête celle en cours pour en lancer une autre.',
  reminder: 'Un résultat d’expérience vaut pour toi, sur cette période : ce n’est pas une preuve.',
  noPeeking: 'Le résultat s’affichera à la fin : regarder en cours de route ferait prendre le hasard pour un effet.',
  mainMetric: (metric: Metric) => `Mesure principale : ${METRICS[metric]}`,
  startsTomorrow: 'Ton expérience commence demain : tu découvriras la consigne le matin.',
  stop: 'Arrêter l’expérience',
  stopTitle: 'Arrêter l’expérience ?',
  stopBody: 'Les jours déjà notés sont gardés, mais tu n’auras pas de résultat si le minimum n’est pas atteint.',
  stopConfirm: 'Arrêter',
  cancel: 'Annuler',
  stopFailed: 'L’arrêt n’a pas été enregistré. *Réessaie dans un instant.*',
  longPause: (n: number) => `Ton expérience est en pause depuis ${countOf(n, 'jour')}. *Arrête-la* si tu ne peux pas la reprendre bientôt.`,
  error: 'Impossible de lire tes expériences. Tire vers le bas pour réessayer.',
  notFound: 'Cette expérience n’existe plus.',
  back: 'Mes expériences',

  // Présentation
  hourTitle: 'Heure testée',
  hourA11y: (hour: number) => `Tester ${clock(hour * 60)}`,
  hourNext: (hour: number, settings: Settings = SETTINGS) => {
    const hours = [...settings.experiments.caffeineHours].sort((x, y) => x - y);
    const i = hours.indexOf(hour);
    const later = hours[i + 1];
    const earlier = hours[i - 1];
    const parts = [
      later !== undefined ? `sans effet notable à ${clock(hour * 60)}, l’app te proposera ensuite ${clock(later * 60)}` : null,
      earlier !== undefined ? `avec un effet, ${clock(earlier * 60)}` : null,
    ].filter((p): p is string => p !== null);
    return parts.length ? `${capitalize(parts.join(' ; '))}.` : '';
  },
  whatYouDo: 'Ce que tu vas faire',
  whatIsMeasured: 'Ce qui est mesuré',
  whatResearchSays: 'Ce que dit la recherche',
  armWith: 'avec',
  armWithout: 'sans',
  draw: (kind: ExperimentKind, settings: Settings = SETTINGS) =>
    kind === 'late-session'
      ? `Chaque jour est tiré au sort, avec ou sans, dans un ordre que tu ne connais pas. Seuls les jours avec une séance intense comptent : l’expérience continue jusqu’à ${settings.experiments.minPerGroup} jours valables de chaque côté, ${settings.experiments.sessionMaxDays} jours au plus. Tu découvres la consigne le matin même.`
      : `Chaque jour est tiré au sort : ${settings.experiments.plannedDays / 2} jours avec, ${settings.experiments.plannedDays / 2} sans, dans un ordre que tu ne connais pas. Tu découvres la consigne le matin même.`,
  answer: 'Chaque matin, le journal te demande si tu as suivi la consigne de la veille.',
  measuredMain: (metric: Metric) => `Mesure principale : *${METRICS[metric]}*.`,
  measuredInfo: (metrics: readonly Metric[]) => `Affiché aussi, sans verdict : ${joinList(metrics.map((m) => METRICS[m]))}.`,
  periods: 'Pendant une période (malade, voyage…), l’expérience se met en pause toute seule : les jours prévus reprennent à la fin.',
  startTomorrow: 'Commencer demain',
  startToday: 'Commencer aujourd’hui (test)',
  startTodayHelp: 'APK de développement seulement : la première consigne est celle d’aujourd’hui.',
  startFailed: 'L’expérience n’a pas été enregistrée. *Réessaie dans un instant.*',
  busy: 'Une autre expérience est en cours : arrête-la d’abord.',
} as const;

// ---------------------------------------------------------------------------------------------
// Accueil

export const HOME_EXPERIMENT = {
  paused: (period: string) => `Ton expérience est *en pause* pendant ta période « ${period} ».`,
} as const;

/** Nom d'une période pour la carte en pause. */
export function periodName(type: PeriodType, settings: Settings = SETTINGS): string {
  return settings.periods.labels[type];
}

// ---------------------------------------------------------------------------------------------
// Journal du matin : « Consigne d'hier suivie ? »

export type PrefillSource =
  | { kind: 'behavior'; name: string; checked: boolean }
  | { kind: 'meals' }
  | { kind: 'phone' }
  | { kind: 'journal-screen' }
  | { kind: 'session' }
  | null;

export const JOURNAL_EXPERIMENT = {
  label: (kind: ExperimentKind) => `Expérience · ${SHORT_NAMES[kind]}`,
  question: 'Consigne d’hier suivie ?',
  questionOn: (day: string) => `Consigne du ${day} suivie ?`,
  yes: 'Oui',
  no: 'Non',
  /** Ligne d'aide : d'où vient le pré-remplissage, ou invitation à répondre. */
  help: (source: PrefillSource) => {
    if (source === null) return 'Réponds pour que ce jour compte dans l’expérience.';
    switch (source.kind) {
      case 'behavior':
        return `Rempli parce que « ${source.name} » ${source.checked ? 'est cochée' : 'n’est pas cochée'} : corrige-le si besoin.`;
      case 'meals':
        return 'Rempli d’après Suivi macro : corrige-le si besoin.';
      case 'phone':
        return 'Rempli d’après ton téléphone : corrige-le si besoin.';
      case 'journal-screen':
        return 'Rempli d’après ta réponse « Écran après 21 h » : corrige-le si besoin.';
      case 'session':
        return 'Rempli d’après ta séance et ton heure de coucher : corrige-le si besoin.';
    }
  },
} as const;

// ---------------------------------------------------------------------------------------------
// Rappel du jour et récap du matin (texte nu)

export const EXPERIMENT_NOTIFICATION = {
  title: 'Expérience',
  body: (kind: ExperimentKind, hour: number | null, arm: Arm) => plainText(instruction(kind, hour, arm, 'today')),
  /** Ligne ajoutée au récap du matin. */
  recap: (kind: ExperimentKind, hour: number | null, arm: Arm) => `Expérience : ${plainText(instruction(kind, hour, arm, 'today'))}`,
} as const;

// ---------------------------------------------------------------------------------------------
// Réglages > Notifications

export const EXPERIMENT_SETTINGS = {
  label: 'Rappel d’expérience',
  help: (todayAt: string | null) =>
    `Une fois par jour, avant le moment qui compte${todayAt ? ` (aujourd’hui à ${todayAt})` : ''}. Jamais pendant les heures de silence.`,
  none: 'Aucune expérience en cours.',
  a11y: 'Rappel d’expérience',
} as const;

// ---------------------------------------------------------------------------------------------
// Contrôle des données (texte nu, sans relief)

export const EXPERIMENT_CHECK = {
  title: 'Expériences',
  none: 'Aucune expérience lancée.',
  running: (name: string, day: number, total: number) => `En cours : ${name}, jour ${day} sur ${total}.`,
  draw: (blockSize: number, seed: number) => `Tirage : blocs de ${blockSize} jours, graine ${seed}.`,
  counts: (withDays: number, withoutDays: number, removed: RemovedCounts) => plainText(countsText(withDays, withoutDays, removed)),
  pValueLater: 'Valeur p : calculée à la fin de l’expérience.',
  computeNow: 'Calculer maintenant',
  computeHelp: 'Calcule sur les vrais jours déjà notés, sans rien inventer.',
  computeFailed: 'Le calcul a échoué.',
  notEnough: (withDays: number, withoutDays: number) => `Pas assez de jours : ${withDays} avec, ${withoutDays} sans.`,
  computed: (metric: Metric, effect: number, low: number, high: number, p: number, withDays: number, withoutDays: number) =>
    `${capitalize(METRICS[metric])} : effet ${signedValue(metric, effect)} (de ${signedValue(metric, low)} à ${signedValue(metric, high)}), valeur p ${String(Math.round(p * 1000) / 1000).replace('.', ',')}, ${withDays} jours avec, ${withoutDays} sans.`,
  finishedRow: (name: string, end: string) => `${name}, terminée le ${end}`,
  stoppedRow: (name: string, end: string) => `${name}, arrêtée le ${end}`,
} as const;

// ---------------------------------------------------------------------------------------------
// Prochaine expérience proposée (lot 6b, étape 1)

const SUSPECTS: Record<ExperimentKind, string> = {
  caffeine: 'La caféine de l’après-midi',
  alcohol: 'L’alcool',
  'late-meal': 'Le repas tardif',
  screen: 'L’écran du soir',
  'late-session': 'La séance intense tardive',
};

const HARMS: Record<Metric | 'score', string> = {
  sleep: 'raccourcir ta nuit',
  hrv: 'faire baisser ta HRV la nuit',
  nightHr: 'accélérer ton cœur la nuit',
  bedtime: 'retarder ton coucher',
  score: 'faire baisser ton score de récupération',
};

export const PROPOSAL = {
  label: 'Proposée pour toi',
  finding: (kind: ExperimentKind, metric: Metric | 'score') => `${SUSPECTS[kind]} *semble ${HARMS[metric]}*. On le vérifie ?`,
  evidence: (certainty: AnalysisCertainty, source: 'analysis' | 'link', days: number, yes: number | null) => {
    const studied =
      source === 'link'
        ? `lien observé sur ${countOf(days, 'jour')}`
        : `${countOf(days, 'jour')} étudiés${yes === null ? '' : `, dont ${yes} « oui »`}`;
    return `${INSIGHTS.certainty(certainty).replace(/\.$/, '')} : ${studied}.`;
  },
  length: (kind: ExperimentKind, settings: Settings = SETTINGS) => {
    const e = settings.experiments;
    const days = kind === 'late-session' ? `jusqu’à ${e.sessionMaxDays} jours` : `${e.plannedDays} jours`;
    return `Expérience « ${NAMES[kind]} », ${days}.`;
  },
  start: 'Lancer',
  later: 'Pas maintenant',
  laterHelp: (days: number) => `« Pas maintenant » la met de côté pendant ${days} jours.`,
  saveFailed: 'Impossible d’enregistrer ce choix. Réessaie.',
  check: 'À vérifier par une expérience',
} as const;
