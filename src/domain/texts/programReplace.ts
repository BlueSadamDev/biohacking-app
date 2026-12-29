// Textes du remplacement d'une séance (lot 9, étape 2 ; DESIGN.md, « Écrans du lot 9 »).

import { exerciseTypeLabel } from '../exerciseTypes';
import type { Rebalance, Replacement, ReplaceReason, ReplaceVerdict } from '../programReplace';
import type { PlannedSession } from '../programWeek';
import { SETTINGS } from '../settings';
import { KIND_TEXT, minutesText, plannedTitle } from './programWeek';
import { WEEKDAYS } from './program';

export const REPLACE = {
  button: 'Remplacer cette séance',
  title: 'Remplacer la séance',
  what: 'Par quoi ?',
  all: 'Voir tous les types',
  fewer: 'Voir moins de types',
  intensity: 'Intensité',
  easy: 'Douce',
  hard: 'Intense',
  intensityHelp: 'Intense : des efforts coupés de récupérations. Douce : une allure où tu peux parler.',
  zoneHelp: 'La zone change la réponse : choisis-en une.',
  worth: 'Ce que ça vaut',
  verdict: { equivalent: 'Équivalent', partial: 'En partie', other: 'Pas équivalent' } as const,
  confirm: 'Remplacer',
  keep: 'Garder la séance prévue',
  undo: 'Revenir à la séance prévue',
  replacedBy: 'À la place',
  notFound: 'Cette séance ne se remplace pas, ou elle est déjà faite.',
  loadError: 'Impossible de lire cette séance.',
  tooIntense: 'Cette semaine, *plus d’un quart* de ton temps d’endurance serait en intense.',
  rebalance: 'Rééquilibrer la semaine',
} as const;

export const REBALANCE = {
  title: 'Ta semaine',
  question: 'Que veux-tu faire ?',
  skip: 'La laisser passer',
  skipDetail: 'Le reste de la semaine ne change pas',
  confirm: 'Valider',
  note: 'Seule cette semaine change. Ton plan reste le même.',
  none: 'Il n’y a plus rien à rééquilibrer cette semaine.',
} as const;

export const rebalanceText = (s: Pick<PlannedSession, 'kind'>, r: Replacement): string =>
  `Avec ${exerciseTypeLabel(r.type).toLowerCase()}, il manque *${AS_GOAL[s.kind]}* cette semaine.`;

export function rebalanceLabel(choice: Rebalance, source: Pick<PlannedSession, 'kind' | 'minutes'>, sessions: readonly PlannedSession[]): { title: string; detail: string } {
  if ('day' in choice) {
    const day = weekdayOf(choice.day);
    return { title: `La déplacer à ${day}`, detail: `${day.charAt(0).toUpperCase()}${day.slice(1)} est libre · ${minutesText(source.minutes)}` };
  }
  const target = sessions.find((s) => s.id === choice.target);
  return {
    title: `Remplacer l’endurance de ${target ? weekdayOf(target.day) : 'la semaine'}`,
    detail: `${KIND_TEXT[source.kind]} à la place`,
  };
}

/** Couleur de la pastille ; absente : neutre. */
export const REPLACE_COLOR_KEY: Record<ReplaceVerdict, 'good' | 'mid' | undefined> = { equivalent: 'good', partial: 'mid', other: undefined };

const AS_GOAL: Record<PlannedSession['kind'], string> = {
  endurance: 'ton endurance douce',
  climb: 'ta séance de montée',
  legs: 'ta force des jambes',
  long: 'ta sortie longue',
  run: 'ta course facile',
  intensity: 'ta séance intense',
  strength: 'ta séance de musculation',
};

const weekdayOf = (day: string): string => {
  const [y, m, d] = day.split('-').map(Number);
  return WEEKDAYS[new Date(y, m - 1, d, 12).getDay()].toLowerCase();
};

export const replaceIntro = (s: Pick<PlannedSession, 'kind' | 'minutes' | 'day'>): string => {
  const title = plannedTitle(s);
  return `Au lieu de *${title.charAt(0).toLowerCase()}${title.slice(1)}*, ${weekdayOf(s.day)}.`;
};

/** « cross training, intense ». */
export const replacementName = (r: Replacement): string => `${exerciseTypeLabel(r.type).toLowerCase()}, ${r.intense ? 'intense' : 'en douceur'}`;

export function replaceText(s: Pick<PlannedSession, 'kind'>, r: Replacement, result: { reason: ReplaceReason }): string {
  const goal = AS_GOAL[s.kind];
  switch (result.reason) {
    case 'served':
      return `Elle remplace *${goal}*.`;
    case 'hard-instead':
      return `Ton cœur travaille, mais c’est *une séance dure de plus*, pas ${goal}.`;
    case 'near-type':
      return `Elle ne remplace *qu’en partie* ${goal}.`;
    case 'too-easy':
      return `En douceur, elle ne remplace *pas* ${goal}.`;
    case 'too-intense':
      return `En intense, elle ne remplace *pas* ${goal} : la durée compte plus que l’allure.`;
    case 'upper-only':
      return `Le haut du corps ne remplace *pas* ${goal}.`;
    case 'legs-worked':
      return SETTINGS.strength.sessionTypes.includes(r.type)
        ? 'Tes jambes travaillent : *note un squat ou un soulevé de terre* après, et elle comptera en entier.'
        : `Tes jambes travaillent, mais elle ne remplace *qu’en partie* ${goal}.`;
    default:
      return `Elle ne remplace *pas* ${goal}.`;
  }
}

/** Durée à viser : celle de la séance prévue, et la forme des efforts d'une séance intense. */
export function replaceAim(s: Pick<PlannedSession, 'kind' | 'minutes'>, r: Replacement): string {
  const aim = `Vise *${minutesText(s.minutes)}*.`;
  const { effortMinutes, totalMinutes } = SETTINGS.programReplace.intensity;
  return s.kind === 'intensity' && r.intense ? `${aim} Des efforts d’au moins ${effortMinutes} minutes, ${totalMinutes} minutes au total.` : aim;
}
