// Sauvegarde automatique (lot 10, F17) : au plus une par semaine dans le dossier choisi, après une synchro.
// Les règles sont dans src/domain/backupPlan.ts. Aucun appel réseau : l'app écrit seulement des fichiers.
// Une sauvegarde n'est retirée qu'après la réussite d'une nouvelle, et seulement si l'app l'a écrite.

import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { Directory } from 'expo-file-system';

import { getUserSettings } from '@/db/appSettings';
import { loadBackupState, saveBackupState } from '@/db/backupState';
import { writeCsvFiles } from '@/db/dataAdmin';
import { getDb } from '@/db/database';
import { isQuietTime } from '@/domain/alerts';
import { backupReminder, isBackupDue, rotate } from '@/domain/backupPlan';
import { dayKey } from '@/domain/dates';
import { notificationId } from '@/domain/notificationIds';
import { SETTINGS } from '@/domain/settings';
import { BACKUP_NOTIFICATION } from '@/domain/texts/backup';

import { getNotificationPermission } from './morningNotification';

const CHANNEL_ID = 'rappels';

export type BackupResult = 'done' | 'failed' | 'empty' | 'not-due';

/** Une app sans aucune donnée (neuve ou effacée) ne doit pas remplacer une sauvegarde complète. */
async function hasData(): Promise<boolean> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>(
    'SELECT EXISTS(SELECT 1 FROM hc_sleep) + EXISTS(SELECT 1 FROM morning_entry) + EXISTS(SELECT 1 FROM strength_set) + EXISTS(SELECT 1 FROM weight) AS n',
  );
  return (row?.n ?? 0) > 0;
}

let running: Promise<BackupResult> | null = null;

/** Sauvegarde si c'est le moment. `force` : tout de suite (l'utilisateur vient d'activer ou de choisir). */
export function runAutoBackup(now: Date = new Date(), force = false): Promise<BackupResult> {
  if (!running) running = backup(now, force).finally(() => (running = null));
  return running;
}

async function backup(now: Date, force: boolean): Promise<BackupResult> {
  const today = dayKey(now);
  const state = await loadBackupState();
  if (state.trackingSince === null) await saveBackupState({ trackingSince: today });
  const { folderUri } = state;
  if (!state.enabled || folderUri === null || (!force && !isBackupDue(state, today))) return 'not-due';
  if (!(await hasData())) return 'empty';

  let created: Directory | null = null;
  try {
    created = new Directory(folderUri).createDirectory(`${SETTINGS.backup.folderPrefix}${today}`);
    await writeCsvFiles(created, now);
  } catch {
    // Dossier incomplet : retiré s'il a pu être créé. Pas de détail dans les journaux.
    try {
      created?.delete();
    } catch {
      // Dossier devenu inaccessible.
    }
    await saveBackupState({ lastAttempt: today, failingSince: state.failingSince ?? today });
    return 'failed';
  }

  const { kept, removed } = rotate([...state.folders, { day: today, uri: created.uri }]);
  for (const old of removed) {
    try {
      new Directory(old.uri).delete();
    } catch {
      // Déjà déplacé ou supprimé par l'utilisateur.
    }
  }
  await saveBackupState({ lastSuccess: today, lastAttempt: today, failingSince: null, folders: kept });
  return 'done';
}

/** Notification « sauvegarde » : échec qui dure ou sauvegarde trop ancienne, hors heures de silence. */
export async function runBackupReminder(now: Date = new Date()): Promise<void> {
  const today = dayKey(now);
  const [state, user] = await Promise.all([loadBackupState(), getUserSettings()]);
  if (!user.backupReminderEnabled) return;
  if (isQuietTime({ hour: now.getHours(), minute: now.getMinutes() }, user.quietStart, user.quietEnd)) return;
  const reason = backupReminder(state, today);
  if (reason === null || (await getNotificationPermission()) !== 'granted') return;

  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Rappels de saisie',
    importance: AndroidImportance.DEFAULT,
    lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
  });
  await Notifications.scheduleNotificationAsync({
    identifier: notificationId('backup', today),
    content: { title: BACKUP_NOTIFICATION.title, body: BACKUP_NOTIFICATION.body[reason], data: { url: '/reglages/donnees' } },
    trigger: { channelId: CHANNEL_ID },
  });
  await saveBackupState({ notifiedDay: today });
}
