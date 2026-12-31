// Base de données locale (SQLite), stockée uniquement sur le téléphone.
// Les heures sont enregistrées en millisecondes depuis 1970 (UTC).
// Chaque donnée lue dans Health Connect garde son identifiant (pas de doublon)
// et son app d'origine (`origin`).

import * as SQLite from 'expo-sqlite';

import { SETTINGS } from '@/domain/settings';

/**
 * Évolutions successives du schéma. Ne jamais modifier une étape existante :
 * ajouter une nouvelle étape à la fin.
 */
const MIGRATIONS: string[] = [
  // 1 – Lot 1 : données Health Connect, saisies du matin, état de synchro.
  `
  CREATE TABLE hc_sleep (
    id TEXT PRIMARY KEY NOT NULL,
    start_ms INTEGER NOT NULL,
    end_ms INTEGER NOT NULL,
    stages_json TEXT NOT NULL,
    origin TEXT NOT NULL
  );
  CREATE INDEX hc_sleep_end ON hc_sleep (end_ms);

  CREATE TABLE hc_hrv (
    id TEXT PRIMARY KEY NOT NULL,
    time_ms INTEGER NOT NULL,
    rmssd_ms REAL NOT NULL,
    origin TEXT NOT NULL
  );
  CREATE INDEX hc_hrv_time ON hc_hrv (time_ms);

  CREATE TABLE hc_resting_hr (
    id TEXT PRIMARY KEY NOT NULL,
    time_ms INTEGER NOT NULL,
    bpm REAL NOT NULL,
    origin TEXT NOT NULL
  );
  CREATE INDEX hc_resting_hr_time ON hc_resting_hr (time_ms);

  -- FC continue : seulement les mesures prises pendant un sommeil (volume limité).
  CREATE TABLE hc_heart_rate (
    record_id TEXT NOT NULL,
    time_ms INTEGER NOT NULL,
    bpm REAL NOT NULL,
    origin TEXT NOT NULL,
    PRIMARY KEY (record_id, time_ms)
  );
  CREATE INDEX hc_heart_rate_time ON hc_heart_rate (time_ms);

  CREATE TABLE hc_steps (
    id TEXT PRIMARY KEY NOT NULL,
    start_ms INTEGER NOT NULL,
    end_ms INTEGER NOT NULL,
    count INTEGER NOT NULL,
    origin TEXT NOT NULL
  );
  CREATE INDEX hc_steps_start ON hc_steps (start_ms);

  -- Poids : source 'health_connect' (Zepp) ou 'manual' (saisie dans l'app).
  CREATE TABLE weight (
    id TEXT PRIMARY KEY NOT NULL,
    time_ms INTEGER NOT NULL,
    kg REAL NOT NULL,
    source TEXT NOT NULL,
    origin TEXT NOT NULL
  );
  CREATE INDEX weight_time ON weight (time_ms);

  -- Ressenti du matin (1 à 5), une ligne par jour.
  CREATE TABLE morning_entry (
    date TEXT PRIMARY KEY NOT NULL,
    energy INTEGER,
    soreness INTEGER,
    mood INTEGER,
    note TEXT,
    saved_ms INTEGER NOT NULL
  );

  -- Dernière synchro réussie par type de donnée.
  CREATE TABLE sync_state (
    record_type TEXT PRIMARY KEY NOT NULL,
    last_sync_ms INTEGER NOT NULL
  );

  -- Réglages modifiables dans l'app (ex. heure de la notification).
  CREATE TABLE app_setting (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  `,
  // 2 – Lot 2 : séances d'exercice (charge) et repas (nutrition).
  `
  CREATE TABLE hc_exercise (
    id TEXT PRIMARY KEY NOT NULL,
    start_ms INTEGER NOT NULL,
    end_ms INTEGER NOT NULL,
    exercise_type INTEGER NOT NULL,
    origin TEXT NOT NULL
  );
  CREATE INDEX hc_exercise_start ON hc_exercise (start_ms);

  -- Valeurs absentes = NULL (jamais 0).
  CREATE TABLE hc_nutrition (
    id TEXT PRIMARY KEY NOT NULL,
    start_ms INTEGER NOT NULL,
    end_ms INTEGER NOT NULL,
    energy_kcal REAL,
    protein_g REAL,
    carbs_g REAL,
    fat_g REAL,
    meal_type INTEGER,
    origin TEXT NOT NULL
  );
  CREATE INDEX hc_nutrition_start ON hc_nutrition (start_ms);

  -- La FC continue est désormais gardée aussi pendant les séances :
  -- on relit tout l'historique de FC à la prochaine synchro.
  DELETE FROM sync_state WHERE record_type = 'HeartRate';
  `,
  // 3 – Lot 2 : historique des alertes.
  `
  CREATE TABLE alert (
    id TEXT PRIMARY KEY NOT NULL,
    rule TEXT NOT NULL,
    date TEXT NOT NULL,
    level TEXT NOT NULL,
    theme TEXT NOT NULL,
    title TEXT NOT NULL,
    finding TEXT NOT NULL,
    cause TEXT NOT NULL,
    action TEXT NOT NULL,
    delivery TEXT NOT NULL,
    persistent INTEGER NOT NULL,
    created_ms INTEGER NOT NULL,
    read INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX alert_date ON alert (date);
  `,
  // 4 – Lot 3 : meilleure série des exercices clés (saisie après chaque séance de musculation).
  `
  CREATE TABLE strength_set (
    id TEXT PRIMARY KEY NOT NULL,
    session_id TEXT,
    date TEXT NOT NULL,
    exercise TEXT NOT NULL,
    load_kg REAL,
    reps INTEGER,
    skipped INTEGER NOT NULL,
    created_ms INTEGER NOT NULL
  );
  CREATE INDEX strength_set_date ON strength_set (date);
  `,
  // 5 – Lot 4 : bilans de la semaine du coach (un par semaine, du lundi au dimanche).
  `
  CREATE TABLE coach_weekly (
    week_start TEXT PRIMARY KEY NOT NULL,
    week_end TEXT NOT NULL,
    synthesis TEXT NOT NULL,
    actions_json TEXT NOT NULL,
    worked_json TEXT NOT NULL,
    stuck_json TEXT NOT NULL,
    facts_json TEXT NOT NULL,
    source TEXT NOT NULL,
    created_ms INTEGER NOT NULL
  );
  `,
  // 6 – Lot 4 : conversation avec le coach (questions libres), effaçable depuis les Réglages.
  `
  CREATE TABLE coach_message (
    id TEXT PRIMARY KEY NOT NULL,
    created_ms INTEGER NOT NULL,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    facts_json TEXT NOT NULL,
    kind TEXT NOT NULL
  );
  CREATE INDEX coach_message_created ON coach_message (created_ms);
  `,
  // 7 – Lot 5a : étiquettes de période, comportements du journal du matin.
  // Ajouts seulement : les saisies du matin existantes sont conservées telles quelles.
  `
  -- Période particulière (malade, blessure, voyage, vacances, autre). Fin NULL = en cours.
  CREATE TABLE period (
    id TEXT PRIMARY KEY NOT NULL,
    type TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT,
    created_ms INTEGER NOT NULL,
    reminded_ms INTEGER
  );

  -- Liste des comportements (jamais supprimés : masqués, ils gardent leur historique).
  CREATE TABLE behavior (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    visible INTEGER NOT NULL DEFAULT 1,
    position INTEGER NOT NULL,
    created_ms INTEGER NOT NULL
  );

  -- Comportement d'un jour (la veille du journal). Une ligne par comportement affiché
  -- au moment de l'enregistrement : done = 1 « oui », done = 0 « non » ; pas de ligne = « inconnu ».
  CREATE TABLE behavior_entry (
    day TEXT NOT NULL,
    behavior_id TEXT NOT NULL,
    done INTEGER NOT NULL,
    PRIMARY KEY (day, behavior_id)
  );

  -- Journal du matin enregistré (heure) ; NULL pour les saisies d'avant le lot 5a.
  ALTER TABLE morning_entry ADD COLUMN journal_ms INTEGER;
  `,
  // 8 – Lot 5a.1 : forme « en phrase » facultative d'un comportement (liens observés).
  // Ajout seulement : NULL = phrase par défaut ou tournure générique (src/domain/texts/journal.ts).
  `
  ALTER TABLE behavior ADD COLUMN phrase TEXT;
  `,
  // 9 – Lot 5b (étape 1) : mesure des synchros. Comptages et durées seulement, jamais de valeurs ;
  // seules les dernières synchros sont gardées (SETTINGS.sync.runsKept).
  `
  CREATE TABLE sync_run (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    started_ms INTEGER NOT NULL,
    origin TEXT NOT NULL,
    total_ms INTEGER NOT NULL,
    home_ready_ms INTEGER,
    access_calls INTEGER NOT NULL,
    nights_runs INTEGER NOT NULL,
    nights_read_ms INTEGER NOT NULL,
    nights_compute_ms INTEGER NOT NULL,
    types_json TEXT NOT NULL
  );
  `,
  // 10 – Lot 5b (étape 1) : essais de rattrapage de la FC par séance (au plus 3), et jeton de suivi
  // des modifications Health Connect par type (NULL = lecture par période).
  `
  CREATE TABLE hr_backfill_attempt (
    session_id TEXT PRIMARY KEY NOT NULL,
    attempts INTEGER NOT NULL,
    last_ms INTEGER NOT NULL
  );
  ALTER TABLE sync_state ADD COLUMN changes_token TEXT;
  `,
  // 11 – Lot 5b (étape 2) : avis sur les alertes (« useful », « not-useful », « false-alarm » ; NULL = pas
  // d'avis). Ajout seulement : les alertes existantes sont gardées telles quelles.
  `
  ALTER TABLE alert ADD COLUMN feedback TEXT;
  ALTER TABLE alert ADD COLUMN feedback_ms INTEGER;
  `,
  // 12 – Lot 5b (étape 3) : bilans du coach avec leur type (« week » : bilan du dimanche ; « on-demand » :
  // relancé à la demande, un seul gardé par semaine), la période couverte et l'heure de rédaction.
  // Les bilans existants sont recopiés ; l'ancienne table coach_weekly reste telle quelle (lecture seule).
  `
  CREATE TABLE coach_review (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL,
    period_start TEXT NOT NULL,
    period_end TEXT NOT NULL,
    week_start TEXT NOT NULL,
    synthesis TEXT NOT NULL,
    actions_json TEXT NOT NULL,
    worked_json TEXT NOT NULL,
    stuck_json TEXT NOT NULL,
    facts_json TEXT NOT NULL,
    source TEXT NOT NULL,
    created_ms INTEGER NOT NULL
  );
  CREATE INDEX coach_review_week ON coach_review (week_start);
  INSERT INTO coach_review (id, kind, period_start, period_end, week_start, synthesis, actions_json, worked_json,
    stuck_json, facts_json, source, created_ms)
    SELECT 'week-' || week_start, 'week', week_start, week_end, week_start, synthesis, actions_json, worked_json,
      stuck_json, facts_json, source, created_ms
    FROM coach_weekly;
  `,
  // 13 – Lot 5b (étape 4) : analyses calculées en silence (une fois par jour, résultats en JSON) et
  // historique des découvertes (une ligne par lien et par jour). Ajouts seulement.
  `
  CREATE TABLE analysis_run (
    day TEXT PRIMARY KEY NOT NULL,
    computed_ms INTEGER NOT NULL,
    results_json TEXT NOT NULL
  );
  CREATE TABLE discovery (
    key TEXT NOT NULL,
    day TEXT NOT NULL,
    estimate REAL,
    low REAL,
    high REAL,
    certainty TEXT,
    status TEXT NOT NULL,
    strong_streak INTEGER NOT NULL,
    PRIMARY KEY (key, day)
  );
  `,
  // 14 – Lot 5d (étape 2) : note d'effort de chaque séance (méthode de Foster). Une ligne par séance,
  // créée à l'envoi de la notification (note vide) ou à la saisie ; charge perçue = note × minutes.
  `
  CREATE TABLE session_effort (
    session_id TEXT PRIMARY KEY NOT NULL,
    day TEXT NOT NULL,
    start_ms INTEGER NOT NULL,
    end_ms INTEGER NOT NULL,
    exercise_type INTEGER NOT NULL,
    minutes REAL NOT NULL,
    rpe INTEGER,
    perceived_load REAL,
    rated_ms INTEGER,
    notified_ms INTEGER
  );
  `,
  // 15 – Lot 5d (étape 3) : temps d'écran du soir. Une ligne par soir (jour du comportement) : minutes
  // mesurées par le téléphone (total seulement) et réponse du journal (minutes : 0, 30, 90, 150), qui prime.
  `
  CREATE TABLE screen_evening (
    day TEXT PRIMARY KEY NOT NULL,
    measured_minutes REAL,
    measured_ms INTEGER,
    manual_minutes INTEGER,
    manual_ms INTEGER
  );
  `,
  // 16 – Lot 5c (étape 1) : la certitude de « Forme et fatigue » est plafonnée quand la fourchette est trop
  // large. Ses lignes de l'historique des découvertes, enregistrées avec l'ancienne règle, sont effacées une
  // fois, ainsi que le dernier calcul des analyses, refait aussitôt avec la nouvelle règle.
  `
  DELETE FROM discovery WHERE key LIKE 'fitness-fatigue:%';
  DELETE FROM analysis_run WHERE day = (SELECT MAX(day) FROM analysis_run);
  `,
  // 17 – Lot 5c (étape 4) : décisions sur l'ajustement des seuils d'alerte (« adjust » : Ajuster ; « keep » :
  // Garder tel quel ; « restore » : Rétablir l'ancien seuil). Crans et seuils avant / après, avis qui ont
  // motivé la proposition ; `test` = 1 pour une proposition forcée depuis l'APK de développement. Ajout seulement.
  `
  CREATE TABLE alert_tuning (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rule TEXT NOT NULL,
    day TEXT NOT NULL,
    kind TEXT NOT NULL,
    from_level INTEGER NOT NULL,
    to_level INTEGER NOT NULL,
    from_value REAL NOT NULL,
    to_value REAL NOT NULL,
    feedback_total INTEGER NOT NULL,
    false_alarms INTEGER NOT NULL,
    test INTEGER NOT NULL DEFAULT 0,
    created_ms INTEGER NOT NULL
  );
  CREATE INDEX alert_tuning_rule ON alert_tuning (rule);
  `,
  // 18 – Lot 5e (étape 1) : expériences « avec / sans » tirées au sort. `experiment` : type, heure testée
  // (caféine), graine du tirage, jours prévus, prolongation, statut (« running », « finished », « stopped »),
  // résultat figé (JSON). `experiment_day` : consigne reçue chaque jour et réponse à « Consigne d'hier
  // suivie ? » (1 / 0 / vide), saisie ou déduite des données. Ajout seulement.
  `
  CREATE TABLE experiment (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL,
    hour INTEGER,
    seed INTEGER NOT NULL,
    start_date TEXT NOT NULL,
    planned_days INTEGER NOT NULL,
    extended INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL,
    end_date TEXT,
    result_json TEXT,
    created_ms INTEGER NOT NULL,
    updated_ms INTEGER
  );
  CREATE TABLE experiment_day (
    experiment_id TEXT NOT NULL,
    day TEXT NOT NULL,
    arm TEXT NOT NULL,
    followed INTEGER,
    source TEXT,
    saved_ms INTEGER,
    PRIMARY KEY (experiment_id, day)
  );
  `,
  // 19 – Lot 5e (étape 2) : premier jour de la prolongation (`extended_from`). Les jours entre la fin et la
  // prolongation ne reçoivent pas de consigne après coup. Ajout seulement.
  `
  ALTER TABLE experiment ADD COLUMN extended_from TEXT;
  `,
  // 20 – Chronométrage de la synchro (décembre 2026) : durées des étapes hors types (`steps_json`).
  // Les relevés plus anciens n'en ont pas (null). Ajout seulement.
  `
  ALTER TABLE sync_run ADD COLUMN steps_json TEXT;
  `,
  // 21 – Essais du coach (décembre 2026, comparaison des modèles) : modèle, demande, issue, essais et durée,
  // jamais le texte. Ajout seulement. « IF NOT EXISTS » : voir la migration 22.
  `
  CREATE TABLE IF NOT EXISTS coach_run (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    started_ms INTEGER NOT NULL,
    model TEXT NOT NULL,
    task TEXT NOT NULL,
    result TEXT NOT NULL,
    attempts INTEGER NOT NULL,
    total_ms INTEGER NOT NULL
  );
  `,
  // 22 – Lot 6 (étape 3) : mesures du corps saisies à la main. `kind` : 'body_fat' (masse grasse, %, saisie du
  // journal du matin) ou 'waist' (tour de taille, cm, saisi depuis la carte Composition). Une mesure par jour
  // et par type (la dernière remplace). Ajout seulement.
  // Fusion de décembre 2026 : deux versions de l'app ont porté le numéro 21 (essais du coach, ou mesures du
  // corps). Selon l'APK déjà installé, le téléphone est à 20 ou à 21 avec l'une ou l'autre table : cette
  // migration crée donc les deux tables seulement si elles manquent.
  `
  CREATE TABLE IF NOT EXISTS body_measure (
    kind TEXT NOT NULL,
    date TEXT NOT NULL,
    value REAL NOT NULL,
    origin TEXT NOT NULL,
    saved_ms INTEGER NOT NULL,
    PRIMARY KEY (kind, date)
  );
  CREATE TABLE IF NOT EXISTS coach_run (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    started_ms INTEGER NOT NULL,
    model TEXT NOT NULL,
    task TEXT NOT NULL,
    result TEXT NOT NULL,
    attempts INTEGER NOT NULL,
    total_ms INTEGER NOT NULL
  );
  `,
  // 23 – Lot 6b (étape 1) : « Pas maintenant » sur l'expérience proposée. Ajout seulement.
  `
  CREATE TABLE experiment_skip (
    kind TEXT NOT NULL,
    day TEXT NOT NULL,
    PRIMARY KEY (kind, day)
  );
  `,
  // 24 – Heures de lever choisies : `key` = jour de la semaine (« w0 » dimanche … « w6 ») ou date du réveil.
  `
  CREATE TABLE wake_time (
    key TEXT PRIMARY KEY,
    minutes INTEGER NOT NULL
  );
  `,
  // 25 – Lot 7 (étape 1) : nature corrigée d'une activité (type d'origine conservé, montée et poids du sac
  // facultatifs) et règles « Toujours classer ainsi ». Ajout seulement.
  `
  CREATE TABLE activity_correction (
    session_id TEXT PRIMARY KEY NOT NULL,
    from_type INTEGER NOT NULL,
    type INTEGER NOT NULL,
    elevation_m REAL,
    pack_kg REAL,
    saved_ms INTEGER NOT NULL
  );
  CREATE TABLE activity_rule (
    from_type INTEGER PRIMARY KEY NOT NULL,
    to_type INTEGER NOT NULL,
    since_ms INTEGER NOT NULL
  );
  `,
  // 26 – Lot 7 (étape 2) : séances de la montre Suunto lues dans un fichier FIT, totaux seulement (ni le fichier,
  // ni le tracé GPS). `type` vide : non précisé ; `separate` = 1 : jamais réunie avec le bracelet. Ajout seulement.
  `
  CREATE TABLE watch_session (
    id TEXT PRIMARY KEY NOT NULL,
    start_ms INTEGER NOT NULL,
    end_ms INTEGER NOT NULL,
    type INTEGER,
    distance_m REAL,
    elevation_m REAL,
    avg_hr REAL,
    pack_kg REAL,
    separate INTEGER NOT NULL DEFAULT 0,
    saved_ms INTEGER NOT NULL
  );
  `,
  // 27 – Lot 7 (étape 3) : programmes. `status` : « draft » (questionnaire), « active » (un seul), « stopped »,
  // « finished », « replaced » (réponses modifiées). Réponses, plan accepté et cases cochées en JSON : le plan
  // enregistré est celui que j'ai accepté, jamais recalculé tout seul. Ajout seulement.
  `
  CREATE TABLE program (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL,
    status TEXT NOT NULL,
    answers_json TEXT NOT NULL,
    plan_json TEXT,
    prep_json TEXT,
    created_ms INTEGER NOT NULL,
    started_ms INTEGER,
    ended_ms INTEGER
  );
  `,
  // 28 – Lot 7 (étape 4) : activité rattachée à la main à une séance prévue du programme (`planned_id` nul :
  // « aucune séance prévue »). Sans ligne, Aube choisit. Ajout seulement.
  `
  CREATE TABLE program_link (
    session_id TEXT PRIMARY KEY NOT NULL,
    program_id TEXT NOT NULL,
    planned_id TEXT,
    saved_ms INTEGER NOT NULL
  );
  `,
  // 29 – Lot 7 (étape 5) : séances déplacées à la main (un jour par séance) et décisions sur les ajustements
  // (une par semaine au plus). Ajout seulement.
  `
  CREATE TABLE program_move (
    program_id TEXT NOT NULL,
    planned_id TEXT NOT NULL,
    day TEXT NOT NULL,
    saved_ms INTEGER NOT NULL,
    PRIMARY KEY (program_id, planned_id)
  );
  CREATE TABLE program_adjustment (
    program_id TEXT NOT NULL,
    week TEXT NOT NULL,
    kind TEXT NOT NULL,
    applied INTEGER NOT NULL,
    saved_ms INTEGER NOT NULL,
    PRIMARY KEY (program_id, week)
  );
  `,
  // 30 – Lot 8 (étape 1) : bilans sportifs (mois, trimestre, année) et actions suivies. Ajout seulement.
  `
  CREATE TABLE sport_review (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL,
    period_start TEXT NOT NULL,
    period_end TEXT NOT NULL,
    content_json TEXT NOT NULL,
    created_ms INTEGER NOT NULL,
    read_ms INTEGER
  );
  CREATE TABLE sport_action (
    id TEXT PRIMARY KEY NOT NULL,
    review_id TEXT NOT NULL,
    topic TEXT NOT NULL,
    rule_json TEXT NOT NULL,
    check_json TEXT NOT NULL,
    start_day TEXT NOT NULL,
    end_day TEXT NOT NULL,
    attempt INTEGER NOT NULL,
    outcome_json TEXT,
    checked_by TEXT
  );
  `,
  // 31 – Lot 8 (étape 2) : partie « Sport » du bilan de la semaine (JSON ; vide pour les bilans d'avant).
  `
  ALTER TABLE coach_review ADD COLUMN sport_json TEXT;
  `,
  // Lot 8 : bilan du dimanche écrit par l'app (titre, et remarque dite).
  `
  ALTER TABLE coach_review ADD COLUMN story_json TEXT;
  `,
  // Lot 9 (étape 1) : zone travaillée d'une séance de musculation ou de cross training (`zone` nulle : enregistrée
  // sans répondre). Ajout seulement.
  `
  CREATE TABLE session_zone (
    session_id TEXT PRIMARY KEY NOT NULL,
    day TEXT NOT NULL,
    zone TEXT,
    saved_ms INTEGER NOT NULL
  );
  `,
  // Lot 9 (étape 2) : séance prévue remplacée par une autre activité. Ajout seulement.
  `
  CREATE TABLE program_replacement (
    program_id TEXT NOT NULL,
    planned_id TEXT NOT NULL,
    exercise_type INTEGER NOT NULL,
    intense INTEGER NOT NULL,
    zone TEXT,
    saved_ms INTEGER NOT NULL,
    PRIMARY KEY (program_id, planned_id)
  );
  `,
  // Lot 9 (étape 3) : rééquilibrage choisi après un remplacement (jour ajouté, ou séance d'endurance remplacée).
  `
  ALTER TABLE program_replacement ADD COLUMN rebalance_day TEXT;
  ALTER TABLE program_replacement ADD COLUMN rebalance_target TEXT;
  `,
  // Lot 11 (étape 1) : gêne notée au journal du matin, une ligne par jour et par zone. Ajout seulement.
  `
  CREATE TABLE pain_entry (
    day TEXT NOT NULL,
    zone TEXT NOT NULL,
    level TEXT NOT NULL,
    saved_ms INTEGER NOT NULL,
    PRIMARY KEY (day, zone)
  );
  `,
  // Plusieurs séries par exercice (JSON) ; `load_kg` et `reps` restent la meilleure série. Ajout seulement.
  `
  ALTER TABLE strength_set ADD COLUMN sets_json TEXT;
  `,
  // Lot 12 (étape 1) : séance ajoutée à la semaine d'un programme. Ajout seulement.
  `
  CREATE TABLE program_extra (
    id TEXT PRIMARY KEY NOT NULL,
    program_id TEXT NOT NULL,
    day TEXT NOT NULL,
    exercise_type INTEGER NOT NULL,
    minutes INTEGER NOT NULL,
    intense INTEGER NOT NULL,
    saved_ms INTEGER NOT NULL
  );
  `,
  // Lot 12 (étape 3) : ma réponse du jour à la proposition d'échange. Ajout seulement.
  `
  CREATE TABLE program_swap_answer (
    program_id TEXT NOT NULL,
    day TEXT NOT NULL,
    swapped INTEGER NOT NULL,
    saved_ms INTEGER NOT NULL,
    PRIMARY KEY (program_id, day)
  );
  `,
];

