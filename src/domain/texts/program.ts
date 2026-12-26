// Textes du programme (lot 7, étape 3 ; DESIGN.md, « Écrans du lot 7 »).

import { goalOf, weekSessions, type ClimbPlace, type Feasibility, type Goal, type Limit, type Milestone, type MilestoneState, type Pain, type PhaseKey, type PrepItem, type ProgramAnswers, type RaceAnswers, type RaceDistance, type Relief, type SessionKind, type StrengthAnswers } from '../program';
import { packFor } from '../programWeek';
import { SETTINGS } from '../settings';
import { EXERCISE_LABEL } from '../strength';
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
  empty: 'Choisis un objectif et une date : un sommet, une course ou une charge à soulever. Aube remonte le temps jusqu’à aujourd’hui et te propose un plan, semaine par semaine.',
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
  goalDayText: {
    summit: 'C’est aujourd’hui. *Bonne ascension.*',
    race: 'C’est aujourd’hui. *Bonne course.*',
    strength: 'C’est aujourd’hui. *Échauffe-toi bien avant ta série.*',
  } as Record<Goal, string>,
  startsOn: (monday: string) => `Commence lundi ${dayMonth(monday)}`,
  weekOf: (phase: PhaseKey, index: number, total: number) => `${PHASES[phase].name} · semaine ${index + 1} sur ${total}`,
  thisWeek: 'Cette semaine',
  firstWeek: 'Première semaine',
  weekType: 'Semaine type',
  longest: 'Plus longue sortie prévue',
  lightWeeks: 'Semaine plus légère',
  lightWeeksValue: `1 sur ${SETTINGS.program.lightWeekEvery}`,
  unavailable: 'Semaine indisponible : *rien n’est prévu*, et rien ne sera à rattraper.',
  light: 'Semaine *plus légère*, pour récupérer avant la suite.',
  relief: 'Semaine avec un *week-end en relief* : c’est la sortie qui compte le plus.',
  taper: 'Allègement : *moins de volume*, pour arriver reposé.',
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
  disclaimer: {
    summit: 'Aube donne des repères d’entraînement. Elle ne juge ni l’altitude, ni la technique, ni la météo.',
    race: 'Aube donne des repères d’entraînement, sans promettre un résultat. Elle ne juge ni le parcours, ni la météo.',
    strength: 'Aube donne des repères d’entraînement, sans promettre un résultat. Elle ne voit pas ta technique.',
  } as Record<Goal, string>,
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

const GOAL_AIMS: Record<'race' | 'strength', Record<PhaseKey, string>> = {
  race: {
    foundation: 'Courir souvent et doucement, renforcer les jambes.',
    development: 'Allonger les sorties, toujours en douceur.',
    specific: 'Les plus longues sorties avant ta course.',
    maintenance: PHASES.maintenance.aim,
    taper: PHASES.taper.aim,
  },
  strength: {
    foundation: 'Apprendre le geste avec des séries longues.',
    development: 'Séries plus courtes et plus lourdes.',
    specific: 'Charges proches de ton objectif.',
    maintenance: PHASES.maintenance.aim,
    taper: 'Moins de séries, mêmes charges, pour arriver reposé.',
  },
};

/** But de la phase ; pour un sommet, avec le poids du sac quand il est connu (du quart au poids du jour J). */
export function phaseAim(key: PhaseKey, a: ProgramAnswers): string {
  const noLegs = SETTINGS.program.legPain.includes(a.pain);
  if (a.goal === 'strength') return GOAL_AIMS.strength[key];
  if (a.goal === 'race') {
    // La phrase suit les séances vraiment prévues.
    const kinds = weekSessions(a, key);
    if (key === 'foundation' && !kinds.includes('legs')) return 'Courir souvent et doucement.';
    return `${GOAL_AIMS.race[key]}${kinds.includes('intensity') ? ' Une séance intense par semaine.' : ''}`;
  }
  const aim = key === 'foundation' && noLegs ? 'Régularité et endurance douce.' : PHASES[key].aim;
  const kg = packFor(key, a.packKg);
  if (kg === null) return aim;
  return `${aim} Une marche avec ${key === 'development' ? 'un sac léger' : 'le sac du jour J'} (${frenchNumber(kg)} kg) toutes les deux semaines.`;
}

/** « 5 min 40 au km ». */
export function paceText(secPerKm: number): string {
  const sec = Math.round(secPerKm);
  return `${Math.floor(sec / 60)} min ${String(sec % 60).padStart(2, '0')} au km`;
}

const duration = (minutes: number): string => (minutes < 60 ? `${minutes} min` : hoursMinutes(minutes));

