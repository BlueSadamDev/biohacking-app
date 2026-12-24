// Textes de Réglages, Sources de données et Mes périodes (lot 5a.1, DESIGN.md « Textes »).

import { countOf, hoursMinutes } from './common';

export const REGLAGES = {
  exportFailed: 'L’export a échoué : choisis un autre dossier et réessaie.',
  eraseFailed: 'L’effacement a échoué.',
  clearConversationFailed: 'L’effacement de la conversation a échoué.',
  /** Champ vide : une invitation plutôt que « à définir ». */
  empty: 'à indiquer',
  choose: 'Choisis',
  targetWeightA11y: 'Poids visé en kg',
  proteinA11y: 'Protéines en grammes par kg de poids',
  quietStart: 'Heures de silence : début',
  quietEnd: 'Heures de silence : fin',
  quietStartA11y: 'Début des heures de silence',
  quietEndA11y: 'Fin des heures de silence',
} as const;

/** Restauration d'une sauvegarde (décembre 2026). Jamais de valeur de santé dans les messages. */
export const RESTORE = {
  button: 'Restaurer une sauvegarde',
  reading: 'Lecture de la sauvegarde…',
  restoring: 'Restauration en cours…',
  cancelled: 'Restauration annulée.',
  none: 'Aucun fichier de sauvegarde d’Aube parmi les fichiers choisis. Choisis les fichiers « aube-… .csv » de ton export.',
  howTitle: 'Choisis les fichiers de ta sauvegarde',
  how: 'À l’écran suivant, ouvre le dossier de ta sauvegarde, touche le menu ⋮ puis « Tout sélectionner », puis « Sélectionner ». Si le dossier contient plusieurs sauvegardes, la plus récente sera prise et annoncée avant toute modification.',
  chooseFiles: 'Choisir les fichiers',
  unreadable: (file: string) => `Le fichier ${file} n’a pas pu être lu. Rien n’a été modifié.`,
  invalid: (file: string, detail: string) => `Le fichier ${file} est abîmé (${detail}). Rien n’a été modifié.`,
  problem: {
    empty: 'fichier vide',
    quotes: 'fichier coupé avant la fin',
    missingColumn: (column: string) => `colonne ${column} absente`,
    cellCount: (line: number) => `ligne ${line} incomplète`,
    number: (line: number, column: string) => `nombre illisible ligne ${line}, colonne ${column}`,
    required: (line: number, column: string) => `case vide ligne ${line}, colonne ${column}`,
  },
  confirmTitle: 'Restaurer cette sauvegarde ?',
  confirm: (date: string, files: number, rows: number, missing: number) =>
    `Sauvegarde du ${date} : ${countOf(files, 'fichier')}, ${countOf(rows, 'ligne')}.` +
    (missing > 0 ? ` ${countOf(missing, 'catégorie absente', 'catégories absentes')} (sauvegarde plus ancienne) : ${missing === 1 ? 'elle ne sera pas touchée' : 'elles ne seront pas touchées'}.` : '') +
    ' Toutes les autres données actuelles de l’app seront remplacées par celles de la sauvegarde. Le modèle du coach n’est pas concerné.',
  cancel: 'Annuler',
  confirmButton: 'Restaurer',
  done: (date: string) =>
    `Sauvegarde du ${date} restaurée. La synchro ajoute maintenant les données de Health Connect plus récentes.`,
  failed: 'La restauration a échoué. Rien n’a été modifié.',
} as const;

export const SOURCES = {
  calibrationLeft: (n: number) =>
    `Encore ${countOf(n, 'nuit complète', 'nuits complètes')} (HRV et FC au repos) avant le score coloré.`,
  dataCheck: 'Contrôle des données',
  /** Lot 5d : accès aux données d'utilisation (temps d'écran du soir). */
  screenTime: 'Temps d’écran du soir',
  screenTimeOn: 'autorisé',
  screenTimeOff: 'non autorisé',
  screenTimeMissing: 'indisponible',
  screenTimeAllow: 'Autoriser',
  screenTimeHelp:
    'Pour pré-remplir « Écran après 21 h » dans le journal : active Aube dans « Accès aux données d’utilisation ». Aube ne garde que le total de minutes par soir, jamais les apps utilisées. Sans cet accès, tu réponds à la main.',
  screenTimeNeedsApk: 'Installe le nouvel APK pour pré-remplir le temps d’écran.',
} as const;