/** Évolutions du schéma, exportées pour les tests de migration (base SQLite en mémoire). */
export const SCHEMA_MIGRATIONS: readonly string[] = MIGRATIONS;

// Base occupée (« database is locked ») : la synchro du lancement et la tâche de fond
// peuvent écrire en même temps. Deux protections :
// 1. une file d'attente : dans l'app, les écritures passent une par une (`runExclusive`) ;
// 2. un délai de patience SQLite (`busy_timeout`) sur chaque connexion : si une autre
//    connexion écrit (tâche de fond lancée dans un moteur séparé), on attend au lieu d'échouer.
const BUSY_TIMEOUT = `PRAGMA busy_timeout = ${Math.round(SETTINGS.database.busyTimeoutMs)};`;

/** Transaction exclusive (nouvelle connexion) avec le délai de patience réglé dessus. */
async function exclusiveTransaction(
  db: SQLite.SQLiteDatabase,
  task: (tx: SQLite.SQLiteDatabase) => Promise<void>,
): Promise<void> {
  await db.withExclusiveTransactionAsync(async (tx) => {
    await tx.execAsync(BUSY_TIMEOUT);
    await task(tx);
  });
}

async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  for (let version = current; version < MIGRATIONS.length; version++) {
    await exclusiveTransaction(db, async (tx) => {
      await tx.execAsync(MIGRATIONS[version]);
      await tx.execAsync(`PRAGMA user_version = ${version + 1}`);
    });
  }
}

