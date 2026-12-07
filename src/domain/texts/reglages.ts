// Textes de Réglages, Sources de données et Mes périodes (lot 5a.1, DESIGN.md « Textes »).

import { countOf } from './common';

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
export const SYNC_RUNS = {
  title: 'Dernières synchros',
  help: (kept: number) =>
    `Durées et comptages des ${countOf(kept, 'dernière synchro', 'dernières synchros')}, pour comparer avant et après les optimisations. Touche une synchro pour le détail par type.`,
  none: 'Aucune synchro mesurée pour l’instant.',
  running: (since: string) => `Synchro en cours de mesure depuis le ${since}.`,
  /** Écran de diagnostic seulement : détail technique de l'échec d'enregistrement d'un relevé. */
  saveError: (detail: string) => `Dernier relevé non enregistré : ${detail}`,
  origin: { launch: 'ouverture', background: 'tâche de fond', button: 'bouton' } as const,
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
  help: 'Calculées une fois par jour, en silence : elles s’afficheront dans Tendances à partir de l’étape 2 du lot 5c.',
  none: 'Pas encore calculées : elles le seront après la première synchro du matin.',
  computedAt: (date: string, time: string) => `Calculées le ${date} à ${time}.`,
  names: {
    'fitness-fatigue': 'Forme et fatigue',
    maintenance: 'Calories de maintien',
    'score-validation': 'Validation du score de récupération',
    'alcohol-caffeine': 'Alcool et caféine, à conditions égales',
    'late-meal': 'Repas tardif',
    'late-intense-session': 'Séance intense finie moins d’une heure avant le coucher',
  } as Record<string, string>,
  waiting: (days: number, required: number) => `En attente de données : ${days} sur ${required} jours.`,
  missing: (kind: 'weighings' | 'yes' | 'no', have: number, need: number) =>
    kind === 'weighings'
      ? `En attente : ${countOf(have, 'pesée')} sur ${need} nécessaires (28 derniers jours).`
      : `En attente : ${countOf(have, kind === 'yes' ? 'jour « oui »' : 'jour « non »', kind === 'yes' ? 'jours « oui »' : 'jours « non »')} sur ${need} nécessaires.`,
  blockedProfile: 'En attente : indique ta fréquence cardiaque max et ton sexe dans Réglages.',
  blockedLoad: 'En attente : charge non fiable (trop d’activités sans fréquence cardiaque).',
  computed: (days: number) => `Calculée sur ${countOf(days, 'jour')}.`,
  unexpected: 'Résultat inattendu (contraire à la recherche) : il faut deux fois plus de jours avant de le retenir.',
  certainty: (c: string) => `certitude ${c}`,
  estimate: (key: string, value: number, low: number, high: number, certainty: string): string => {
    const f = ESTIMATES[key];
    if (!f) return `${key} : ${frenchNumber(value)} (de ${frenchNumber(low)} à ${frenchNumber(high)}), certitude ${certainty}`;
    return `${f.label} : ${f.format(value)} (de ${f.format(low)} à ${f.format(high)}), certitude ${certainty}`;
  },
  discoveriesTitle: 'Historique des découvertes',
  discoveriesHelp: 'Une ligne par lien et par jour, gardée en base. Ici, le dernier état de chaque lien.',
  discoveriesNone: 'Aucune découverte pour l’instant.',
  status: { observed: 'observé', probable: 'probable', confirmed: 'confirmé', disappeared: 'disparu' } as Record<string, string>,
  discovery: (key: string, status: string, date: string) => `${ESTIMATES[key.split(':')[1]]?.label ?? key} : ${status} (au ${date})`,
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
