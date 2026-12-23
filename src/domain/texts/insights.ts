// Textes des analyses affichées (lot 5c, étape 2 ; F9 et DESIGN.md « Écrans du lot 5c ») : section
// « Ce que tes données montrent » de l'écran Découvertes, carte mise en avant de Tendances. Constat (chiffre clé en relief),
// fourchette et certitude en mots, action (en relief) en dernière ligne. Les chiffres arrivent déjà
// calculés par analyses.ts : ici, seulement leur mise en mots.

import type { AnalysisEstimate, AnalysisId, Certainty, HabitId } from '../analyses';
import type { DiscoveryStatus } from '../discoveries';
import type { PendingInsight } from '../insights';
import { SETTINGS, type Settings } from '../settings';
import { countOf, joinList } from './common';
import { capitalize } from './journal';

/** Nombre au format français : décimales au plus, espace des milliers, signe « − ». */
function fr(n: number, decimals = 0): string {
  const fixed = Math.abs(n).toFixed(decimals);
  const [int, dec] = fixed.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const body = dec && Number(dec) !== 0 ? `${grouped},${dec.replace(/0+$/, '')}` : grouped;
  return `${n < 0 && Number(fixed) !== 0 ? '−' : ''}${body}`;
}

/** Une décimale pour les petits écarts (« 0,8 ms »), aucune au-delà de 10. */
const amount = (v: number) => fr(Math.abs(v), Math.abs(v) < 10 ? 1 : 0);

/** Noms courts des analyses (ligne « En préparation » ; capitalisés en tête de carte). */
const NAMES: Record<AnalysisId, string> = {
  'fitness-fatigue': 'forme et fatigue',
  maintenance: 'calories de maintien',
  'score-validation': 'validation du score',
  'alcohol-caffeine': 'alcool et caféine',
  'late-meal': 'repas tardif',
  'late-intense-session': 'séance intense tardive',
  'screen-bedtime': 'écran du soir et coucher',
  daylength: 'durée du jour et sommeil',
};

/** Certitude en mots (F9) : une seule formulation par niveau. */
export const CERTAINTY: Record<Certainty, string> = {
  faible: 'C’est une piste, encore incertaine.',
  moyenne: 'C’est probable.',
  forte: 'C’est net sur tes données.',
};

type Effect = {
  /** « Les soirs avec alcool » : le contexte de la comparaison. */
  when: string;
  /** Ce qui change : HRV ou fréquence cardiaque (féminin), ou durée du sommeil. */
  what: 'hrv' | 'hrv2' | 'hr' | 'sleep';
  /** Action si l'effet te dessert. */
  action: string;
};

const ALCOHOL = 'les soirs avec alcool';
const CAFFEINE = 'les jours avec caféine après 14 h';
const LATE_MEAL = 'les soirs avec repas tardif';
const LATE_SESSION = 'les soirs où tu finis une séance intense moins d’une heure avant de te coucher';
const A_ALCOHOL = '*Essaie quelques soirs sans alcool avant tes journées importantes.*';
const A_CAFFEINE = '*Garde la caféine pour avant 14 h.*';
const A_LATE_MEAL = '*Essaie de finir ton dîner plus tôt quelques soirs.*';
const A_LATE_SESSION = '*Place tes séances intenses plus tôt dans la soirée.*';

const EFFECTS: Record<string, Effect> = {
  alcoholHrv: { when: ALCOHOL, what: 'hrv', action: A_ALCOHOL },
  alcoholNightHr: { when: ALCOHOL, what: 'hr', action: A_ALCOHOL },
  alcoholSleep: { when: ALCOHOL, what: 'sleep', action: A_ALCOHOL },
  alcoholHrvDay2: { when: ALCOHOL, what: 'hrv2', action: A_ALCOHOL },
  caffeineSleep: { when: CAFFEINE, what: 'sleep', action: A_CAFFEINE },
  caffeineHrv: { when: CAFFEINE, what: 'hrv', action: A_CAFFEINE },
  lateMealNightHr: { when: LATE_MEAL, what: 'hr', action: A_LATE_MEAL },
  lateMealHrv: { when: LATE_MEAL, what: 'hrv', action: A_LATE_MEAL },
  lateSessionSleep: { when: LATE_SESSION, what: 'sleep', action: A_LATE_SESSION },
  lateSessionHrv: { when: LATE_SESSION, what: 'hrv', action: A_LATE_SESSION },
};

