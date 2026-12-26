// Textes du programme (lot 7, étape 3 ; DESIGN.md, « Écrans du lot 7 »).

import type { ClimbPlace, Feasibility, Limit, Milestone, MilestoneState, Pain, PhaseKey, PrepItem, Relief, SessionKind, SummitAnswers } from '../program';
import { SETTINGS } from '../settings';
import { countOf, frenchNumber, hoursMinutes, joinList } from './common';

function day(key: string, options: Intl.DateTimeFormatOptions): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12).toLocaleDateString('fr-FR', options).replace(/^1 /, '1er ');
}
/** « 13 septembre ». */
export const dayMonth = (key: string): string => day(key, { day: 'numeric', month: 'long' });
/** « 13 septembre 2027 ». */
export const fullDate = (key: string): string => day(key, { day: 'numeric', month: 'long', year: 'numeric' });
/** « septembre 2027 ». */
export const monthYear = (key: string): string => day(key, { month: 'long', year: 'numeric' });
/** « 5 avr. ». */
export const shortDay = (key: string): string => day(key, { day: 'numeric', month: 'short' });

export const PROGRAM = {
  title: 'Programme',
  empty: 'Choisis un sommet et une date : Aube remonte le temps jusqu’à aujourd’hui et te propose un plan, semaine par semaine.',
  create: 'Créer un programme',
  draftTitle: 'Programme en préparation',
  draftHelp: 'Tes réponses sont gardées. Rien ne démarre sans ton accord.',
  resume: 'Reprendre',
  discard: 'Abandonner cette préparation',
  discardTitle: 'Abandonner cette préparation ?',
  discardHelp: 'Tes réponses seront effacées.',
  loadError: 'Impossible de lire ton programme.',
  countdown: (days: number) => `J-${days}`,
  goalDay: 'Jour J',
  countdownA11y: (days: number) => `Encore ${countOf(days, 'jour')}`,
  goalDayText: 'C’est aujourd’hui. *Bonne ascension.*',
  startsOn: (monday: string) => `Commence lundi ${dayMonth(monday)}`,
  weekOf: (phase: PhaseKey, index: number, total: number) => `${PHASES[phase].name} · semaine ${index + 1} sur ${total}`,
  thisWeek: 'Cette semaine',
  firstWeek: 'Première semaine',
  weekTotal: 'Temps d’activité',
  weekLong: 'Sortie longue',
  weekType: 'Semaine type',
  longest: 'Plus longue sortie prévue',
  lightWeeks: 'Semaine plus légère',
  lightWeeksValue: `1 sur ${SETTINGS.program.lightWeekEvery}`,
  unavailable: 'Semaine indisponible : *rien n’est prévu*, et rien ne sera à rattraper.',
  light: 'Semaine *plus légère*, pour récupérer avant la suite.',
  relief: 'Semaine avec un *week-end en relief* : c’est la sortie qui compte le plus.',
  taper: 'Allègement : *moins de volume*, pour arriver reposé.',
  normal: 'Garde ta *sortie longue* : c’est la séance qui compte le plus.',
  planRow: 'Rétroplanning',
  nextStep: (text: string, by: string) => `Prochaine étape : ${text.charAt(0).toLowerCase()}${text.slice(1)}, avant le ${dayMonth(by)}`,
  noStep: 'Phases et étapes de contrôle',
  prepRow: 'À préparer',
  prepDone: (done: number, total: number) => (done === total ? 'Tout est coché' : `${frenchNumber(done)} sur ${frenchNumber(total)}`),
  prepHelp: 'Aube te le rappelle, sans pouvoir le vérifier.',
  past: 'Programmes précédents',
  current: 'En cours',
  weeks: (n: number) => countOf(n, 'semaine'),
  phaseDates: (start: string, end: string) => `${dayMonth(start)} – ${dayMonth(end)}`,
  before: (by: string) => `Avant le ${dayMonth(by)}`,
  edit: 'Modifier mes réponses',
  editHelp: 'Le plan sera recalculé à partir de lundi, après ton accord.',
  stop: 'Arrêter le programme',
  stopTitle: 'Arrêter le programme ?',
  stopHelp: 'Il restera consultable dans « Programmes précédents ». Tu pourras en créer un autre.',
  stopConfirm: 'Arrêter',
  cancel: 'Annuler',
  notFound: 'Programme introuvable.',
  // Résumé
  summaryTitle: 'Ton programme',
  opinion: 'L’avis d’Aube',
  verdict: { realistic: 'Réaliste', tight: 'Serré', unlikely: 'Peu réaliste' },
  answers: 'Tes réponses',
  change: 'Modifier',
  result: 'Ce que ça donne',
  start: 'Démarrer le programme',
  update: 'Mettre à jour le programme',
  keep: 'Garder pour plus tard',
  disclaimer: 'Aube donne des repères d’entraînement. Elle ne juge ni l’altitude, ni la technique, ni la météo.',
  disclaimerGuide: 'Ton guide a le dernier mot.',
  blockedTitle: 'Avant de commencer',
  blocked: 'Aube ne propose *aucun plan sans l’accord d’un médecin*. Quand tu l’auras, coche la confirmation.',
  blockedButton: 'Revenir à la question sur la santé',
  incomplete: 'Il manque des réponses pour calculer ton plan.',
  badDate: 'La date est trop proche ou déjà passée. Choisis-en une autre.',
  painAdvice: 'Départ plus doux. Si la douleur dure ou augmente, *parles-en à un professionnel de santé*.',
} as const;

