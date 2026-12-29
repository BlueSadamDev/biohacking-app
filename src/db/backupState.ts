// État de la sauvegarde automatique (lot 10, F17), dans `app_setting` sous des clés `backup_…`.
// Ces clés décrivent ce téléphone (dossier choisi, dates) : ni exportées, ni remplacées par une restauration.

import { NO_BACKUP, type BackupFolder, type BackupState } from '@/domain/backupPlan';

import { getDb } from './database';
import { upsertRows } from './healthData';

export const BACKUP_KEY_PREFIX = 'backup_';

const KEYS: Record<keyof BackupState, string> = {
  folderUri: 'backup_folder_uri',
  enabled: 'backup_enabled',
  lastSuccess: 'backup_last_success',
  lastAttempt: 'backup_last_attempt',
  failingSince: 'backup_failing_since',
  manualDay: 'backup_manual_day',
  trackingSince: 'backup_tracking_since',
  notifiedDay: 'backup_notified_day',
  folders: 'backup_folders',
};

function parseFolders(value: string | undefined): BackupFolder[] {
  try {
    const list: unknown = JSON.parse(value ?? '[]');
    return Array.isArray(list) ? (list as BackupFolder[]) : [];
  } catch {
    return [];
  }
}

export async function loadBackupState(): Promise<BackupState> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    'SELECT key, value FROM app_setting WHERE key LIKE ?',
    `${BACKUP_KEY_PREFIX}%`,
  );
  const raw = new Map(rows.map((r) => [r.key, r.value]));
  const text = (k: keyof BackupState) => raw.get(KEYS[k]) || null;
  return {
    ...NO_BACKUP,
    folderUri: text('folderUri'),
    enabled: raw.get(KEYS.enabled) === '1',
    lastSuccess: text('lastSuccess'),
    lastAttempt: text('lastAttempt'),
    failingSince: text('failingSince'),
    manualDay: text('manualDay'),
    trackingSince: text('trackingSince'),
    notifiedDay: text('notifiedDay'),
    folders: parseFolders(raw.get(KEYS.folders)),
  };
}

export async function saveBackupState(patch: Partial<BackupState>): Promise<void> {
  const rows = (Object.keys(patch) as (keyof BackupState)[]).map((k) => {
    const v = patch[k];
    const text = k === 'folders' ? JSON.stringify(v) : typeof v === 'boolean' ? (v ? '1' : '0') : ((v as string | null) ?? '');
    return [KEYS[k], text];
  });
  if (rows.length > 0) await upsertRows('app_setting', ['key', 'value'], rows);
}