/** Durée en secondes, au dixième : 1234 ms → « 1,2 s ». */
function seconds(ms: number): string {
  return `${String(Math.round(ms / 100) / 10).replace('.', ',')} s`;
}

/** Carte « Rattraper l'historique » de Contrôle des données (lot 5b) : dates et comptages seulement. */
export const HISTORY = {
  title: 'Rattraper l’historique (365 jours)',
  help: 'Lit dans Health Connect les données plus anciennes que celles déjà dans Aube, jusqu’à un an en arrière. Garde l’app ouverte pendant la lecture : elle peut prendre plusieurs minutes.',
  button: 'Rattraper l’historique (365 jours)',
  progress: (done: number, total: number) => `Lecture ${done} sur ${total}…`,
  nothingOlder: 'Aucune donnée plus ancienne trouvée. S’il en existe dans Health Connect, vérifie que « Accéder aux anciennes données » est activé pour Aube (Health Connect > Aube > Accès supplémentaires).',
  failed: (n: number) => `${countOf(n, 'lecture')} ${n < 2 ? 'n’a' : 'n’ont'} pas abouti : relance le rattrapage plus tard.`,
  oldestTitle: 'Plus ancien enregistrement, par source',
  oldest: (label: string, origin: string, date: string) => `${label} · ${origin} : depuis le ${date}`,
  error: (detail: string) => `Le rattrapage a échoué : ${detail}`,
} as const;

/** Carte « Dernières synchros » de Contrôle des données (lot 5b) : comptages et durées seulement. */
/** Contrôle des données : dernier échec d'enregistrement d'une saisie (type d'erreur seulement). */
export const WRITE_ERRORS = {
  title: 'Enregistrements de tes saisies',
  help: 'Dernier enregistrement refusé par la base (journal…). Seul le type d’erreur est gardé, jamais ce que tu avais saisi.',
  none: 'Aucun échec d’enregistrement.',
  kind: { busy: 'base occupée', disk: 'stockage plein', other: 'autre erreur' } as const,
  screen: { journal: 'journal du matin' } as Record<string, string>,
  line: (screen: string, kind: string, code: number | null, when: string) =>
    `Dernier échec : ${screen}, ${kind}${code === null ? '' : ` (code ${code})`}, le ${when}.`,
} as const;

/** Listes repliées de Contrôle des données (décembre 2026). */
export const FOLDED_LIST = {
  more: (hidden: number) => (hidden === 1 ? 'Voir l’élément plus ancien' : `Voir les ${hidden} éléments plus anciens`),
  less: 'Replier',
} as const;

/** Essais du coach (décembre 2026) : comparaison des modèles, comptages et durées seulement. */
export const COACH_RUNS = {
  title: 'Essais du coach',
  help: (kept: number) =>
    `Pour comparer les modèles : issue et durée des ${countOf(kept, 'dernière rédaction', 'dernières rédactions')} (bilans, « Pourquoi ? », questions), jamais le texte.`,
  none: 'Aucune rédaction relevée pour l’instant.',
  count: (n: number) => countOf(n, 'rédaction', 'rédactions'),
  detail: (firstTry: number, retried: number, salvaged: number, fallback: number, stopped: number) =>
    [
      `${firstTry} du premier coup`,
      `${retried} après un nouvel essai`,
      ...(salvaged ? [`${countOf(salvaged, 'synthèse gardée', 'synthèses gardées')} avec les actions de l’app`] : []),
      `${fallback} remplacée${fallback > 1 ? 's' : ''} par le texte de l’app`,
      ...(stopped ? [`${countOf(stopped, 'arrêtée', 'arrêtées')}`] : []),
    ].join(' · '),
  mean: (ms: number | null) => (ms === null ? 'durée moyenne inconnue' : `${seconds(ms)} en moyenne, chargement compris`),
} as const;