/** Nom de chaque lien (écran Découvertes). */
const LINK_NAMES: Record<string, string> = {
  fatigueDays: 'Durée de la fatigue',
  maintenanceKcal: 'Calories de maintien',
  scoreEnergy: 'Score et énergie du matin',
  scoreStrength: 'Score et force du jour',
  alcoholHrv: 'Alcool et HRV de la nuit',
  alcoholNightHr: 'Alcool et fréquence cardiaque de la nuit',
  alcoholSleep: 'Alcool et durée du sommeil',
  alcoholHrvDay2: 'Alcool et HRV de la deuxième nuit',
  caffeineSleep: 'Caféine et durée du sommeil',
  caffeineHrv: 'Caféine et HRV de la nuit',
  lateMealNightHr: 'Repas tardif et fréquence cardiaque de la nuit',
  lateMealHrv: 'Repas tardif et HRV de la nuit',
  lateSessionSleep: 'Séance tardive et durée du sommeil',
  lateSessionHrv: 'Séance tardive et HRV de la nuit',
  screenBedtime: 'Écran du soir et heure du coucher',
  screenSleep: 'Écran du soir et durée du sommeil',
  daylengthSleep: 'Durée du jour et durée du sommeil',
};

const UNIT = { hrv: 'ms', hrv2: 'ms', hr: 'battements', sleep: 'min' } as const;

/** Un effet défavorable : HRV plus basse, fréquence cardiaque plus haute, sommeil plus court. */
const unfavorable = (what: Effect['what'], v: number) => (what === 'hr' ? v > 0 : v < 0);

type Estimate = Pick<AnalysisEstimate, 'key' | 'estimate' | 'low' | 'high'>;

/** Constat d’une estimation, chiffre clé en relief (les comportements commencent par « À conditions égales, »). */
export function insightSentence(e: Estimate, settings: Settings = SETTINGS): string {
  const v = e.estimate;
  switch (e.key) {
    case 'fatigueDays':
      return `La fatigue d’une grosse séance met environ *${countOf(Math.round(v), 'jour')}* à s’effacer chez toi.`;
    case 'maintenanceKcal':
      return `Tu maintiens ton poids autour de *${fr(Math.round(v / 10) * 10)} kcal* par jour.`;
    case 'scoreEnergy':
      return `Ton score de récupération suit *${v >= settings.insights.scoreGoodR ? 'bien' : 'peu'}* ton énergie du matin.`;
    case 'scoreStrength':
      return `Ton score de récupération suit *${v >= settings.insights.scoreGoodR ? 'bien' : 'peu'}* ta force du jour.`;
  }
  switch (e.key) {
    case 'screenBedtime':
      return `Chaque heure d’écran après ${settings.evidence.screenTime.eveningStartHour} h ${v > 0 ? 'décale' : 'avance'} ton coucher de *${amount(v)} min*.`;
    case 'screenSleep':
      return `À heure de coucher égale, chaque heure d’écran après ${settings.evidence.screenTime.eveningStartHour} h ${v > 0 ? 'allonge' : 'raccourcit'} ta nuit de *${amount(v)} min*.`;
    case 'daylengthSleep':
      return `Chaque heure de jour en plus ${v > 0 ? 'allonge' : 'raccourcit'} ta nuit de *${amount(v)} min*.`;
  }
  const f = EFFECTS[e.key];
  if (!f) return '';
  const up = v > 0;
  const when = `À conditions égales, ${f.when}`;
  if (f.what === 'sleep') return `${when}, tu dors *${amount(v)} min de ${up ? 'plus' : 'moins'}*.`;
  const subject =
    f.what === 'hrv' ? 'ta HRV de la nuit' : f.what === 'hrv2' ? 'ta HRV de la deuxième nuit' : 'ta fréquence cardiaque de la nuit';
  return `${when}, ${subject} est *${amount(v)} ${UNIT[f.what]} plus ${up ? 'haute' : 'basse'}*.`;
}

/** Fourchette en mots : « Entre 2 et 8 ms. » (valeurs absolues quand le sens est le même). */
export function insightRange(e: Estimate): string {
  const sameSign = (e.low >= 0 && e.high >= 0) || (e.low <= 0 && e.high <= 0);
  const show = (x: number) => (sameSign ? amount(x) : fr(x, Math.abs(x) < 10 ? 1 : 0));
  const [a, b] = sameSign ? [Math.abs(e.low), Math.abs(e.high)].sort((x, y) => x - y) : [e.low, e.high];
  switch (e.key) {
    case 'fatigueDays':
      return `Entre ${Math.round(a)} et ${countOf(Math.round(b), 'jour')}.`;
    case 'maintenanceKcal':
      return `Entre ${fr(Math.round(a / 10) * 10)} et ${fr(Math.round(b / 10) * 10)} kcal.`;
    case 'scoreEnergy':
    case 'scoreStrength':
      return `Lien de ${fr(e.low, 2)} à ${fr(e.high, 2)}, sur une échelle de −1 à 1.`;
  }
  if (e.key === 'screenBedtime' || e.key === 'screenSleep' || e.key === 'daylengthSleep') return `Entre ${show(a)} et ${show(b)} min.`;
  const f = EFFECTS[e.key];
  return f ? `Entre ${show(a)} et ${show(b)} ${UNIT[f.what]}.` : '';
}

