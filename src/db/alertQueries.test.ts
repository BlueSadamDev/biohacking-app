// Requêtes des alertes récentes et de l'historique (lot 5b, étape 3), sur une vraie base SQLite en
// mémoire (module `node:sqlite`), avec toutes les migrations. Données fictives.

import { countHistoryAlerts, historyAlertMonths, loadHistoryAlertsOfMonth, loadRecentAlerts } from './alerts';
import { SCHEMA_MIGRATIONS } from './database';

type Db = { exec: (sql: string) => void; prepare: (sql: string) => { all: (...p: unknown[]) => unknown[]; run: (...p: unknown[]) => void } };

let DatabaseSync: (new (path: string) => Db) | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  DatabaseSync = require('node:sqlite').DatabaseSync;
} catch {
  DatabaseSync = null;
}
const mockSqlite: { db: Db | null } = { db: null };

jest.mock('./database', () => ({
  ...jest.requireActual('./database'),
  getDb: async () => ({
    getAllAsync: async (sql: string, ...params: unknown[]) => mockSqlite.db!.prepare(sql).all(...params),
    getFirstAsync: async (sql: string, ...params: unknown[]) => mockSqlite.db!.prepare(sql).all(...params)[0] ?? null,
  }),
}));
jest.mock('expo-sqlite', () => ({}));

const maybe = DatabaseSync ? describe : describe.skip;

maybe('alertes récentes et historique', () => {
  const SINCE = '2026-11-25';
  beforeEach(() => {
    const db = new DatabaseSync!(':memory:');
    for (const sql of SCHEMA_MIGRATIONS) db.exec(sql);
    const insert = db.prepare(
      `INSERT INTO alert (id, rule, date, level, theme, title, finding, cause, action, delivery, persistent, created_ms, read, feedback)
       VALUES (?, 'hrv-low', ?, 'watch', 'recovery', 'Titre', 'Constat', 'Cause', 'Action', 'recap', 0, ?, 1, ?)`,
    );
    insert.run('recente', '2026-11-30', 3, null);
    insert.run('fausse', '2026-11-29', 2, 'false-alarm');
    insert.run('novembre', '2026-11-10', 1, 'useful');
    insert.run('octobre', '2026-10-05', 0, null);
    mockSqlite.db = db;
  });

  it('récentes : depuis 7 jours, sans les fausses alertes', async () => {
    expect((await loadRecentAlerts(SINCE)).map((a) => a.id)).toEqual(['recente']);
  });

  it('historique : plus anciennes ou fausses alertes, compté et lu mois par mois', async () => {
    expect(await countHistoryAlerts(SINCE)).toBe(3);
    expect(await historyAlertMonths(SINCE)).toEqual(['2026-11', '2026-10']);
    expect((await loadHistoryAlertsOfMonth('2026-11', SINCE)).map((a) => [a.id, a.feedback])).toEqual([
      ['fausse', 'false-alarm'],
      ['novembre', 'useful'],
    ]);
  });
});