export const SYNC_RUNS = {
  title: 'Dernières synchros',
  help: (kept: number) =>
    `Durées et comptages des ${countOf(kept, 'dernière synchro', 'dernières synchros')}, pour comparer avant et après les optimisations. Touche une synchro pour le détail par type.`,
  none: 'Aucune synchro mesurée pour l’instant.',
  running: (since: string) => `Synchro en cours de mesure depuis le ${since}.`,
  /** Écran de diagnostic seulement : détail technique de l'échec d'enregistrement d'un relevé. */
  saveError: (detail: string) => `Dernier relevé non enregistré : ${detail}`,
  origin: { launch: 'ouverture', background: 'tâche de fond', button: 'bouton', diagnostic: 'contrôle des données' } as const,
  heartRateNight: 'Fréquence cardiaque (dernière nuit)',
  seconds,
  line: (origin: string, totalMs: number, homeReadyMs: number | null) =>
    homeReadyMs === null
      ? `${origin} · ${seconds(totalMs)} en tout`
      : `${origin} · accueil à jour en ${seconds(homeReadyMs)} · ${seconds(totalMs)} en tout`,
  totals: (calls: number, read: number, written: number, inserted: number) =>
    `${countOf(calls, 'appel')} à Health Connect · ${countOf(read, 'enregistrement lu', 'enregistrements lus')} · ${countOf(written, 'ligne écrite', 'lignes écrites')}, dont ${countOf(inserted, 'nouvelle', 'nouvelles')}`,
  access: (calls: number) => `Accès à Health Connect : ${countOf(calls, 'appel')}`,
  nights: (runs: number, readMs: number, computeMs: number) =>
    runs === 0
      ? 'Calcul des nuits : aucun pendant cette synchro'
      : `Calcul des nuits : ${countOf(runs, 'fois', 'fois')}, lecture en base ${seconds(readMs)}, calcul ${seconds(computeMs)}`,
  type: (label: string, durationMs: number, calls: number, read: number, written: number, inserted: number) =>
    `${label} : ${seconds(durationMs)} · ${countOf(calls, 'appel')} · ${read} lus · ${written} écrits, dont ${inserted} nouveaux`,
  denied: (label: string) => `${label} : permission refusée`,
  error: (label: string) => `${label} : lecture impossible`,
  stepsTitle: 'Autres étapes :',
  step: {
    access: 'Accès à Health Connect',
    'home-reload': 'Relecture de l’accueil (dernière nuit)',
    alerts: 'Alertes',
    'strength-reminder': 'Rappel de saisie de musculation',
    'effort-reminder': 'Rappel de note d’effort',
    'effort-reached': 'Cible d’effort atteinte',
    'screen-time': 'Temps d’écran du soir',
    'period-reminder': 'Rappel des périodes',
    experiments: 'Expériences',
    'final-reload': 'Relecture finale de l’accueil',
    'morning-notification': 'Notification du matin',
  } as const,
  stepLine: (label: string, durationMs: number) => `${label} : ${seconds(durationMs)}`,
  other: (ms: number) => `Non attribué : ${seconds(ms)}`,
  noSteps: 'Étapes non chronométrées pour cette synchro (relevé plus ancien).',
} as const;

/** Cartes « qualité des données » de Contrôle des données (lot 5b) : dates et comptages seulement. */
export const QUALITY = {
  mergedTitle: 'Séances fusionnées (90 jours)',
  mergedHelp: 'Activités qui se chevauchaient, réunies en une seule avant tout calcul (charge, zones, séances).',
  mergedNone: 'Aucune activité fusionnée.',
  merged: (date: string, count: number) => `${date} : ${countOf(count, 'activité réunie', 'activités réunies')}`,
  joinedTitle: 'Nuits réunies (90 jours)',
  joinedHelp: 'Sommeils d’une même nuit séparés de moins de 60 min, comptés comme une seule nuit (l’éveil entre deux parties ne compte pas).',
  joinedNone: 'Aucune nuit coupée.',
  joined: (date: string, parts: number) => `Nuit du ${date} : ${countOf(parts, 'partie')}`,
  discardedTitle: 'Mesures écartées (90 jours)',
  discardedHelp: 'Valeurs impossibles, ou très éloignées des autres mesures de la nuit, retirées avant les moyennes.',
  discardedNone: 'Aucune mesure écartée.',
  discardedTotal: (n: number) => `${countOf(n, 'mesure écartée', 'mesures écartées')} en tout.`,
  discarded: (date: string, hrv: number, restingHr: number) =>
    `Nuit du ${date} : HRV ${countOf(hrv, 'mesure')}, FC au repos ${countOf(restingHr, 'mesure')}`,
  estimatedTitle: 'Charges estimées (28 jours)',
  estimatedHelp: 'Activités sans assez de fréquence cardiaque : charge estimée d’après au moins 3 activités du même type des 28 derniers jours.',
  estimatedNone: 'Aucune charge estimée.',
  estimated: (date: string, type: string, duration: string) => `${date} · ${type} · ${duration}`,
} as const;

