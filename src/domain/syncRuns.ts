// Mesure de la synchro (lot 5b, étape 1) : durées et comptages de chaque synchro, jamais de valeurs.
// Calcul pur : l'horloge est fournie, ce qui rend le relevé testable sur des données fictives.
// Les relevés servent à comparer la synchro « avant / après » les optimisations (Contrôle des données).

/** Origine du lancement : ouverture de l'app (ou retour depuis Zepp), tâche de fond, ou bouton. */
/** Origine d'une synchro ; « diagnostic » : lecture lancée depuis Contrôle des données (décembre 2026). */
export type SyncOrigin = 'launch' | 'background' | 'button' | 'diagnostic';

/** Relevé d'un type de données pendant une synchro. */
export type SyncTypeMetric = {
  type: string;
  /** 'ok' : lu ; 'denied' : permission refusée ; 'error' : lecture impossible. */
  state: 'ok' | 'denied' | 'error';
  durationMs: number;
  /** Appels à Health Connect (une page lue = un appel). */
  calls: number;
  /** Enregistrements lus dans Health Connect. */
  read: number;
  /** Lignes écrites dans la base (y compris les lignes déjà connues, réécrites à l'identique). */
  written: number;
  /** Lignes nouvelles : écart du nombre de lignes de la table avant / après. */
  inserted: number;
};

/**
 * Étapes de la synchro hors lecture des types (décembre 2026, chronométrage) : accès à Health Connect,
 * relectures de l'accueil, moteurs et rappels de fin, notification du matin.
 */
export const SYNC_STEPS = [
  'access',
  'home-reload',
  'alerts',
  'strength-reminder',
  'effort-reminder',
  'effort-reached',
  'screen-time',
  'period-reminder',
  'experiments',
  'final-reload',
  'morning-notification',
] as const;
export type SyncStep = (typeof SYNC_STEPS)[number];

/** Durée d'une étape (cumulée si elle a lieu plusieurs fois). */
export type SyncStepMetric = { step: SyncStep; durationMs: number };

/** Relevé d'une synchro complète. */
export type SyncRun = {
  startedMs: number;
  origin: SyncOrigin;
  /** Autres lancements qui ont rejoint cette synchro (par exemple une ouverture pendant la tâche de fond). */
  joined: SyncOrigin[];
  /** Du début de la synchro à la fin de tout ce qu'elle déclenche (alertes, accueil, notification). */
  totalMs: number;
  /** Du début de la synchro à l'accueil à jour ; null sans accueil (tâche de fond, bouton du contrôle). */
  homeReadyMs: number | null;
  /** Appels d'accès à Health Connect (disponibilité, mise en route, lecture des autorisations). */
  accessCalls: number;
  /** Calcul des nuits : nombre de calculs, temps de lecture en base et temps de calcul (cumulés). */
  nightsRuns: number;
  nightsReadMs: number;
  nightsComputeMs: number;
  types: SyncTypeMetric[];
  /** Étapes chronométrées hors types (absentes des relevés d'avant décembre 2026). */
  steps?: SyncStepMetric[];
};

export type SyncRunTotals = {
  /** Appels à Health Connect, accès compris. */
  calls: number;
  read: number;
  written: number;
  inserted: number;
  /** Temps passé à lire et écrire les types (somme des durées par type). */
  typesMs: number;
  nightsMs: number;
  /** Somme des étapes chronométrées hors types. */
  stepsMs: number;
  /**
   * Temps non attribué : total moins types et étapes ; null pour un relevé sans étapes. Le calcul des
   * nuits n'est pas retiré : il a lieu pendant les relectures, déjà comptées dans les étapes.
   */
  otherMs: number | null;
};

export function runTotals(run: SyncRun): SyncRunTotals {
  const sum = (pick: (t: SyncTypeMetric) => number) => run.types.reduce((acc, t) => acc + pick(t), 0);
  return {
    calls: run.accessCalls + sum((t) => t.calls),
    read: sum((t) => t.read),
    written: sum((t) => t.written),
    inserted: sum((t) => t.inserted),
    typesMs: sum((t) => t.durationMs),
    nightsMs: run.nightsReadMs + run.nightsComputeMs,
    stepsMs: (run.steps ?? []).reduce((acc, s) => acc + s.durationMs, 0),
    otherMs: run.steps
      ? Math.max(0, run.totalMs - sum((t) => t.durationMs) - run.steps.reduce((acc, s) => acc + s.durationMs, 0))
      : null,
  };
}