export const PHASES: Record<PhaseKey, { name: string; aim: string }> = {
  foundation: { name: 'Fondation', aim: 'Régularité, endurance douce, force des jambes.' },
  development: { name: 'Développement', aim: 'Sorties plus longues, plus de montée.' },
  specific: { name: 'Spécifique', aim: 'Longues journées et sac chargé.' },
  maintenance: { name: 'Entretien', aim: 'Garder ta forme : il reste trop peu de temps pour progresser beaucoup.' },
  taper: { name: 'Allègement', aim: 'Moins de volume, pour arriver reposé.' },
};

/** But de la phase, avec le poids du sac quand il est connu (du quart au poids du jour J). */
export function phaseAim(key: PhaseKey, packKg: number | null, legsExcluded: boolean): string {
  const aim = key === 'foundation' && legsExcluded ? 'Régularité et endurance douce.' : PHASES[key].aim;
  if (!packKg || (key !== 'development' && key !== 'specific')) return aim;
  const kg = key === 'development' ? Math.max(1, Math.round(packKg / 4)) : packKg;
  return `${aim} Une marche avec ${key === 'development' ? 'un sac léger' : 'le sac du jour J'} (${frenchNumber(kg)} kg) toutes les deux semaines.`;
}

export function milestoneText(m: Milestone): string {
  const climb = m.climbM === null ? '' : `, ${m.climbM} m de montée`;
  if (m.kind === 'two-days') return `Deux jours d’affilée, ${hoursMinutes(m.minutes)}${climb} par jour`;
  return `${m.kind === 'relief' ? 'Sortie en relief' : 'Marche'} de ${hoursMinutes(m.minutes)}${climb}`;
}

export const MILESTONE_STATE: Record<MilestoneState, string> = {
  done: 'Fait',
  todo: 'À venir',
  missed: 'Pas atteinte',
  'no-climb': 'Montée manquante',
};

const KINDS: Record<SessionKind, [string, string]> = {
  endurance: ['endurance douce', 'endurances douces'],
  climb: ['montée', 'montées'],
  legs: ['force des jambes', 'forces des jambes'],
  long: ['sortie longue', 'sorties longues'],
};