let opening: Promise<SQLite.SQLiteDatabase> | null = null;

/** Ouvre la base (une seule fois) et applique les évolutions du schéma. */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!opening) {
    opening = (async () => {
      const db = await SQLite.openDatabaseAsync('biohacking.db');
      await db.execAsync(BUSY_TIMEOUT);
      await db.execAsync('PRAGMA journal_mode = WAL;');
      await migrate(db);
      return db;
    })();
    opening.catch(() => {
      opening = null;
    });
  }
  return opening;
}

/**
 * Priorité d'une écriture dans la file d'attente :
 * - `user` (par défaut) : ce que tu saisis (journal, réglages, séries…) ;
 * - `background` : les gros paquets de la synchro Health Connect.
 * Une écriture `user` passe devant les écritures `background` qui attendent encore,
 * sans jamais interrompre celle qui est en cours.
 */
export type WritePriority = 'user' | 'background';

const waiting: Record<WritePriority, (() => Promise<void>)[]> = { user: [], background: [] };
let writing = false;

/** Lance l'écriture suivante (priorité `user` d'abord), quand la précédente est terminée. */
function next(): void {
  if (writing) return;
  const job = waiting.user.shift() ?? waiting.background.shift();
  if (!job) return;
  writing = true;
  Promise.resolve()
    .then(job)
    .finally(() => {
      writing = false;
      next();
    });
}

