// Migration de la base (lot 5a) : les saisies du matin existantes sont conservées.
// Test sur une vraie base SQLite en mémoire (module `node:sqlite` de Node), données fictives.

import { SCHEMA_MIGRATIONS } from './database';

// La base de l'app n'est pas ouverte ici (seul le texte des migrations est utilisé).
jest.mock('expo-sqlite', () => ({}));

type Db = { exec: (sql: string) => void; prepare: (sql: string) => { all: (...p: unknown[]) => unknown[]; run: (...p: unknown[]) => void } };

let DatabaseSync: (new (path: string) => Db) | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  DatabaseSync = require('node:sqlite').DatabaseSync;
} catch {
  DatabaseSync = null; // Node trop ancien : test ignoré
}
const maybe = DatabaseSync ? describe : describe.skip;

maybe('migration 7 (lot 5a)', () => {
  function migrated(upTo: number): Db {
    const db = new DatabaseSync!(':memory:');
    for (const sql of SCHEMA_MIGRATIONS.slice(0, upTo)) db.exec(sql);
    return db;
  }

  it('garde les saisies du matin existantes, sans les compter comme journal rempli', () => {
    const db = migrated(6);
    const insert = db.prepare('INSERT INTO morning_entry (date, energy, soreness, mood, note, saved_ms) VALUES (?, ?, ?, ?, ?, ?)');
    insert.run('2026-11-01', 4, 2, 3, 'note fictive', 1000);
    insert.run('2026-11-02', null, null, 5, null, 2000);

    db.exec(SCHEMA_MIGRATIONS[6]);

    const rows = db.prepare('SELECT date, energy, soreness, mood, note, saved_ms, journal_ms FROM morning_entry ORDER BY date').all();
    expect(rows).toEqual([
      { date: '2026-11-01', energy: 4, soreness: 2, mood: 3, note: 'note fictive', saved_ms: 1000, journal_ms: null },
      { date: '2026-11-02', energy: null, soreness: null, mood: 5, note: null, saved_ms: 2000, journal_ms: null },
    ]);
  });

  it('crée les tables des périodes et des comportements, vides (aucun « non » inventé)', () => {
    const db = migrated(7);
    expect(db.prepare('SELECT COUNT(*) AS n FROM period').all()).toEqual([{ n: 0 }]);
    expect(db.prepare('SELECT COUNT(*) AS n FROM behavior_entry').all()).toEqual([{ n: 0 }]);
    db.prepare('INSERT INTO period (id, type, start_date, end_date, created_ms) VALUES (?, ?, ?, NULL, ?)').run('p1', 'sick', '2026-11-10', 1);
    expect(db.prepare('SELECT end_date, reminded_ms FROM period').all()).toEqual([{ end_date: null, reminded_ms: null }]);
  });

  it('un comportement est noté une seule fois par jour (une correction remplace la précédente)', () => {
    const db = migrated(7);
    const upsert = db.prepare('INSERT OR REPLACE INTO behavior_entry (day, behavior_id, done) VALUES (?, ?, ?)');
    upsert.run('2026-11-11', 'alcohol', 1);
    upsert.run('2026-11-11', 'alcohol', 0);
    expect(db.prepare('SELECT day, behavior_id, done FROM behavior_entry').all()).toEqual([{ day: '2026-11-11', behavior_id: 'alcohol', done: 0 }]);
  });
});

maybe('migration 8 (lot 5a.1)', () => {
  it('ajoute la forme « en phrase » sans toucher aux comportements existants', () => {
    const db = new DatabaseSync!(':memory:');
    for (const sql of SCHEMA_MIGRATIONS.slice(0, 7)) db.exec(sql);
    db.prepare('INSERT INTO behavior (id, name, visible, position, created_ms) VALUES (?, ?, ?, ?, ?)').run('alcohol', 'Alcool', 1, 1, 1);

    db.exec(SCHEMA_MIGRATIONS[7]);

    expect(db.prepare('SELECT id, name, visible, position, phrase FROM behavior').all()).toEqual([
      { id: 'alcohol', name: 'Alcool', visible: 1, position: 1, phrase: null },
    ]);
  });
});

