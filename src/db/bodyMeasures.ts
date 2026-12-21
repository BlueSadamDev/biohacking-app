// Mesures du corps saisies à la main (table `body_measure`, lot 6, étape 3) : masse grasse (journal du matin)
// et tour de taille (carte Composition). Une mesure par jour et par type : la dernière remplace.

import type { BodyMeasure, MeasureKind } from '@/domain/bodyMeasures';

import { getDb, writeSql } from './database';

const MANUAL_ORIGIN = 'saisie manuelle';

/** Mesures depuis le jour `fromDate` (comprise), de la plus ancienne à la plus récente. */
export async function loadBodyMeasures(fromDate: string): Promise<BodyMeasure[]> {
  const db = await getDb();
  return db.getAllAsync<BodyMeasure>('SELECT kind, date, value FROM body_measure WHERE date >= ? ORDER BY date', fromDate);
}

/** Dernière mesure d'un type enregistrée pour ce jour ; null s'il n'y en a pas. */
export async function loadMeasureOn(kind: MeasureKind, date: string): Promise<number | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: number }>('SELECT value FROM body_measure WHERE kind = ? AND date = ?', kind, date);
  return row?.value ?? null;
}

/** Enregistre la mesure du jour ; `value` null retire la mesure du jour (champ vidé). */
export async function saveMeasure(kind: MeasureKind, date: string, value: number | null, now: number = Date.now()): Promise<void> {
  if (value === null) {
    await writeSql('DELETE FROM body_measure WHERE kind = ? AND date = ?', kind, date);
    return;
  }
  await writeSql(
    'INSERT OR REPLACE INTO body_measure (kind, date, value, origin, saved_ms) VALUES (?, ?, ?, ?, ?)',
    kind,
    date,
    value,
    MANUAL_ORIGIN,
    now,
  );
}
