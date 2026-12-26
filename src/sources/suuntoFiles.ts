// Import des fichiers FIT de la montre Suunto (lot 7, étape 2), choisis à la main dans le sélecteur d'Android.
// Aucun réseau. Seuls les totaux sont gardés : la copie temporaire du fichier est supprimée aussitôt lue.

import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';

import { addWatchSession } from '@/db/watchSessions';
import { parseFit, type FitProblem } from '@/domain/fit';
import { SETTINGS } from '@/domain/settings';
import { toWatchSession } from '@/domain/watchSessions';

export type ImportProblem = FitProblem | 'unreadable' | 'too-big' | 'other-sport';
export type ImportResult = {
  added: string[];
  /** Séances déjà importées, laissées telles quelles. */
  known: string[];
  refused: { file: string; problem: ImportProblem }[];
};

/** null : choix annulé. */
export async function importSuuntoFiles(now: number = Date.now()): Promise<ImportResult | null> {
  const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: true, copyToCacheDirectory: true });
  if (picked.canceled || picked.assets.length === 0) return null;
  const result: ImportResult = { added: [], known: [], refused: [] };
  for (const asset of picked.assets) {
    const problem = await importOne(new File(asset.uri), result, now);
    if (problem) result.refused.push({ file: asset.name, problem });
  }
  return result;
}

async function importOne(file: File, result: ImportResult, now: number): Promise<ImportProblem | null> {
  let bytes: Uint8Array;
  try {
    if (file.size > SETTINGS.watch.maxFileMb * 1_000_000) return 'too-big';
    bytes = await file.bytes();
  } catch {
    return 'unreadable';
  } finally {
    try {
      file.delete();
    } catch {
      // Copie temporaire : Android l'effacera avec le cache.
    }
  }
  const read = parseFit(bytes);
  if (!read.ok) return read.problem;
  const sessions = read.sessions.map(toWatchSession).filter((s) => s !== null);
  if (sessions.length === 0) return 'other-sport';
  for (const s of sessions) (await addWatchSession(s, now) ? result.added : result.known).push(s.id);
  return null;
}