/** Action d'une estimation (dernière ligne de la carte). `caloriesKcal` : plafond des Réglages. */
export function insightAction(e: Estimate, caloriesKcal: number | null, settings: Settings = SETTINGS): string {
  const v = e.estimate;
  switch (e.key) {
    case 'fatigueDays':
      return `Espace tes séances dures d’au moins *${countOf(Math.round(v), 'jour')}*.`;
    case 'maintenanceKcal':
      if (caloriesKcal === null) return '*Indique ton plafond de calories dans Réglages* pour le comparer.';
      if (caloriesKcal < e.low) return `Ton plafond de ${fr(caloriesKcal)} kcal est en dessous : *garde-le si ton but est de perdre du poids*.`;
      if (caloriesKcal > e.high) return `Ton plafond de ${fr(caloriesKcal)} kcal est au-dessus : *baisse-le si ton but est de garder ton poids*.`;
      return `Ton plafond de ${fr(caloriesKcal)} kcal est à ce niveau : *garde-le si ton but est de garder ton poids*.`;
    case 'scoreEnergy':
      return v >= settings.insights.scoreGoodR
        ? '*Fie-toi à ton score pour doser tes journées.*'
        : '*Écoute aussi ton ressenti avant de suivre ton score.*';
    case 'scoreStrength':
      return v >= settings.insights.scoreGoodR
        ? '*Fie-toi à ton score pour placer tes séances de force.*'
        : '*Écoute aussi ton ressenti avant une séance de force.*';
  }
  switch (e.key) {
    case 'screenBedtime':
      return v > 0 ? '*Pose ton téléphone plus tôt* les soirs où tu veux te coucher tôt.' : '*Continue à le noter dans le journal pour confirmer.*';
    case 'screenSleep':
      return v < 0 ? '*Pose ton téléphone plus tôt* les soirs où tu veux bien dormir.' : '*Continue à le noter dans le journal pour confirmer.*';
    case 'daylengthSleep':
      return '*Rien à changer : c’est l’effet de la saison.*';
  }
  const f = EFFECTS[e.key];
  if (!f) return '';
  return unfavorable(f.what, v) ? f.action : '*Continue à le noter dans le journal pour confirmer.*';
}

/** Habitudes (lot 6b) : sujet d'une phrase et complément (« de l’alcool »). */
const HABITS: Record<HabitId, { the: string; of: string }> = {
  alcohol: { the: 'l’alcool', of: 'de l’alcool' },
  caffeine: { the: 'la caféine après 14 h', of: 'de la caféine après 14 h' },
  'late-meal': { the: 'le repas tardif', of: 'du repas tardif' },
  'late-session': { the: 'la séance intense tardive', of: 'de la séance intense tardive' },
};

/** Habitude dont une estimation mesure l'effet. */
const HABIT_OF: Record<string, HabitId> = {
  alcoholHrv: 'alcohol',
  alcoholNightHr: 'alcohol',
  alcoholSleep: 'alcohol',
  alcoholHrvDay2: 'alcohol',
  caffeineSleep: 'caffeine',
  caffeineHrv: 'caffeine',
  lateMealNightHr: 'late-meal',
  lateMealHrv: 'late-meal',
  lateSessionSleep: 'late-session',
  lateSessionHrv: 'late-session',
};

/** « En tenant compte aussi du repas tardif, l’effet de l’alcool est plus faible » ; null sans changement net. */
export function adjustmentNote(
  e: Pick<AnalysisEstimate, 'key' | 'estimate' | 'before' | 'others'>,
  settings: Settings = SETTINGS,
): string | null {
  const habit = HABIT_OF[e.key];
  if (!habit || e.before === undefined || !e.others?.length) return null;
  if (Math.abs(e.estimate - e.before) < settings.analyses.adjustedChangeShare * Math.abs(e.before)) return null;
  const change =
    e.estimate * e.before < 0 ? '*change de sens*' : Math.abs(e.estimate) < Math.abs(e.before) ? 'est *plus faible*' : 'est *plus fort*';
  return `En tenant compte aussi ${joinList(e.others.map((h) => HABITS[h].of))}, l’effet ${HABITS[habit].of} ${change}.`;
}