/** Nombre au format français : 1 décimale au plus, signe « − » pour un nombre négatif. */
function frenchNumber(n: number, decimals = 1): string {
  const fixed = Math.abs(n).toFixed(decimals).replace(/\.0+$/, '').replace('.', ',');
  return `${n < 0 && Number(fixed.replace(',', '.')) !== 0 ? '−' : ''}${fixed}`;
}

/**
 * Cartes des analyses calculées en silence (lot 5b, étape 4), dans Contrôle des données seulement
 * jusqu'au lot 5c : statut, estimation, fourchette, certitude en mots.
 */
export const ANALYSES = {
  title: 'Analyses en préparation',
  help: 'Calculées une fois par jour. Celles qui sont assez sûres s’affichent dans Tendances, « Toutes les découvertes », avec le parcours de chaque lien.',
  none: 'Pas encore calculées : elles le seront après la première synchro du matin.',
  computedAt: (date: string, time: string) => `Calculées le ${date} à ${time}.`,
  names: {
    'fitness-fatigue': 'Forme et fatigue',
    maintenance: 'Calories de maintien',
    'score-validation': 'Validation du score de récupération',
    'alcohol-caffeine': 'Alcool et caféine, à conditions égales',
    'late-meal': 'Repas tardif',
    'late-intense-session': 'Séance intense finie moins d’une heure avant le coucher',
    'screen-bedtime': 'Écran du soir et coucher',
    daylength: 'Durée du jour et sommeil',
  } as Record<string, string>,
  waiting: (days: number, required: number) => `En attente de données : ${days} sur ${required} jours.`,
  missing: (kind: 'weighings' | 'yes' | 'no', have: number, need: number) =>
    kind === 'weighings'
      ? `En attente : ${countOf(have, 'pesée')} sur ${need} nécessaires (28 derniers jours).`
      : `En attente : ${countOf(have, kind === 'yes' ? 'jour « oui »' : 'jour « non »', kind === 'yes' ? 'jours « oui »' : 'jours « non »')} sur ${need} nécessaires.`,
  blockedProfile: 'En attente : indique ta fréquence cardiaque max et ton sexe dans Réglages.',
  blockedLoad: 'En attente : charge non fiable (trop d’activités sans fréquence cardiaque).',
  blockedRange: 'En attente : il faut des jours plus courts et plus longs dans tes nuits (au moins 3 h d’écart de durée du jour).',
  computed: (days: number) => `Calculée sur ${countOf(days, 'jour')}.`,
  unexpected: 'Résultat inattendu (contraire à la recherche) : il faut deux fois plus de jours avant de le retenir.',
  certainty: (c: string) => `certitude ${c}`,
  /** Lot 6b : effet sur les mêmes jours, sans puis avec les autres habitudes. */
  adjusted: (key: string, before: number, others: readonly string[]) =>
    `  sans les autres habitudes : ${ESTIMATES[key] ? ESTIMATES[key].format(before) : frenchNumber(before)} (tenu compte de : ${others.join(', ')})`,
  linked: (a: string, b: string, share: number) => `Inséparables : ${a} et ${b}, ensemble ${Math.round(share * 100)} % du temps.`,
  habits: { alcohol: 'alcool', caffeine: 'caféine', 'late-meal': 'repas tardif', 'late-session': 'séance tardive' } as Record<string, string>,
  estimate: (key: string, value: number, low: number, high: number, certainty: string): string => {
    const f = ESTIMATES[key];
    if (!f) return `${key} : ${frenchNumber(value)} (de ${frenchNumber(low)} à ${frenchNumber(high)}), certitude ${certainty}`;
    return `${f.label} : ${f.format(value)} (de ${f.format(low)} à ${f.format(high)}), certitude ${certainty}`;
  },
} as const;

