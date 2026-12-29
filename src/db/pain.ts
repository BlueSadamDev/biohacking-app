// Gênes notées dans le journal du matin (table `pain_entry`, lot 11). Seulement sur le téléphone ; incluse
// dans l'export CSV, la restauration et l'effacement des données.

import { activePains, type ActivePain, type PainAnswer, type PainEntry, type PainZone } from '@/domain/pain';

import { getDb, writeTransaction } from './database';

export async function loadPainEntries(until: string): Promise<PainEntry[]> {
  const db = await getDb();
  return db.getAllAsync<PainEntry>('SELECT day, zone, level FROM pain_entry WHERE day <= ? ORDER BY day', until);
}

/** Gênes en cours le jour `day`. */
export async function loadActivePains(day: string): Promise<ActivePain[]> {
  return activePains(await loadPainEntries(day), day);
}

/** Réponses du jour `day` : elles remplacent celles déjà enregistrées. */
export async function savePainDay(day: string, answers: Partial<Record<PainZone, PainAnswer>>, nowMs: number): Promise<void> {
  await writeTransaction(async (tx) => {
    await tx.runAsync('DELETE FROM pain_entry WHERE day = ?', day);
    for (const [zone, level] of Object.entries(answers)) {
      await tx.runAsync('INSERT INTO pain_entry (day, zone, level, saved_ms) VALUES (?, ?, ?, ?)', day, zone, level, nowMs);
    }
  });
}
