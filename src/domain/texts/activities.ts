// Textes de la correction d'une activité (lot 7, étape 1 ; DESIGN.md, « Écrans du lot 7 »).

import { exerciseTypeLabel } from '../exerciseTypes';
import type { HomeRow } from './home';

export const DAILY_WALK = {
  name: 'Marche du quotidien',
  row: (count: number, duration: string) => `${count} fois · ${duration}`,
  hint: 'Courtes activités calmes : elles comptent dans ta charge, pas dans tes bilans. Ouvre-en une et enregistre-la pour la faire compter.',
} as const;

export const ACTIVITY = {
  title: 'Corriger l’activité',
  choose: 'C’était plutôt',
  allTypes: 'Voir tous les types',
  fewerTypes: 'Voir moins de types',
  source: 'Type d’origine',
  elevation: 'Montée',
  elevationA11y: 'Montée en mètres',
  pack: 'Poids du sac',
  packA11y: 'Poids du sac en kg',
  optional: 'Facultatif',
  next: 'Pour la suite',
  always: (from: number) => `Toujours classer ainsi « ${exerciseTypeLabel(from)} »`,
  alwaysHint: 'Pour cette activité et les suivantes. Tu peux l’annuler dans Réglages, Mes données.',
  save: 'Enregistrer',
  saved: 'Enregistré ✓',
  restore: 'Revenir au type d’origine',
  footnote: 'Le type d’origine est gardé. Rien n’est écrit dans Health Connect.',
  notFound: 'Activité introuvable : elle a peut-être été supprimée de Health Connect.',
  loadError: 'Impossible de lire cette activité.',
  listTitle: 'Tes activités des 7 derniers jours',
  listHelp: 'Touche une activité pour corriger son type ou noter sa zone travaillée.',
  rulesTitle: 'Activités reclassées',
  ruleRow: (from: number, to: number) => `« ${exerciseTypeLabel(from)} » devient « ${exerciseTypeLabel(to)} »`,
  ruleStop: 'Ne plus classer ainsi ?',
  ruleStopHelp: 'Ces activités reprendront leur type d’origine, sauf celles que tu as corrigées toi-même.',
  cancel: 'Annuler',
  stop: 'Ne plus classer',
} as const;

/** Ligne « Corriger l'activité » d'une séance. */
export function correctRow(originalType: number, corrected: boolean): HomeRow {
  const from = exerciseTypeLabel(originalType);
  return { title: ACTIVITY.title, detail: corrected ? `Corrigé, type d’origine : ${from}` : `Type d’origine : ${from}` };
}