const plain = (unit: string, decimals = 1) => (v: number) => `${frenchNumber(v, decimals)} ${unit}`;

/** Libellé et format de chaque estimation (ms, bpm, minutes, kcal, corrélation, jours). */
const ESTIMATES: Record<string, { label: string; format: (v: number) => string }> = {
  fatigueDays: { label: 'Durée de la fatigue', format: (v) => countOf(Math.round(v), 'jour') },
  maintenanceKcal: { label: 'Calories de maintien', format: plain('kcal', 0) },
  scoreEnergy: { label: 'Score et énergie ressentie (corrélation)', format: (v) => frenchNumber(v, 2) },
  scoreStrength: { label: 'Score et force du jour (corrélation)', format: (v) => frenchNumber(v, 2) },
  alcoholHrv: { label: 'Alcool → HRV de la nuit', format: plain('ms') },
  alcoholNightHr: { label: 'Alcool → fréquence cardiaque au repos de la nuit', format: plain('bpm') },
  alcoholSleep: { label: 'Alcool → durée du sommeil', format: plain('min', 0) },
  alcoholHrvDay2: { label: 'Alcool → HRV de la deuxième nuit', format: plain('ms') },
  caffeineSleep: { label: 'Caféine après 14 h → durée du sommeil', format: plain('min', 0) },
  caffeineHrv: { label: 'Caféine après 14 h → HRV de la nuit', format: plain('ms') },
  lateMealNightHr: { label: 'Repas tardif → fréquence cardiaque au repos de la nuit', format: plain('bpm') },
  lateMealHrv: { label: 'Repas tardif → HRV de la nuit', format: plain('ms') },
  lateSessionSleep: { label: 'Séance intense tardive → durée du sommeil', format: plain('min', 0) },
  lateSessionHrv: { label: 'Séance intense tardive → HRV de la nuit', format: plain('ms') },
  screenBedtime: { label: 'Écran du soir → heure du coucher (par heure d’écran)', format: plain('min', 0) },
  screenSleep: { label: 'Écran du soir → durée du sommeil, à coucher égal (par heure d’écran)', format: plain('min', 0) },
  daylengthSleep: { label: 'Durée du jour → durée du sommeil (par heure de jour)', format: plain('min', 0) },
};

/** Noms des types d'alerte, pour Contrôle des données (lot 5c). */
const ALERT_RULE_NAMES: Record<string, string> = {
  overload: 'Surcharge',
  'illness-or-stress': 'Fatigue ou stress',
  'load-high': 'Charge élevée',
  'hrv-low': 'HRV basse',
  'resting-hr-high': 'FC au repos haute',
  'sleep-short': 'Sommeil court',
  'bedtime-irregular': 'Coucher irrégulier',
  'load-under': 'Sous-charge',
  'protein-low': 'Protéines basses',
  'weight-trend': 'Tendance du poids',
  'strength-stagnation': 'Force qui stagne',
};

/** Carte « Avis sur les alertes » de Contrôle des données (lot 5c, étape 1) : comptages seulement. */
export const ALERT_FEEDBACK = {
  title: (days: number) => `Avis sur les alertes (${days} jours)`,
  help: (minFeedback: number, sharePct: number, minFalse: number) =>
    `Par type d’alerte. Un ajustement du seuil pourra être proposé à partir de ${minFeedback} avis, dont au moins ${sharePct} % et au moins ${minFalse} « Fausse alerte ».`,
  none: 'Aucun avis donné sur cette période.',
  rule: (rule: string) => ALERT_RULE_NAMES[rule] ?? rule,
  counts: (total: number, useful: number, notUseful: number, falseAlarm: number) =>
    `${countOf(total, 'avis', 'avis')} : ${useful} « Utile », ${notUseful} « Pas utile », ${falseAlarm} « Fausse alerte »`,
  reaches: 'Seuil de proposition atteint.',
  notYet: 'Seuil de proposition pas atteint.',
} as const;

/** Nom d'alerte dans une phrase : minuscule initiale, sauf sigle (« HRV basse », « sommeil court »). */
function inSentence(name: string): string {
  return /^[A-Z]{2}/.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1);
}

