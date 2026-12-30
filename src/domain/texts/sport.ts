// Textes de l'onglet Sport, de la saisie de séance et des écrans de détail (lot 5a.1, DESIGN.md « Textes »).

import { countOf, pluralWord } from './common';

/** Nombre à la française, arrondi (« 0,82 ») ; signe moins typographique. */
function decimal(n: number, decimals: number): string {
  return n.toFixed(decimals).replace('.', ',').replace('-', '−');
}

/** Onglet Sport : chargement de la première lecture. */
export const SPORT_SCREEN = {
  loading: 'Chargement de tes séances…',
} as const;

export const SPORT = {
  loadProfileMissing: 'Complète ton profil cardiaque dans Réglages.',
  loadNoSession: 'Aucune séance avec fréquence cardiaque ces 28 derniers jours.',
  hrMaxMissing: 'Indique ta fréquence cardiaque max ou ton année de naissance dans Réglages pour voir tes zones cardiaques.',
  noSessionThisWeek: 'Aucune séance cette semaine : pas encore de zones cardiaques.',
  notEnoughHr: 'Pas assez de fréquence cardiaque enregistrée pendant tes séances pour calculer les zones.',
  sessionsWithoutHr: (n: number) =>
    `${countOf(n, 'séance')} sans fréquence cardiaque suffisante, non ${pluralWord(n, 'comptée')} dans les zones.`,
} as const;

/** Carte « Charge : séances des 28 derniers jours » de l'écran « Contrôle des données ». */
export const LOAD_CHECK = {
  title: 'Charge : activités des 28 derniers jours',
  help: 'Toutes les activités comptent dans la charge ; une séance dure au moins 45 min (musculation : toujours). La fréquence cardiaque doit couvrir au moins la moitié de la durée (une mesure compte au plus 2 min) ; sinon, la charge est estimée d’après au moins 3 activités du même type.',
  profileMissing: 'Indique ton sexe et ta fréquence cardiaque max (ou ton année de naissance) dans Réglages pour voir les points.',
  none: 'Aucune séance ces 28 derniers jours.',
  summary: (measured: number, estimated: number, noHr: number, noRest: number) => {
    const parts = [`${countOf(measured, 'activité mesurée', 'activités mesurées')}`];
    if (estimated) parts.push(`${countOf(estimated, 'activité estimée', 'activités estimées')}`);
    if (noHr) parts.push(`${countOf(noHr, 'activité')} sans assez de fréquence cardiaque ni d’estimation`);
    if (noRest) parts.push(`${countOf(noRest, 'activité')} sans fréquence cardiaque au repos de référence`);
    return `${parts.join(', ')}.`;
  },
  shortHidden: (n: number) =>
    `${countOf(n, 'activité')} de moins de 45 min ${pluralWord(n, 'n’est pas listée', 'ne sont pas listées')} (elles comptent dans la charge).`,
  estimatedPoints: (points: number) => `${countOf(points, 'point')} (estimés)`,
  coverage: (pct: number, samples: number) => `fréquence cardiaque sur ${pct} % de la séance (${countOf(samples, 'mesure')})`,
  points: (points: number) => `${countOf(points, 'point')}`,
  rejected: { 'no-heart-rate': 'non comptée : fréquence cardiaque insuffisante', 'no-resting-hr': 'non comptée : pas de fréquence cardiaque au repos de référence' },
} as const;

export const DETAIL = {
  unfavorable: { hrv: 'Sous ta norme', restingHr: 'Au-dessus de ta moyenne', sleep: 'Nuit courte' },
  band: 'Ta norme',
  today: 'Aujourd’hui',
} as const;

export const BODY = {
  noTarget: 'Indique ton poids visé dans Réglages.',
} as const;

