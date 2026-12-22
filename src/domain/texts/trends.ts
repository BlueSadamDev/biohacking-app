// Textes de l'onglet Tendances (refonte, étape 3 ; DESIGN.md, « Refonte des écrans »).

import type { HomeExperiment } from '../experimentView';
import type { Direction } from '../trends';
import { EXPERIMENTS } from './experiments';
import { HOME_ROWS, type HomeRow } from './home';
import { capitalize } from './journal';

export const TRENDS = {
  title: 'Tendances',
  measures: 'Tes mesures',
  measuresNote: 'Moyenne sur 7 jours, courbe sur 30',
  weight: 'Poids',
  noticed: 'Ce que l’app a remarqué',
  toConfirm: 'Pas encore de résultat assez sûr. Un résultat inattendu reste à confirmer, dans « Toutes les découvertes ».',
  linksError: 'Impossible de calculer les liens observés. Tire vers le bas pour réessayer.',
  allDiscoveries: 'Toutes les découvertes',
  myExperiments: 'Mes expériences',
  pending: 'Analyses en préparation',
} as const;

export const DIRECTION_LABEL: Record<Direction, string> = { up: 'En hausse', stable: 'Stable', down: 'En baisse' };

/** Expériences en une ligne : où en est celle en cours, ou « Résultat prêt » juste après la fin. */
export function experimentsRow(home: HomeExperiment | null): HomeRow {
  const title = TRENDS.myExperiments;
  switch (home?.state) {
    case 'today':
      return { title, value: capitalize(EXPERIMENTS.dayOf(home.day, home.total)) };
    case 'paused':
      return { title, value: HOME_ROWS.paused };
    case 'not-started':
      return { title, value: HOME_ROWS.startsTomorrow };
    case 'waiting':
      return { title, detail: HOME_ROWS.waiting };
    case 'finished':
      return { title, value: HOME_ROWS.resultReady };
    default:
      return { title };
  }
}