/** Les `kept` synchros les plus récentes, de la plus récente à la plus ancienne. */
export function latestRuns(runs: readonly SyncRun[], kept: number): SyncRun[] {
  return [...runs].sort((a, b) => b.startedMs - a.startedMs).slice(0, Math.max(0, kept));
}

/** Relevé en cours : chaque étape de la synchro y ajoute ses comptages. */
export type SyncRecorder = {
  readonly origin: SyncOrigin;
  readonly startedMs: number;
  /** Une demande d'une autre origine rejoint la synchro en cours. */
  join(origin: SyncOrigin): void;
  /** Début de la lecture d'un type : les appels et lectures suivants lui sont comptés. */
  beginType(type: string): void;
  /** Un appel à Health Connect : compté au type en cours, sinon aux appels d'accès. */
  countCall(): void;
  countAccessCall(): void;
  addRead(n: number): void;
  addWritten(n: number): void;
  /** Fin de la lecture du type en cours. */
  endType(state: SyncTypeMetric['state'], inserted: number): void;
  addNights(readMs: number, computeMs: number): void;
  /** Durée d'une étape hors types (ajoutée à la précédente si l'étape revient). */
  addStep(step: SyncStep, durationMs: number): void;
  /** L'accueil affiche les données de cette synchro (seul le premier appel compte). */
  markHomeReady(): void;
  /** Clôt le relevé ; les appels suivants sont sans effet. */
  finish(): SyncRun;
  readonly finished: boolean;
};

export function createSyncRecorder(origin: SyncOrigin, clock: () => number = Date.now): SyncRecorder {
  const startedMs = clock();
  const types: SyncTypeMetric[] = [];
  let current: (SyncTypeMetric & { startMs: number }) | null = null;
  let accessCalls = 0;
  let nightsRuns = 0;
  let nightsReadMs = 0;
  let nightsComputeMs = 0;
  let homeReadyMs: number | null = null;
  let done: SyncRun | null = null;
  const steps: SyncStepMetric[] = [];
  const joined: SyncOrigin[] = [];

  const closeCurrent = (state: SyncTypeMetric['state'], inserted: number) => {
    if (!current) return;
    const { startMs, ...metric } = current;
    types.push({ ...metric, state, inserted: Math.max(0, Math.round(inserted)), durationMs: Math.max(0, clock() - startMs) });
    current = null;
  };

  return {
    origin,
    startedMs,
    get finished() {
      return done !== null;
    },
    join(other) {
      if (!done && other !== origin && !joined.includes(other)) joined.push(other);
    },
    beginType(type) {
      if (done) return;
      closeCurrent('error', 0); // type précédent jamais terminé
      current = { type, state: 'ok', durationMs: 0, calls: 0, read: 0, written: 0, inserted: 0, startMs: clock() };
    },
    countCall() {
      if (done) return;
      if (current) current.calls += 1;
      else accessCalls += 1;
    },
    countAccessCall() {
      if (!done) accessCalls += 1;
    },
    addRead(n) {
      if (!done && current) current.read += n;
    },
    addWritten(n) {
      if (!done && current) current.written += n;
    },
    endType(state, inserted) {
      if (!done) closeCurrent(state, inserted);
    },
    addNights(readMs, computeMs) {
      if (done) return;
      nightsRuns += 1;
      nightsReadMs += Math.max(0, readMs);
      nightsComputeMs += Math.max(0, computeMs);
    },
    addStep(step, durationMs) {
      if (done) return;
      const ms = Math.max(0, durationMs);
      const known = steps.find((s) => s.step === step);
      if (known) known.durationMs += ms;
      else steps.push({ step, durationMs: ms });
    },
    markHomeReady() {
      if (!done && homeReadyMs === null) homeReadyMs = Math.max(0, clock() - startedMs);
    },
    finish() {
      if (done) return done;
      closeCurrent('error', 0);
      done = {
        startedMs,
        origin,
        joined,
        totalMs: Math.max(0, clock() - startedMs),
        homeReadyMs,
        accessCalls,
        nightsRuns,
        nightsReadMs,
        nightsComputeMs,
        types,
        steps,
      };
      return done;
    },
  };
}