export function milestoneText(m: Milestone): string {
  if (m.kind === 'lift') return `${EXERCISE_LABEL[m.exercise!]} : ${frenchNumber(m.kg ?? 0)} kg de 1RM estimé`;
  if (m.kind === 'pace') return `Course de ${frenchNumber(m.km ?? 0)} km à ${paceText(m.paceSec ?? 0)}`;
  const climb = m.climbM === null ? '' : `, ${m.climbM} m de montée`;
  if (m.kind === 'two-days') return `Deux jours d’affilée, ${hoursMinutes(m.minutes)}${climb} par jour`;
  return `${{ relief: 'Sortie en relief', walk: 'Marche', run: 'Course' }[m.kind]} de ${duration(m.minutes)}${climb}`;
}

export const MILESTONE_STATE: Record<MilestoneState, string> = {
  done: 'Fait',
  todo: 'À venir',
  missed: 'Pas atteinte',
  'no-climb': 'Montée manquante',
  'no-distance': 'Distance manquante',
};

const KINDS: Record<SessionKind, [string, string]> = {
  endurance: ['endurance douce', 'endurances douces'],
  climb: ['montée', 'montées'],
  legs: ['force des jambes', 'forces des jambes'],
  long: ['sortie longue', 'sorties longues'],
  run: ['course facile', 'courses faciles'],
  intensity: ['séance intense', 'séances intenses'],
  strength: ['musculation', 'musculations'],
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
  entry: 'T’inscrire à la course',
  shoes: 'Courir avec les chaussures du jour J avant la date',
  fuel: 'Essayer ton ravitaillement pendant une sortie longue',
  safety: 'Prévoir des barres de sécurité ou quelqu’un pour t’assurer',
};

const LIMIT_TEXT: Record<Limit, (a: ProgramAnswers, weeks: number) => string> = {
  weeks: (_, weeks) => `*${countOf(weeks, 'semaine')}* d’ici la date`,
  hours: (a) => `*${a.hours} h par semaine*`,
  relief: (a) => ('relief' in a && a.relief === 'none' ? '*aucun week-end en relief*' : '*peu de week-ends en relief*'),
  pain: () => '*ta douleur actuelle*',
  first: () => '*un temps visé pour une première fois*',
  gain: (a) => (a.goal === 'strength' ? `*${frenchNumber(Math.round((a.targetKg - a.currentKg) * 10) / 10)} kg de plus*` : ''),
  equipment: () => '*l’entraînement sans barre*',
};
const MARGIN: Record<Goal, string> = { summit: 'pour les longues journées', race: 'pour progresser sans te presser', strength: 'pour atteindre cette charge' };

/** Raison de l'avis : ce qui limite, ou ce qui laisse de la marge. */
export function reasonText(a: ProgramAnswers, weeks: number, limits: readonly Limit[]): string {
  if (limits.length === 0) return `*${countOf(weeks, 'semaine')} et ${a.hours} h par semaine* laissent de la marge pour progresser sans te presser.`;
  const parts = joinList(limits.map((l) => LIMIT_TEXT[l](a, weeks)));
  const sentence = parts.replace(/^(\*?)(.)/, (_, star: string, c: string) => star + c.toUpperCase());
  return `${sentence} : ${limits.length > 1 ? 'ces points laissent' : 'ce point laisse'} peu de marge ${MARGIN[goalOf(a)]}.`;
}

const GAIN: Record<Limit, string> = {
  weeks: 'décale la date',
  hours: 'libère un peu plus de temps',
  relief: 'ajoute un week-end en relief',
  pain: 'attends que la douleur soit passée',
  first: 'vise d’abord de finir à l’aise',
  gain: 'vise une charge plus proche',
  equipment: 'entraîne-toi en salle',
};
const EASIER: Record<Goal, string> = { summit: 'prévois un sommet plus facile avant', race: 'prévois une course plus courte avant', strength: 'avance par étapes plus petites' };

export function gainText(f: Feasibility, goal: Goal = 'summit'): string | null {
  if (f.limits.length === 0) return null;
  return `Pour gagner de la marge : ${[...f.limits.map((l) => GAIN[l]), EASIER[goal]].join(', ou ')}.`;
}

export const WEEKDAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'] as const;

const f = SETTINGS.program;