/** Seuil d'une alerte qu'on peut assouplir, en mots (carte d'ajustement et « Alertes ajustées »). */
function tuningThreshold(rule: string, value: number, proteinWindowDays: number): string {
  switch (rule) {
    case 'hrv-low':
      return `${countOf(value, 'écart-type', 'écarts-types')} sous ta moyenne`;
    case 'resting-hr-high':
      return `${countOf(value, 'battement')} au-dessus de ta moyenne`;
    case 'sleep-short':
      return `moins de ${hoursMinutes(value)} par nuit`;
    case 'bedtime-irregular':
      return `${value} min d’écart entre tes couchers`;
    case 'protein-low':
      return `plus de ${value} jours sur ${proteinWindowDays} sous ta cible`;
    default:
      return String(value);
  }
}

/** Réglages > Notifications : ajustement d'une alerte d'après les avis (lot 5c, étape 4). */
export const ALERT_TUNING = {
  proposalLabel: (rule: string) => `Ajuster l’alerte ${inSentence(ALERT_RULE_NAMES[rule] ?? rule)} ?`,
  finding: (falseAlarm: number, total: number, days: number) =>
    `Ces ${days} derniers jours, *${falseAlarm} de tes ${total} avis* sur cette alerte disent « Fausse alerte ».`,
  /** Proposition forcée depuis Contrôle des données (APK de développement) : les vrais comptages, sans relief. */
  testFinding: (falseAlarm: number, total: number) =>
    `Proposition de test : le seuil d’avis n’est pas atteint (${countOf(total, 'avis', 'avis')}, dont ${falseAlarm} « Fausse alerte »).`,
  why: (rule: string) =>
    rule === 'hrv-low'
      ? 'Un seuil un cran plus souple fera sonner cette alerte un peu moins souvent. Ta norme et ton score ne changent pas.'
      : 'Un seuil un cran plus souple fera sonner cette alerte un peu moins souvent. Tu pourras rétablir l’ancien seuil.',
  change: (rule: string, from: number, to: number, proteinWindowDays: number) =>
    `Seuil : ${tuningThreshold(rule, from, proteinWindowDays)} → ${tuningThreshold(rule, to, proteinWindowDays)}`,
  adjust: 'Ajuster',
  keep: 'Garder tel quel',
  adjusted: 'Alerte ajustée : le nouveau seuil compte dès la prochaine synchro.',
  kept: (days: number) => `Seuil gardé. Pas de nouvelle proposition pour cette alerte avant ${days} jours.`,
  saveFailed: 'Pas enregistré. Réessaie dans un instant.',
  /** Groupe « Alertes ajustées ». */
  groupTitle: 'Alertes ajustées',
  ruleName: (rule: string) => ALERT_RULE_NAMES[rule] ?? rule,
  adjustedOn: (date: string, falseAlarm: number, total: number) =>
    total > 0
      ? `Ajustée le ${date}, d’après ${falseAlarm} « Fausse alerte » sur ${countOf(total, 'avis', 'avis')}.`
      : `Ajustée le ${date}.`,
  nextOn: (date: string) => `Prochain ajustement possible à partir du ${date}.`,
  restore: 'Rétablir l’ancien seuil',
  restoreConfirmTitle: 'Rétablir l’ancien seuil ?',
  restoreConfirm: (days: number) =>
    `L’alerte reprend son seuil précédent. Aucun nouvel ajustement ne sera proposé pour elle avant ${days} jours.`,
  cancel: 'Annuler',
  restored: 'Ancien seuil rétabli : il compte dès la prochaine synchro.',
} as const;

/** Bouton de test de Contrôle des données (APK de développement seulement). */
export const ALERT_TUNING_TEST = {
  title: 'Tester l’ajustement d’une alerte',
  help: 'APK de développement seulement. Choisis une alerte : sa proposition s’affiche dans Réglages > Notifications, même sans assez d’avis. « Ajuster » change vraiment le seuil ; « Rétablir l’ancien seuil » le remet.',
  maxed: 'cran maximal atteint',
  done: (name: string) => `Proposition prête pour « ${name} » : ouvre Réglages.`,
} as const;