/** « 2 endurances douces, 1 force des jambes et 1 sortie longue ». */
export function weekTypeText(kinds: readonly SessionKind[]): string {
  return joinList([...new Set(kinds)].map((k) => countOf(kinds.filter((x) => x === k).length, ...KINDS[k])));
}

export const PREP: Record<PrepItem, string> = {
  guide: 'Réserver le guide',
  'choose-guide': 'Décider si tu prends un guide',
  hut: 'Réserver le refuge',
  gear: 'S’entraîner aux crampons et au piolet',
  'altitude-night': 'Passer une nuit en altitude avant le sommet',
  acclimatization: 'Prévoir les jours d’acclimatation',
  doctor: 'Parler du projet à un médecin',
};

const LIMIT_TEXT: Record<Limit, (a: SummitAnswers, weeks: number) => string> = {
  weeks: (_, weeks) => `*${countOf(weeks, 'semaine')}* d’ici la date`,
  hours: (a) => `*${a.hours} h par semaine*`,
  relief: (a) => (a.relief === 'none' ? '*aucun week-end en relief*' : '*peu de week-ends en relief*'),
};

/** Raison de l'avis : ce qui limite, ou ce qui laisse de la marge. */
export function reasonText(a: SummitAnswers, weeks: number, limits: readonly Limit[]): string {
  if (limits.length === 0) return `*${countOf(weeks, 'semaine')} et ${a.hours} h par semaine* laissent de la marge pour progresser sans te presser.`;
  const parts = joinList(limits.map((l) => LIMIT_TEXT[l](a, weeks)));
  const sentence = parts.replace(/^(\*?)(.)/, (_, star: string, c: string) => star + c.toUpperCase());
  return `${sentence} : ${limits.length > 1 ? 'ces points laissent' : 'ce point laisse'} peu de marge pour les longues journées.`;
}

const GAIN: Record<Limit, string> = {
  weeks: 'décale la date',
  hours: 'libère un peu plus de temps',
  relief: 'ajoute un week-end en relief',
};

export function gainText(f: Feasibility): string | null {
  if (f.limits.length === 0) return null;
  return `Pour gagner de la marge : ${[...f.limits.map((l) => GAIN[l]), 'prévois un sommet plus facile avant'].join(', ou ')}.`;
}

export const WEEKDAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'] as const;

const f = SETTINGS.program;