maybe('migration 9 (lot 5b, mesure des synchros)', () => {
  it('crée la table des synchros, vide ; la requête de nettoyage garde les 10 plus récentes', () => {
    const db = new DatabaseSync!(':memory:');
    for (const sql of SCHEMA_MIGRATIONS.slice(0, 9)) db.exec(sql);
    expect(db.prepare('SELECT COUNT(*) AS n FROM sync_run').all()).toEqual([{ n: 0 }]);
    const insert = db.prepare(
      `INSERT INTO sync_run (started_ms, origin, total_ms, home_ready_ms, access_calls, nights_runs,
        nights_read_ms, nights_compute_ms, types_json) VALUES (?, 'button', 0, NULL, 0, 0, 0, 0, '[]')`,
    );
    for (let i = 1; i <= 12; i++) insert.run(i * 1000);
    // Même requête que src/db/syncRuns.ts.
    db.prepare('DELETE FROM sync_run WHERE id NOT IN (SELECT id FROM sync_run ORDER BY started_ms DESC, id DESC LIMIT ?)').run(10);
    const rows = db.prepare('SELECT started_ms FROM sync_run ORDER BY started_ms').all() as { started_ms: number }[];
    expect(rows.map((r) => r.started_ms)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => n * 1000));
  });
});

maybe('migration 11 (lot 5b, avis sur les alertes)', () => {
  it('ajoute l’avis sans toucher aux alertes existantes ; une alerte réenregistrée garde son avis', () => {
    const db = new DatabaseSync!(':memory:');
    for (const sql of SCHEMA_MIGRATIONS.slice(0, 10)) db.exec(sql);
    const insert = `INSERT INTO alert (id, rule, date, level, theme, title, finding, cause, action, delivery, persistent, created_ms, read)
      VALUES (?, 'hrv-low', '2026-11-20', ?, 'recovery', 'Titre fictif', 'Constat', 'Cause', 'Action', 'recap', 0, ?, 0)`;
    db.prepare(insert).run('a1', 'watch', 1);

    db.exec(SCHEMA_MIGRATIONS[10]);
    expect(db.prepare('SELECT id, feedback, feedback_ms FROM alert').all()).toEqual([{ id: 'a1', feedback: null, feedback_ms: null }]);

    db.prepare('UPDATE alert SET feedback = ?, feedback_ms = ? WHERE id = ?').run('false-alarm', 5, 'a1');
    // Même requête que saveAlerts (src/db/alerts.ts) : mise à jour sans perdre l'avis.
    db.prepare(
      `INSERT INTO alert (id, rule, date, level, theme, title, finding, cause, action, delivery, persistent, created_ms, read)
       VALUES (?, 'hrv-low', '2026-11-20', ?, 'recovery', 'Titre fictif', 'Constat', 'Cause', 'Action', 'recap', 0, ?, 0)
       ON CONFLICT(id) DO UPDATE SET level = excluded.level, created_ms = excluded.created_ms, read = 0`,
    ).run('a1', 'important', 9);
    expect(db.prepare('SELECT level, feedback, feedback_ms FROM alert').all()).toEqual([
      { level: 'important', feedback: 'false-alarm', feedback_ms: 5 },
    ]);
  });
});

maybe('migration 12 (lot 5b, bilans du coach)', () => {
  it('recopie les bilans existants comme bilans du dimanche ; l’ancienne table reste intacte', () => {
    const db = new DatabaseSync!(':memory:');
    for (const sql of SCHEMA_MIGRATIONS.slice(0, 11)) db.exec(sql);
    db.prepare(
      `INSERT INTO coach_weekly (week_start, week_end, synthesis, actions_json, worked_json, stuck_json, facts_json, source, created_ms)
       VALUES ('2026-11-16', '2026-11-22', 'Synthèse fictive.', '["Action"]', '[]', '[]', '[]', 'model', 42)`,
    ).run();

    db.exec(SCHEMA_MIGRATIONS[11]);

    expect(db.prepare('SELECT id, kind, period_start, period_end, week_start, synthesis, created_ms FROM coach_review').all()).toEqual([
      {
        id: 'week-2026-11-16',
        kind: 'week',
        period_start: '2026-11-16',
        period_end: '2026-11-22',
        week_start: '2026-11-16',
        synthesis: 'Synthèse fictive.',
        created_ms: 42,
      },
    ]);
    expect(db.prepare('SELECT COUNT(*) AS n FROM coach_weekly').all()).toEqual([{ n: 1 }]);
  });
});

