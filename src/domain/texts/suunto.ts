// Textes de l'import Suunto (lot 7, étape 2 ; DESIGN.md, « Écrans du lot 7 »).

import { exerciseTypeLabel } from '../exerciseTypes';
import { climbPerHour, isRun, paceSecondsPerKm, type WatchSession } from '../watchSessions';
import { countOf } from './common';
import type { HomeRow } from './home';

export const SUUNTO = {
  importTitle: 'Importer de Suunto',
  intro: 'Course, marche et randonnée. Dans l’app Suunto, ouvre la séance, exporte-la en fichier FIT et enregistre-la sur ton téléphone. Choisis ensuite un ou plusieurs fichiers ici.',
  choose: 'Choisir des fichiers FIT',
  listTitle: 'Dernières séances importées',
  footnote: 'Aube garde ces totaux, jamais ton tracé GPS.',
  failed: 'Import impossible. *Réessaie dans un instant.*',
  title: 'Séance Suunto',
  distance: 'Distance',
  elevation: 'Montée',
  pace: 'Allure, pauses comprises',
  climbRate: 'Vitesse de montée, pauses comprises',
  heartRate: 'Fréquence cardiaque moyenne',
  unknown: 'Non donnée',
  joinedTitle: 'Réunie avec ton bracelet',
  joined: 'Les deux enregistrements décrivent *la même sortie* : elle ne compte qu’une fois.',
  watch: 'Montre',
  watchGives: 'Type, distance, montée',
  bracelet: 'Bracelet',
  braceletGives: 'Fréquence cardiaque, charge',
  aloneTitle: 'Pas réunie avec ton bracelet',
  alone: 'Aucune activité du bracelet au même moment : cette sortie compte *toute seule*.',
  separated: 'Tu as séparé cette sortie de l’activité du bracelet : *les deux comptent*.',
  pack: 'Poids du sac (facultatif)',
  packA11y: 'Poids du sac en kg',
  save: 'Enregistrer',
  saved: 'Enregistré ✓',
  separate: 'Séparer les deux',
  join: 'Réunir avec le bracelet',
  remove: 'Supprimer cette séance Suunto',
  removeTitle: 'Supprimer cette séance Suunto ?',
  removeHelp: 'L’activité de ton bracelet est gardée. Tu pourras importer à nouveau le fichier.',
  cancel: 'Annuler',
  removeConfirm: 'Supprimer',
  notFound: 'Séance introuvable : elle a peut-être été supprimée.',
  loadError: 'Impossible de lire cette séance.',
  addFile: 'Ajouter le fichier Suunto',
  addFileDetail: 'Distance, allure et montée',
  missingElevation: 'Montée manquante',
  sourceHelp: 'Course, marche et randonnée, par import de fichiers FIT. La montre n’écrit pas dans Health Connect.',
  problem: {
    'not-fit': 'ce n’est pas un fichier FIT.',
    damaged: 'le fichier est abîmé ou incomplet. Exporte-le à nouveau.',
    'no-session': 'aucune séance dans ce fichier.',
    unreadable: 'lecture impossible.',
    'too-big': 'le fichier est trop gros.',
    'other-sport': 'Aube importe seulement la course, la marche et la randonnée.',
  },
} as const;

/** « 9,4 km ». */
export const kilometers = (m: number): string => `${(m / 1000).toFixed(1).replace('.', ',')} km`;
export const meters = (m: number): string => `${Math.round(m)} m`;

/** « 5 min 30 par km ». */
export function paceText(secondsPerKm: number): string {
  const s = Math.round(secondsPerKm);
  return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} par km`;
}

export const watchTypeLabel = (w: Pick<WatchSession, 'type'>): string => exerciseTypeLabel(w.type ?? 0);

/** « 9,4 km, 450 m de montée » ; vide si la montre n'a donné ni l'un ni l'autre. */
export function totalsText(w: Pick<WatchSession, 'distanceM' | 'elevationM'>): string {
  return [w.distanceM !== null && kilometers(w.distanceM), w.elevationM !== null && `${meters(w.elevationM)} de montée`].filter(Boolean).join(', ');
}

/** Lignes de la carte des totaux : allure pour la course, vitesse de montée pour la marche et la randonnée. */
export function totalsRows(w: WatchSession): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [
    { label: SUUNTO.distance, value: w.distanceM === null ? SUUNTO.unknown : kilometers(w.distanceM) },
    { label: SUUNTO.elevation, value: w.elevationM === null ? SUUNTO.unknown : meters(w.elevationM) },
  ];
  const pace = isRun(w.type) ? paceSecondsPerKm(w) : null;
  const climb = isRun(w.type) ? null : climbPerHour(w);
  if (pace !== null) rows.push({ label: SUUNTO.pace, value: paceText(pace) });
  if (climb !== null) rows.push({ label: SUUNTO.climbRate, value: `${Math.round(climb / 10) * 10} m par heure` });
  if (w.avgHr !== null) rows.push({ label: SUUNTO.heartRate, value: `${Math.round(w.avgHr)} bpm` });
  return rows;
}

/** Ligne de l'activité : ses totaux, ou l'invitation à ajouter le fichier. */
export function watchRow(w: Pick<WatchSession, 'distanceM' | 'elevationM'> | undefined): HomeRow {
  return w ? { title: SUUNTO.title, detail: totalsText(w) || undefined } : { title: SUUNTO.addFile, detail: SUUNTO.addFileDetail };
}

/** « 2 séances importées. 1 séance déjà importée. » */
export function importSummary(added: number, known: number): string {
  const parts: string[] = [];
  if (added > 0) parts.push(`${countOf(added, 'séance importée', 'séances importées')}.`);
  if (known > 0) parts.push(`${countOf(known, 'séance déjà importée', 'séances déjà importées')}.`);
  return parts.join(' ');
}
