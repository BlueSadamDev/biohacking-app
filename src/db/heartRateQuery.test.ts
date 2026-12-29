// La lecture de la FC des séances doit partir des séances (petite table), jamais parcourir toute la FC.
// Schéma réel de la base, en mémoire (`node:sqlite`).

import { SCHEMA_MIGRATIONS } from './database';
import { HEART_RATE_DURING_EXERCISE } from './healthData';

jest.mock('expo-sqlite', () => ({}));

type Db = { exec: (sql: string) => void; prepare: (sql: string) => { all: (...p: unknown[]) => { detail: string }[] } };

let DatabaseSync: (new (path: string) => Db) | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  DatabaseSync = require('node:sqlite').DatabaseSync;
} catch {
  DatabaseSync = null; // Node trop ancien : test ignoré
}
const maybe = DatabaseSync ? it : it.skip;

maybe('cherche la FC par l’heure de chaque séance', () => {
  const db = new DatabaseSync!(':memory:');
  for (const sql of SCHEMA_MIGRATIONS) db.exec(sql);
  const plan = db
    .prepare(
      `EXPLAIN QUERY PLAN SELECT DISTINCT h.time_ms, h.bpm ${HEART_RATE_DURING_EXERCISE} WHERE e.end_ms >= ? ORDER BY h.time_ms`,
    )
    .all(0)
    .map((r) => r.detail)
    .join(' | ');
  expect(plan).toContain('SEARCH h USING INDEX hc_heart_rate_time');
  expect(plan).not.toContain('SCAN h');
});