/** Carte de deux habitudes inséparables (lot 6b). */
export const LINKED = {
  title: (a: HabitId, b: HabitId) => capitalize(`${HABITS[a].the.replace(/^(l’|la |le )/, '')} et ${HABITS[b].the.replace(/^(l’|la |le )/, '')}`),
  share: (share: number) => `Ensemble ${Math.round(share * 10)} soirs sur 10`,
  finding: (a: HabitId, b: HabitId) =>
    `${capitalize(HABITS[a].the)} et ${HABITS[b].the} vont *presque toujours ensemble* chez toi : impossible de savoir lequel compte.`,
  action: '*Teste-les séparément* : une expérience ne change qu’une habitude à la fois.',
  experiment: (name: string) => `Voir l’expérience « ${name} »`,
} as const;

/** Une ligne de la section « En préparation ». */
function pendingText(p: PendingInsight): string {
  const name = NAMES[p.id];
  switch (p.kind) {
    case 'days':
      return `${name}, ${p.have} jours sur ${p.need}`;
    case 'weighings':
      return `${name}, ${countOf(p.have, 'pesée')} sur ${p.need}`;
    case 'yes':
      return `${name}, ${p.have} soirs « oui » sur ${p.need}`;
    case 'no':
      return `${name}, ${p.have} soirs « non » sur ${p.need}`;
    case 'none-concerned':
      return `${name} : aucun soir concerné`;
    case 'profile':
      return `${name} : indique ta fréquence cardiaque max et ton sexe dans Réglages`;
    case 'load':
      return `${name} : charge pas encore fiable`;
    case 'range':
      return `${name} : il faut des jours plus courts et plus longs (au moins ${SETTINGS.evidence.daylength.minRangeHours} h d’écart)`;
    case 'uncertain':
      return `${name} : encore incertain`;
  }
}

export const INSIGHTS = {
  section: 'Ce que tes données montrent',
  name: (id: AnalysisId) => capitalize(NAMES[id]),
  days: (days: number, yes: number | null) =>
    yes === null ? countOf(days, 'jour') : `${countOf(days, 'jour')}, dont ${yes} « oui »`,
  certainty: (c: Certainty) => CERTAINTY[c],
  unexpected: 'Contraire à ce que dit la recherche : à confirmer.',
  empty: 'Pas encore de résultat assez sûr.',
  notYet: 'Pas encore calculé : ce sera fait après la première synchro du matin.',
  /** « En préparation » : un titre, puis une ligne par analyse (audit de décembre 2026, au lieu d'un paragraphe). */
  pendingTitle: 'Analyses en préparation',
  pendingHelp: 'Ce qu’il manque à chaque analyse pour donner un résultat assez sûr.',
  pendingNone: 'Aucune analyse en attente.',
  pendingLines: (items: readonly PendingInsight[]) => items.map((p) => capitalize(pendingText(p))),
  reminder: 'Un lien observé n’est pas une preuve de cause.',
  error: 'Impossible de lire les analyses. Tire vers le bas pour réessayer.',
} as const;

const STATUS_LABEL: Record<DiscoveryStatus, string> = {
  observed: 'Observé',
  probable: 'Probable',
  confirmed: 'Confirmé',
  disappeared: 'Disparu',
};

export const DISCOVERIES = {
  title: 'Découvertes',
  journeys: 'Parcours des liens',
  help: 'Le parcours de chaque lien depuis son premier calcul. Rien n’est effacé.',
  followed: 'Suivis',
  disappeared: 'Disparus',
  none: 'Aucun lien calculé pour l’instant : ils apparaîtront ici dès le premier calcul.',
  error: 'Impossible de lire l’historique des découvertes.',
  name: (estimateKey: string) => LINK_NAMES[estimateKey] ?? estimateKey,
  pill: (status: DiscoveryStatus, unexpected: boolean) =>
    status === 'probable' && unexpected ? 'Probable · inattendu' : STATUS_LABEL[status],
  step: (date: string, status: DiscoveryStatus) => `${date} ${STATUS_LABEL[status].toLowerCase()}`,
  meaning: [
    'Observé : calculé, mais encore incertain.',
    'Probable : le lien ressort de tes données.',
    `Confirmé : net sur tes données ${SETTINGS.analyses.confirmedAfterDays} jours d’affilée.`,
    'Disparu : était probable ou confirmé, et ne l’est plus.',
  ],
  reminder: INSIGHTS.reminder,
} as const;
