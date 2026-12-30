// Textes de la carte « Les prochains jours » (lot 11, F18).

import type { LoadStatus } from '../load';
import type { NextDayChoice } from '../nextDays';

export const NEXT_DAYS = {
  title: 'Les prochains jours',
  ifTomorrow: 'Si demain tu…',
  then: 'Dans 3\u00a0jours, ta charge sera',
  choices: {
    rest: 'te reposes',
    easy: 'fais une séance douce',
    usual: 'fais une séance habituelle',
  } as Record<NextDayChoice, string>,
  status: {
    under: 'plus légère que d’habitude',
    balanced: 'proche de ton rythme habituel',
    rising: 'un peu au-dessus de ton rythme',
    high: 'bien au-dessus de ton rythme',
  } as Record<LoadStatus, string>,
  program: (status: string) => `Avec ton programme fait en entier, dimanche : ${status}.`,
  notForecast: 'C’est un repère de charge, pas une prévision de ta forme.',
  paused: 'En pause pendant ta période.',
  noData: 'Ta charge n’est pas encore fiable : rien à estimer pour l’instant.',
  fewSessions: (n: number) => `Il faut au moins ${n}\u00a0séances mesurées sur 4\u00a0semaines pour comparer.`,
};