maybe('migration 13 (lot 5b, analyses et découvertes)', () => {
  it('crée les tables des analyses et des découvertes, vides ; une découverte par lien et par jour', () => {
    const db = new DatabaseSync!(':memory:');
    for (const sql of SCHEMA_MIGRATIONS.slice(0, 13)) db.exec(sql);
    expect(db.prepare('SELECT COUNT(*) AS n FROM analysis_run').all()).toEqual([{ n: 0 }]);
    const insert = db.prepare(
      `INSERT OR REPLACE INTO discovery (key, day, estimate, low, high, certainty, status, strong_streak) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    insert.run('a:x', '2026-12-01', -6, -10, -2, 'moyenne', 'probable', 0);
    insert.run('a:x', '2026-12-01', -7, -11, -3, 'forte', 'probable', 1);
    insert.run('a:x', '2026-12-02', null, null, null, null, 'disappeared', 0);
    expect(db.prepare('SELECT day, status FROM discovery ORDER BY day').all()).toEqual([
      { day: '2026-12-01', status: 'probable' },
      { day: '2026-12-02', status: 'disappeared' },
    ]);
  });
});

maybe('migration 14 (lot 5d, note d’effort des séances)', () => {
  it('crée la table des notes d’effort, vide ; une ligne par séance, note ajoutée après la notification', () => {
    const db = new DatabaseSync!(':memory:');
    for (const sql of SCHEMA_MIGRATIONS.slice(0, 14)) db.exec(sql);
    expect(db.prepare('SELECT COUNT(*) AS n FROM session_effort').all()).toEqual([{ n: 0 }]);
    db.prepare(
      `INSERT INTO session_effort (session_id, day, start_ms, end_ms, exercise_type, minutes, notified_ms) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run('s1', '2026-12-02', 1, 2, 56, 60, 3);
    db.prepare('UPDATE session_effort SET rpe = ?, perceived_load = ?, rated_ms = ? WHERE session_id = ?').run(6, 360, 4, 's1');
    expect(db.prepare('SELECT rpe, perceived_load, notified_ms FROM session_effort').all()).toEqual([
      { rpe: 6, perceived_load: 360, notified_ms: 3 },
    ]);
  });
});

maybe('migration 15 (lot 5d, temps d’écran du soir)', () => {
  it('crée la table du temps d’écran, vide ; la mesure et la réponse du journal coexistent', () => {
    const db = new DatabaseSync!(':memory:');
    for (const sql of SCHEMA_MIGRATIONS.slice(0, 15)) db.exec(sql);
    expect(db.prepare('SELECT COUNT(*) AS n FROM screen_evening').all()).toEqual([{ n: 0 }]);
    db.prepare('INSERT INTO screen_evening (day, measured_minutes, measured_ms) VALUES (?, ?, ?)').run('2026-12-01', 42, 1);
    db.prepare('UPDATE screen_evening SET manual_minutes = ?, manual_ms = ? WHERE day = ?').run(90, 2, '2026-12-01');
    expect(db.prepare('SELECT measured_minutes, manual_minutes FROM screen_evening').all()).toEqual([
      { measured_minutes: 42, manual_minutes: 90 },
    ]);
  });
});

maybe('migration 16 (lot 5c, certitude de « Forme et fatigue »)', () => {
  it('efface une fois les lignes « Forme et fatigue » et le dernier calcul, sans toucher au reste', () => {
    const db = new DatabaseSync!(':memory:');
    for (const sql of SCHEMA_MIGRATIONS.slice(0, 15)) db.exec(sql);
    const discovery = db.prepare(
      'INSERT INTO discovery (key, day, estimate, low, high, certainty, status, strong_streak) VALUES (?, ?, 1, 1, 10, ?, ?, 0)',
    );
    discovery.run('fitness-fatigue:fatigueDays', '2026-12-06', 'moyenne', 'probable');
    discovery.run('fitness-fatigue:fatigueDays', '2026-12-07', 'moyenne', 'probable');
    discovery.run('late-meal:lateMealHrv', '2026-12-07', 'faible', 'observed');
    const run = db.prepare('INSERT INTO analysis_run (day, computed_ms, results_json) VALUES (?, ?, ?)');
    run.run('2026-12-06', 1, '[]');
    run.run('2026-12-07', 2, '[]');

    db.exec(SCHEMA_MIGRATIONS[15]);

    expect(db.prepare('SELECT key FROM discovery').all()).toEqual([{ key: 'late-meal:lateMealHrv' }]);
    expect(db.prepare('SELECT day FROM analysis_run').all()).toEqual([{ day: '2026-12-06' }]);
  });
});

maybe('migration 17 (lot 5c, étape 4)', () => {
  it('crée la table des ajustements, vide, sans toucher aux alertes existantes', () => {
    const db = new DatabaseSync!(':memory:');
    for (const sql of SCHEMA_MIGRATIONS.slice(0, 16)) db.exec(sql);
    db.prepare(
      `INSERT INTO alert (id, rule, date, level, theme, title, finding, cause, action, delivery, persistent, created_ms, read, feedback)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run('hrv-low-2026-12-01', 'hrv-low', '2026-12-01', 'watch', 'recovery', 't', 'f', 'c', 'a', 'recap', 0, 1, 0, 'false-alarm');

    db.exec(SCHEMA_MIGRATIONS[16]);

    expect(db.prepare('SELECT COUNT(*) AS n FROM alert_tuning').all()).toEqual([{ n: 0 }]);
    expect(db.prepare('SELECT rule, feedback FROM alert').all()).toEqual([{ rule: 'hrv-low', feedback: 'false-alarm' }]);
    db.prepare(
      `INSERT INTO alert_tuning (rule, day, kind, from_level, to_level, from_value, to_value, feedback_total, false_alarms, created_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run('hrv-low', '2026-12-08', 'adjust', 0, 1, 1, 1.25, 5, 3, 2);
    expect(db.prepare('SELECT kind, to_value, test FROM alert_tuning').all()).toEqual([{ kind: 'adjust', to_value: 1.25, test: 0 }]);
  });
});

maybe('migration 18 (lot 5e, étape 1)', () => {
  it('crée les tables des expériences, vides, sans toucher au journal existant', () => {
    const db = new DatabaseSync!(':memory:');
    for (const sql of SCHEMA_MIGRATIONS.slice(0, 17)) db.exec(sql);
    db.prepare('INSERT INTO behavior_entry (day, behavior_id, done) VALUES (?, ?, ?)').run('2026-12-01', 'caffeine', 1);

    db.exec(SCHEMA_MIGRATIONS[17]);

    expect(db.prepare('SELECT COUNT(*) AS n FROM experiment').all()).toEqual([{ n: 0 }]);
    expect(db.prepare('SELECT day, behavior_id, done FROM behavior_entry').all()).toEqual([{ day: '2026-12-01', behavior_id: 'caffeine', done: 1 }]);
    db.prepare(
      `INSERT INTO experiment (id, kind, hour, seed, start_date, planned_days, status, created_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run('experiment-1', 'caffeine', 14, 12345, '2026-12-10', 20, 'running', 1);
    db.prepare('INSERT INTO experiment_day (experiment_id, day, arm) VALUES (?, ?, ?)').run('experiment-1', '2026-12-10', 'with');
    expect(db.prepare('SELECT extended, end_date, result_json FROM experiment').all()).toEqual([{ extended: 0, end_date: null, result_json: null }]);
    expect(db.prepare('SELECT arm, followed FROM experiment_day').all()).toEqual([{ arm: 'with', followed: null }]);
  });
});

maybe('migration 19 (lot 5e, étape 2)', () => {
  it('ajoute le premier jour de la prolongation, vide pour les expériences existantes', () => {
    const db = new DatabaseSync!(':memory:');
    for (const sql of SCHEMA_MIGRATIONS.slice(0, 18)) db.exec(sql);
    db.prepare(
      `INSERT INTO experiment (id, kind, hour, seed, start_date, planned_days, status, created_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run('experiment-1', 'alcohol', null, 7, '2026-12-10', 20, 'running', 1);

    db.exec(SCHEMA_MIGRATIONS[18]);

    expect(db.prepare('SELECT id, extended, extended_from FROM experiment').all()).toEqual([
      { id: 'experiment-1', extended: 0, extended_from: null },
    ]);
  });
});

maybe('migration 21 (essais du coach)', () => {
  it('crée la table des essais, vide ; la requête de nettoyage garde les plus récents', () => {
    const db = new DatabaseSync!(':memory:');
    for (const sql of SCHEMA_MIGRATIONS.slice(0, 21)) db.exec(sql);
    expect(db.prepare('SELECT COUNT(*) AS n FROM coach_run').all()).toEqual([{ n: 0 }]);
    const insert = db.prepare(
      "INSERT INTO coach_run (started_ms, model, task, result, attempts, total_ms) VALUES (?, 'Modèle fictif', 'question', 'first-try', 1, 1000)",
    );
    for (let i = 1; i <= 5; i++) insert.run(i * 1000);
    // Même requête que src/db/coachRuns.ts.
    db.prepare('DELETE FROM coach_run WHERE id NOT IN (SELECT id FROM coach_run ORDER BY started_ms DESC, id DESC LIMIT ?)').run(3);
    const rows = db.prepare('SELECT started_ms FROM coach_run ORDER BY started_ms').all() as { started_ms: number }[];
    expect(rows.map((r) => r.started_ms)).toEqual([3000, 4000, 5000]);
  });
});

// Deux versions de l'app ont porté le numéro 21 (essais du coach, ou mesures du corps) : la migration 22 doit
// donner les deux tables quel que soit l'APK installé avant.
const BODY_MEASURE_V21 = `CREATE TABLE body_measure (
  kind TEXT NOT NULL, date TEXT NOT NULL, value REAL NOT NULL, origin TEXT NOT NULL, saved_ms INTEGER NOT NULL,
  PRIMARY KEY (kind, date)
);`;

maybe('migration 22 (mesures du corps, fusion avec les essais du coach)', () => {
  const tables = (db: Db) =>
    (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('body_measure', 'coach_run') ORDER BY name").all() as { name: string }[]).map((r) => r.name);

  it('base neuve : les deux tables, vides, sans toucher aux pesées', () => {
    const db = new DatabaseSync!(':memory:');
    for (const sql of SCHEMA_MIGRATIONS.slice(0, 20)) db.exec(sql);
    db.prepare('INSERT INTO weight (id, time_ms, kg, source, origin) VALUES (?, ?, ?, ?, ?)').run('manual-2026-12-01', 1, 78.4, 'manual', 'saisie manuelle');
    for (const sql of SCHEMA_MIGRATIONS.slice(20)) db.exec(sql);
    expect(tables(db)).toEqual(['body_measure', 'coach_run']);
    expect(db.prepare('SELECT COUNT(*) AS n FROM body_measure').all()).toEqual([{ n: 0 }]);
    expect(db.prepare('SELECT kg FROM weight').all()).toEqual([{ kg: 78.4 }]);
    const insert = db.prepare('INSERT OR REPLACE INTO body_measure (kind, date, value, origin, saved_ms) VALUES (?, ?, ?, ?, ?)');
    insert.run('body_fat', '2026-12-01', 17.2, 'saisie manuelle', 1);
    insert.run('body_fat', '2026-12-01', 17.6, 'saisie manuelle', 2);
    insert.run('waist', '2026-12-01', 86, 'saisie manuelle', 3);
    expect(db.prepare('SELECT kind, value FROM body_measure ORDER BY kind').all()).toEqual([
      { kind: 'body_fat', value: 17.6 },
      { kind: 'waist', value: 86 },
    ]);
  });

  it('téléphone venu d’un APK avec les essais du coach (version 21) : les mesures du corps sont créées', () => {
    const db = new DatabaseSync!(':memory:');
    for (const sql of SCHEMA_MIGRATIONS.slice(0, 21)) db.exec(sql);
    db.prepare("INSERT INTO coach_run (started_ms, model, task, result, attempts, total_ms) VALUES (1, 'Modèle fictif', 'weekly', 'fallback', 3, 9)").run();
    db.exec(SCHEMA_MIGRATIONS[21]);
    expect(tables(db)).toEqual(['body_measure', 'coach_run']);
    expect(db.prepare('SELECT COUNT(*) AS n FROM coach_run').all()).toEqual([{ n: 1 }]);
  });

  it('téléphone venu d’un APK avec les mesures du corps (version 21) : les essais du coach sont créés', () => {
    const db = new DatabaseSync!(':memory:');
    for (const sql of SCHEMA_MIGRATIONS.slice(0, 20)) db.exec(sql);
    db.exec(BODY_MEASURE_V21);
    db.prepare("INSERT INTO body_measure (kind, date, value, origin, saved_ms) VALUES ('waist', '2026-12-01', 86, 'saisie manuelle', 1)").run();
    db.exec(SCHEMA_MIGRATIONS[21]);
    expect(tables(db)).toEqual(['body_measure', 'coach_run']);
    expect(db.prepare('SELECT COUNT(*) AS n FROM body_measure').all()).toEqual([{ n: 1 }]);
  });
});
