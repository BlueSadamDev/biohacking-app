// Restauration d'une sauvegarde : chaque table exportée se relit sans perte, sur le schéma réel de la
// base (toutes les migrations, base SQLite en mémoire via `node:sqlite`). Données fictives.

import { readTableCsv } from '@/domain/backupRestore';
import { toCsv, type Row } from '@/domain/csv';

import { RESET_WITH_RESTORE, columnInfo } from './backupRestore';
import { ERASE_TABLES, EXPORT_TABLES } from './dataAdmin';
import { SCHEMA_MIGRATIONS } from './database';

jest.mock('expo-sqlite', () => ({}));
jest.mock('expo-file-system', () => ({ File: class {} }));
jest.mock('expo-document-picker', () => ({}));
jest.mock('./healthData', () => ({ invalidateNights: () => undefined }));

type Pragma = { name: string; type: string; notnull: number; dflt_value: string | null; pk: number };
type Db = {
  exec: (sql: string) => void;
  prepare: (sql: string) => { all: (...p: unknown[]) => unknown[]; run: (...p: unknown[]) => void };
};

let DatabaseSync: (new (path: string) => Db) | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  DatabaseSync = require('node:sqlite').DatabaseSync;
} catch {
  DatabaseSync = null; // Node trop ancien : test ignoré
}
const maybe = DatabaseSync ? describe : describe.skip;

function freshDb(): Db {
  const db = new DatabaseSync!(':memory:');
  for (const sql of SCHEMA_MIGRATIONS) db.exec(sql);
  return db;
}

/** Valeur fictive selon le type de la colonne (n = numéro de ligne, pour des clés différentes). */
function fake(c: Pragma, n: number): string | number | null {
  if (/INT/i.test(c.type)) return c.name.endsWith('_ms') ? 1_765_000_000_000 + n * 60_000 : n + 1;
  if (/REAL|FLOA|DOUB/i.test(c.type)) return n + 0.25;
  if (/day|date/.test(c.name)) return `2026-12-${String(n + 10).padStart(2, '0')}`;
  return `texte ${c.name} ${n}; "fictif"`;
}

maybe('restauration sur le schéma réel', () => {
  it('relit chaque table exportée exactement (deux lignes fictives, une avec cases vides)', () => {
    const source = freshDb();
    const target = freshDb();
    for (const { table } of EXPORT_TABLES) {
      const pragma = source.prepare(`PRAGMA table_info(${table})`).all() as Pragma[];
      expect(pragma.length).toBeGreaterThan(0);
      const names = pragma.map((c) => c.name);
      const insert = `INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`;
      for (const n of [0, 1]) {
        // Ligne 1 : les colonnes facultatives (hors clé) sont vides.
        source.prepare(insert).run(...pragma.map((c) => (n === 1 && c.notnull === 0 && c.pk === 0 ? null : fake(c, n))));
      }
      const before = source.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all() as Row[];
      const read = readTableCsv('﻿' + toCsv(before, names), pragma.map(columnInfo));
      if (!read.ok) throw new Error(`${table} : ${JSON.stringify(read.problem)}`);

      const { columns, rows } = read.data;
      const restore = target.prepare(
        `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
      );
      for (const row of rows) restore.run(...row);
      const after = target.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all();
      expect({ table, rows: after }).toEqual({ table, rows: before });
    }
  });

  it('remet à zéro les tables techniques, qui existent et sont absentes de l’export', () => {
    const exported = new Set(EXPORT_TABLES.map((t) => t.table));
    for (const table of RESET_WITH_RESTORE) {
      expect(exported.has(table)).toBe(false);
      expect(ERASE_TABLES).toContain(table);
    }
  });
});