/** Questionnaire « Sommet » : question, à quoi sert la réponse, choix. */
export const QUESTIONS = {
  title: 'Questionnaire',
  progress: (index: number, total: number) => `Ton sommet · question ${index + 1} sur ${total}`,
  next: 'Suivant',
  finish: 'Voir le résumé',
  unknown: 'Je ne sais pas',
  later: 'Tu pourras changer cette réponse plus tard.',
  saveError: 'Pas enregistré. *Réessaie dans un instant.*',
  name: { q: 'Quel sommet veux-tu gravir\u00a0?', why: 'Ce nom reste sur ton téléphone.', placeholder: 'Nom du sommet' },
  date: {
    q: 'Quand veux-tu y être\u00a0?',
    why: 'Le plan remonte le temps depuis cette date. Si tu ne connais que le mois, laisse le 1er.',
    month: 'Mois',
    day: 'Jour',
    invalid: `Choisis une date dans au moins ${f.minWeeks + 1} semaines et moins de 2 ans.`,
    earlier: 'plus tôt',
    later: 'plus tard',
  },
  altitude: { q: 'Quelle est son altitude\u00a0?', why: `À partir de ${f.highAltitudeM} m, Aube te rappelle l’acclimatation et le matériel.`, label: 'Altitude' },
  effort: {
    q: 'Combien de jours, et quelle montée le plus gros jour\u00a0?',
    why: 'La montée du plus gros jour fixe la durée de tes plus longues sorties.',
    days: 'Nombre de jours',
    climb: 'Montée du plus gros jour',
  },
  guide: { q: 'Pars-tu avec un guide\u00a0?', why: 'La réponse complète ta liste « À préparer ».', yes: 'Oui', no: 'Non', undecided: 'Pas encore décidé' },
  hours: {
    q: 'Combien d’heures par semaine peux-tu t’entraîner\u00a0?',
    why: 'C’est le maximum d’une semaine normale, activités gardées comprises.',
    known: 'Prérempli avec ta moyenne des 4 dernières semaines.',
    label: 'Heures par semaine',
    value: (h: number) => `${h} h`,
  },
  days: { q: 'Quels jours es-tu disponible\u00a0?', why: 'Au moins deux jours. Aube prévoit 5 séances au plus.', long: 'Ton jour pour la sortie longue' },
  kept: {
    q: 'Quelles activités veux-tu garder\u00a0?',
    why: 'Elles comptent dans tes heures, elles ne s’ajoutent pas. Voici celles des 30 derniers jours.',
    none: 'Aucune activité récente. Continue avec « Suivant ».',
  },
  unavailable: { q: 'Y a-t-il des semaines où tu ne pourras pas t’entraîner\u00a0?', why: 'Touche le lundi de chaque semaine concernée. Rien n’y sera prévu.' },
  pain: { q: 'As-tu une douleur ou une blessure en ce moment\u00a0?', why: 'Le départ sera plus doux, et certaines séances seront écartées.' },
  medical: {
    q: 'As-tu déjà eu un malaise ou une douleur dans la poitrine à l’effort, un problème de cœur connu, ou un médecin qui te déconseille l’effort\u00a0?',
    why: 'Si oui, l’accord d’un médecin passe avant le plan. Aube ne garde que ta confirmation, jamais la raison.',
    no: 'Non',
    yes: 'Oui',
    confirm: 'Un médecin m’a donné son accord pour cet entraînement',
    wait: 'Sans cet accord, tu peux finir le questionnaire, mais Aube ne proposera pas de plan.',
    known: 'Tu as déjà répondu. Réponds à nouveau si ta situation a changé.',
  },
  longest: { q: 'Quelle est ta plus longue marche des 12 derniers mois\u00a0?', why: 'Elle sert de départ si tu n’as pas marché longtemps récemment.', label: 'Durée' },
  experience: {
    q: 'As-tu déjà marché ou dormi au-dessus de 3 000 m\u00a0?',
    why: 'La réponse complète ta liste « À préparer ».',
    never: 'Jamais',
    once: 'Une fois',
    several: 'Plusieurs fois',
  },
  gear: { q: 'As-tu déjà utilisé des crampons et un piolet\u00a0?', why: 'Sinon, Aube te rappellera de t’y entraîner.', yes: 'Oui', no: 'Non' },
  places: { q: 'Où peux-tu monter en semaine\u00a0?', why: 'Sans endroit où monter, le plan mise sur la force des jambes.', none: 'Nulle part' },
  relief: { q: 'Combien de week-ends en montagne ou en relief d’ici là\u00a0?', why: 'Rien ne remplace vraiment une longue journée de montée. Ta réponse place les étapes de contrôle.' },
  pack: { q: 'Quel sera le poids de ton sac le jour J\u00a0?', why: 'Tu t’y habitueras peu à peu, à partir du Développement.', label: 'Poids du sac' },
} as const;

export const PLACE_TEXT: Record<ClimbPlace, string> = { stairs: 'Escaliers', treadmill: 'Tapis incliné', hills: 'Collines' };
export const RELIEF_TEXT: Record<Relief, string> = { none: 'Aucun', few: '1 ou 2', some: '3 à 5', many: 'Plus de 5' };
export const PAIN_TEXT: Record<Pain, string> = {
  none: 'Non',
  knee: 'Oui, au genou',
  foot: 'Oui, au pied ou à la cheville',
  hip: 'Oui, à la hanche',
  back: 'Oui, au dos',
  shoulder: 'Oui, à l’épaule ou au bras',
  other: 'Oui, ailleurs',
};