/** Zone travaillée (lot 9, étape 1 ; DESIGN.md, « Écrans du lot 9 »). */
export const ZONE_CARD = {
  title: 'Zone travaillée',
  zones: { upper: 'Haut', lower: 'Bas', full: 'Complet' } as const,
  help: (from: 'sets' | 'weekday' | null, day: Date) =>
    from === 'sets'
      ? 'Proposée d’après tes séries. Facultatif : touche-la de nouveau pour ne rien répondre.'
      : from === 'weekday'
        ? `Proposée d’après ton dernier ${WEEKDAY_NAMES[day.getDay()]}. Facultatif : touche-la de nouveau pour ne rien répondre.`
        : 'Facultatif : sans réponse, Aube ne devine rien.',
} as const;

const WEEKDAY_NAMES = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'] as const;

/** Note d'effort de chaque séance (lot 5d, étape 2 ; DESIGN.md, « Écrans du lot 5d »). */
export const EFFORT = {
  title: 'Note ta séance',
  subtitle: 'Effort ressenti sur toute la séance',
  cardTitle: 'Effort de la séance',
  /** Libellés de l'échelle de Foster (0 à 10) ; les notes sans libellé sont entre deux. */
  scale: ['Repos', 'Très, très facile', 'Facile', 'Modéré', 'Un peu dur', 'Dur', '', 'Très dur', '', '', 'Maximal'] as readonly string[],
  scaleLabel: 'Effort de la séance',
  pick: 'Choisis une note de 0 à 10.',
  save: 'Enregistrer',
  saved: 'Enregistré ✓',
  notFound: 'Séance introuvable : elle a peut-être été supprimée de Health Connect.',
  loadError: 'Impossible de lire tes séances.',
  toRateTitle: 'Séances à noter',
  toRateHelp: 'Ton effort ressenti, de 0 à 10, pour chaque séance des 7 derniers jours.',
  notificationTitle: 'Note ta séance',
  notificationBody: (type: string) => `${type} terminée : quel effort as-tu ressenti, de 0 à 10 ? (5 secondes)`,
} as const;

/** « 7 · Très dur », ou « 6 » pour une note sans libellé. */
export function effortLabel(rpe: number): string {
  const label = EFFORT.scale[rpe];
  return label ? `${rpe} · ${label}` : String(rpe);
}

/** Carte « Charge cardiaque et charge perçue » de Contrôle des données (lot 5d, étape 4). */
export const EFFORT_LOAD = {
  title: 'Charge cardiaque et charge perçue',
  help: 'Compare, sur tes séances d’endurance notées, la charge calculée avec ta fréquence cardiaque et la charge perçue (note × minutes). Si elles vont assez dans le même sens, tes notes complètent la charge : musculation et escalade, et séances sans fréquence cardiaque.',
  profileMissing: 'Indique ton sexe et ta fréquence cardiaque max (ou ton année de naissance) dans Réglages pour voir cette carte.',
  waiting: (n: number, required: number) => `En attente : ${countOf(n, 'séance notée', 'séances notées')} sur ${required}.`,
  link: (r: number | null) => (r === null ? 'Lien : pas encore calculable.' : `Lien entre les deux charges : ${decimal(r, 2)} (sur une échelle de −1 à 1).`),
  factor: (f: number) => `Facteur personnel : ${decimal(f, 2)} point de charge cardiaque par point de charge perçue.`,
  active: 'Règle active : tes notes complètent la charge.',
  inactive: (min: number) => `Règle inactive : le lien doit atteindre ${decimal(min, 1)}.`,
  comparison: (without: number, withNotes: number) =>
    `Charge des 7 derniers jours : ${decimal(without, 0)} sans les notes, ${decimal(withNotes, 0)} avec.`,
} as const;

/** Écran « Ta séance » : les séries de chaque exercice. */
export const STRENGTH_ENTRY = {
  subtitle: 'Tes séries, exercice par exercice',
  done: 'Je l’ai fait',
  skip: 'Pas fait',
  set: (n: number) => `Série ${n}`,
  addSet: 'Ajouter une série',
  removeSet: 'Retirer',
  removeSetA11y: (n: number, exercise: string) => `Retirer la série ${n}, ${exercise}`,
  bestOneRm: 'Meilleure série, 1RM estimé',
};