/**
 * File d'attente des écritures : deux écritures ne se chevauchent jamais. `task` démarre
 * après la fin de l'écriture en cours (réussie ou non), devant les écritures `background`
 * qui attendent si sa priorité est `user`.
 */
export function runExclusive<T>(task: () => Promise<T>, priority: WritePriority = 'user'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    waiting[priority].push(() => task().then(resolve, reject));
    next();
  });
}

/**
 * Saisie à enregistrer : en cas d'échec passager (base occupée…), un seul nouvel essai après
 * `delayMs`. Si le second essai échoue aussi, son erreur est renvoyée.
 */
export async function retryOnce<T>(task: () => Promise<T>, delayMs: number): Promise<T> {
  try {
    return await task();
  } catch {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return task();
  }
}

/** Écritures groupées en une transaction, à leur tour dans la file d'attente. */
export async function writeTransaction(
  task: (tx: SQLite.SQLiteDatabase) => Promise<void>,
  priority: WritePriority = 'user',
): Promise<void> {
  const db = await getDb();
  await runExclusive(() => exclusiveTransaction(db, task), priority);
}

/** Une seule requête d'écriture (UPDATE, DELETE…), à son tour dans la file d'attente. */
export async function writeSql(sql: string, ...params: (string | number | null)[]): Promise<void> {
  const db = await getDb();
  await runExclusive(() => db.runAsync(sql, ...params));
}
