// Dernier échec d'enregistrement d'une saisie (table `app_setting`), lu par Contrôle des données.

import { classifyWriteError, parseWriteError, type WriteError } from '@/domain/writeErrors';

import { getDb } from './database';
import { upsertRows } from './healthData';

const KEY = 'last_write_error';

/** Gardé aussi en mémoire : si la base refuse d'écrire, l'écran le montre jusqu'à la fermeture de l'app. */
let lastInMemory: WriteError | null = null;

export async function recordWriteError(screen: string, error: unknown, now = Date.now()): Promise<void> {
  // Seul le type d'erreur est déduit du message ; le message lui-même n'est jamais gardé.
  const e = classifyWriteError(error instanceof Error ? error.message : String(error), screen, now);
  lastInMemory = e;
  await upsertRows('app_setting', ['key', 'value'], [[KEY, JSON.stringify(e)]]);
}

export async function loadLastWriteError(): Promise<WriteError | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_setting WHERE key = ?', KEY);
  const stored = parseWriteError(row?.value);
  if (!lastInMemory) return stored;
  return !stored || lastInMemory.atMs > stored.atMs ? lastInMemory : stored;
}