/** Questionnaire : question, à quoi sert la réponse, choix. */
export const QUESTIONS = {
  title: 'Questionnaire',
  progress: (index: number, total: number) => `Question ${index + 1} sur ${total}`,
  next: 'Suivant',
  finish: 'Voir le résumé',
  unknown: 'Je ne sais pas',
  later: 'Tu pourras changer cette réponse plus tard.',
  saveError: 'Pas enregistré. *Réessaie dans un instant.*',
  goal: {
    q: 'Quel est ton objectif\u00a0?',
    why: 'Les questions suivantes en dépendent.',
  },
  raceName: { q: 'Comment s’appelle ta course\u00a0?', why: 'Ce nom reste sur ton téléphone.', placeholder: 'Nom de la course' },
  distance: { q: 'Quelle distance\u00a0?', why: 'Elle fixe la durée de tes plus longues sorties.', km: 'Distance', climb: 'Montée totale' },
  aim: {
    q: 'Que vises-tu\u00a0?',
    why: 'Finir à l’aise ou viser un temps ajoute une séance intense par semaine, à partir de 3 courses.',
    hours: 'Heures',
    minutes: 'Minutes',
    note: 'Ton allure se vérifie seulement avec la distance de tes fichiers Suunto.',
  },
  runs: { q: 'Combien de fois par semaine veux-tu courir\u00a0?', why: 'Sortie longue comprise. Les autres jours servent à la force et à l’endurance.', label: 'Courses par semaine' },
  longestRun: { q: 'Quelle est ta plus longue course des 2 derniers mois\u00a0?', why: 'Elle sert de départ si tu n’as pas couru longtemps récemment.', label: 'Durée' },
  alreadyDone: { q: 'As-tu déjà couru cette distance\u00a0?', why: 'Pour une première fois, l’avis est plus prudent si tu vises un temps.', yes: 'Oui', no: 'Non' },
  exercise: { q: 'Quel exercice veux-tu faire progresser\u00a0?', why: 'Il sera au programme de tes deux premières séances de la semaine.' },
  loads: {
    q: 'Où en es-tu, et quelle charge vises-tu\u00a0?',
    why: 'La charge maximale que tu peux soulever une fois, ou ton 1RM estimé.',
    current: 'Aujourd’hui',
    target: 'Objectif',
    higher: 'L’objectif doit dépasser ta charge d’aujourd’hui.',
    known: 'Prérempli avec ton 1RM estimé des dernières semaines.',
  },
  experience2: { q: 'Depuis combien de temps fais-tu de la musculation\u00a0?', why: 'Les progrès ralentissent avec les années : l’avis en tient compte.' },
  sessions: { q: 'Combien de séances de musculation par semaine\u00a0?', why: 'Deux séances suffisent souvent. Les jours restants servent à l’endurance.', label: 'Séances par semaine' },
  equipment: { q: 'Avec quel matériel\u00a0?', why: 'Sans barre, Aube ne propose pas de charge et ne suit pas ton 1RM.' },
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

export const GOAL_TEXT: Record<Goal, string> = { summit: 'Gravir un sommet', race: 'Préparer une course', strength: 'Soulever plus lourd' };
export const DISTANCE_TEXT: Record<RaceDistance, string> = { '10k': '10 km', half: 'Semi-marathon', marathon: 'Marathon', trail: 'Trail' };
export const AIM_TEXT: Record<RaceAnswers['aim'], string> = { finish: 'Finir', easy: 'Finir à l’aise', time: 'Un temps' };
export const EXPERIENCE_TEXT: Record<StrengthAnswers['experience'], string> = { new: 'Moins d’un an', some: '1 à 3 ans', long: 'Plus de 3 ans' };
export const EQUIPMENT_TEXT: Record<StrengthAnswers['equipment'], string> = { gym: 'Barre et disques', dumbbells: 'Haltères', body: 'Poids du corps' };

/** Résumé : ce qui décrit l'objectif, « libellé, valeur ». */
export function goalFacts(a: ProgramAnswers): [string, string][] {
  if (a.goal === 'strength') {
    return [
      ['Objectif', a.name],
      ['Aujourd’hui', `${frenchNumber(a.currentKg)} kg`],
      ['Pratique', EXPERIENCE_TEXT[a.experience]],
      ['Matériel', EQUIPMENT_TEXT[a.equipment]],
      ['Musculation', `${countOf(a.sessions, 'séance')} par semaine`],
    ];
  }
  if (a.goal === 'race') {
    const trail = a.distance === 'trail' ? `, ${frenchNumber(a.trailKm ?? 0)} km et ${a.trailClimbM} m de montée` : '';
    return [
      ['Objectif', a.name],
      ['Distance', `${DISTANCE_TEXT[a.distance]}${trail}`],
      ['But', a.aim === 'time' ? `Finir en ${duration(a.targetMinutes ?? 0)}` : AIM_TEXT[a.aim]],
      ['Courses', `${a.runs} par semaine`],
    ];
  }
  return [
    ['Objectif', a.altitudeM === null ? a.name : `${a.name}, ${a.altitudeM} m`],
    ['Durée et montée', `${countOf(a.days, 'jour')}, ${a.climbM} m le plus gros jour`],
    ['Week-ends en relief', RELIEF_TEXT[a.relief]],
  ];
}
