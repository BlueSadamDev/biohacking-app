// Sauvegarde automatique (lot 10, F17) : quand sauvegarder, quelles sauvegardes retirer, quand prévenir.
// Calculs purs.

import { daysBetween } from './dates';
import { SETTINGS, type Settings } from './settings';

/** Une sauvegarde automatique réussie : son jour et l'adresse de son dossier. */
export type BackupFolder = { day: string; uri: string };

export type BackupState = {
  /** Dossier choisi par l'utilisateur ; null tant qu'il n'y en a pas. */
  folderUri: string | null;
  enabled: boolean;
  /** Jours (AAAA-MM-JJ) : dernière réussite, dernière tentative, début des échecs, dernier export manuel. */
  lastSuccess: string | null;
  lastAttempt: string | null;
  failingSince: string | null;
  manualDay: string | null;
  /** Premier jour où l'app a suivi les sauvegardes : départ du délai quand il n'y en a encore aucune. */
  trackingSince: string | null;
  notifiedDay: string | null;
  /** Sauvegardes écrites par l'app dans le dossier choisi : les seules qu'elle peut supprimer. */
  folders: BackupFolder[];
};

export const NO_BACKUP: BackupState = {
  folderUri: null,
  enabled: false,
  lastSuccess: null,
  lastAttempt: null,
  failingSince: null,
  manualDay: null,
  trackingSince: null,
  notifiedDay: null,
  folders: [],
};

/** Une sauvegarde est-elle à faire maintenant ? Après un échec : un nouvel essai par jour. */
export function isBackupDue(state: BackupState, today: string, settings: Settings = SETTINGS): boolean {
  if (!state.enabled || state.folderUri === null) return false;
  if (state.failingSince !== null) return state.lastAttempt !== today;
  return state.lastSuccess === null || daysBetween(state.lastSuccess, today) >= settings.backup.everyDays;
}

/** Sépare les sauvegardes à garder (les plus récentes) de celles à supprimer. */
export function rotate(folders: BackupFolder[], settings: Settings = SETTINGS): { kept: BackupFolder[]; removed: BackupFolder[] } {
  const sorted = [...folders].sort((a, b) => a.day.localeCompare(b.day));
  const cut = Math.max(0, sorted.length - settings.backup.keep);
  return { removed: sorted.slice(0, cut), kept: sorted.slice(cut) };
}

export type BackupReminder = 'failing' | 'stale' | 'never';

/** Raison de prévenir aujourd'hui, ou null. `never` : aucune sauvegarde faite depuis le début du suivi. */
export function backupReminder(state: BackupState, today: string, settings: Settings = SETTINGS): BackupReminder | null {
  const b = settings.backup;
  if (state.notifiedDay !== null && daysBetween(state.notifiedDay, today) < b.remindEveryDays) return null;
  if (state.enabled && state.failingSince !== null && daysBetween(state.failingSince, today) >= b.failingDays) return 'failing';
  const done = [state.lastSuccess, state.manualDay].filter((d): d is string => d !== null).sort();
  const last = done.length > 0 ? done[done.length - 1] : null;
  const from = last ?? state.trackingSince;
  if (from === null || daysBetween(from, today) < b.staleDays) return null;
  return last === null ? 'never' : 'stale';
}
