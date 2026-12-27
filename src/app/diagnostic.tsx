// Écran de diagnostic (accessible depuis l'accueil et les réglages) :
// inventaire des données Health Connect (30 derniers jours) et synchronisation
// vers la base locale. Des comptages ; seule exception, les points de charge par séance (carte
// « Charge : séances des 28 derniers jours »), jamais les valeurs de fréquence cardiaque elles-mêmes.
// Interface volontairement simple.

import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Button, Pressable, StyleSheet, View } from 'react-native';

import { AppText as Text } from '@/components/AppText';
import { BackHeader, Screen } from '@/components/Screen';
import { colors, fonts } from '@/components/theme';

import { formatDuration } from '@/components/format';
import { useHealthData } from '@/components/useHealthData';
import { useSportRecovery } from '@/components/useSportRecovery';
import { SPORT_RECOVERY } from '@/domain/texts/sportRecovery';
import { countRows, loadExerciseMerges, loadExercises, loadNights } from '@/db/healthData';
import { loadEffortLoadView, loadSessionChecks, type EffortLoadView } from '@/db/loadData';
import { loadRatedAlerts } from '@/db/alerts';
import { feedbackByRule, type FeedbackCount } from '@/domain/alertFeedback';
import { loadTuningDecisions, setForcedTuningRule } from '@/db/alertTuning';
import { currentLevels, TUNABLE_RULES, type TunableRule, type TuningLevels } from '@/domain/alertTuning';
import { activeRunStartedMs, beginSyncRun, endSyncRun, loadSyncRuns, syncRunSaveError } from '@/db/syncRuns';
import { exerciseTypeLabel } from '@/domain/exerciseTypes';
import { EFFORT_LOAD, LOAD_CHECK } from '@/domain/texts/sport';
import {
  joinedNights,
  nightsWithDiscarded,
  sessionTypeCounts,
  summarizeNights,
  totalOf,
  type NightsSummary,
  type SessionTypeCount,
} from '@/domain/diagnostic';
import { loadYesterdayProteinMeals } from '@/db/nutritionData';
import { getUserSettings } from '@/db/appSettings';
import { addDays, dayKey } from '@/domain/dates';
import type { ProteinMeals } from '@/domain/proteinMeals';
import type { SessionCheck, SessionMerge } from '@/domain/load';
import type { NightValue } from '@/domain/nightly';
import { SETTINGS } from '@/domain/settings';
import { runTotals, type SyncRun } from '@/domain/syncRuns';
import {
  ALERT_FEEDBACK,
  ALERT_TUNING,
  ALERT_TUNING_TEST,
  ANALYSES,
  HISTORY,
  QUALITY,
  SOURCES,
  SYNC_RUNS,
  COACH_RUNS,
  FOLDED_LIST,
  WRITE_ERRORS,
} from '@/domain/texts/reglages';
import { loadLastWriteError } from '@/db/writeErrors';
import { loadUnknownQuestions } from '@/db/coachMessages';
import { UNKNOWN_QUESTIONS } from '@/domain/texts/freeQuestions';
import { loadCoachRuns } from '@/db/coachRuns';
import { summarizeCoachRuns, type CoachRunSummary } from '@/domain/coachRuns';
import type { WriteError } from '@/domain/writeErrors';
import { loadLatestAnalysisRun } from '@/db/analyses';
import { loadExperimentData } from '@/db/experimentData';
import { loadExperiments } from '@/db/experiments';
import { experimentProgress, experimentResult, type Experiment, type ExperimentResult, type Progress } from '@/domain/experiments';
import { runningExperiment } from '@/domain/experimentView';
import { EXPERIMENT_CHECK, EXPERIMENTS } from '@/domain/texts/experiments';
import { EFFORT_TARGET_CHECK, effortTargetCheckLines } from '@/domain/texts/effortTarget';
import { cityById, daylightOn, utcOffsetMinutes } from '@/domain/daylight';
import { DAYLIGHT_CHECK } from '@/domain/texts/daylight';
import { weighingCheckLines } from '@/domain/texts/bodyMeasures';
import { loadBodyExtras, type BodyExtras } from '@/db/sportData';
import { PROTEIN_MEALS_CHECK, proteinMealsCheckLines } from '@/domain/texts/proteinMeals';
import { SLEEP_PREP_CHECK, sleepPrepCheckLines } from '@/domain/texts/sleepPrep';
import type { AnalysisResult } from '@/domain/analyses';
import {
  askReadPermissions,
  backfillHistory,
  type HistoryProgress,
  type HistoryResult,
  getGrantedReadTypes,
  getStatus,
  openSettings,
  originLabel,
  readInventory,
  syncHealthConnect,
  SYNC_TYPES,
  type SyncTypeReport,
  type TypeInventory,
} from '@/sources/healthConnect';

type SyncState =
  | { kind: 'idle' }
  | { kind: 'running' }
  | { kind: 'error'; message: string }
  | {
      kind: 'done';
      at: Date;
      reports: SyncTypeReport[];
      rows: Record<string, number>;
      nights: NightsSummary;
    };

/** Synchronise puis calcule les nuits des 90 derniers jours (comptages uniquement). */
async function runSync(): Promise<SyncState> {
  const { recorder, owner } = beginSyncRun('diagnostic');
  try {
    const reports = await syncHealthConnect();
    // Nuits des 90 derniers jours, tirées du calcul partagé (lot 5b : plus de calcul à part ici).
    const since = Date.now() - 90 * 24 * 60 * 60 * 1000;
    const nights = summarizeNights((await loadNights()).filter((n) => n.sleep.end >= since));
    return { kind: 'done', at: new Date(), reports, rows: await countRows(), nights };
  } catch (e) {
    return { kind: 'error', message: e instanceof Error ? e.message : String(e) };
  } finally {
    if (owner) await endSyncRun(recorder);
  }
}

const DAYS = 30;

type ScreenState =
  | { kind: 'loading' }
  | { kind: 'unavailable' }
  | { kind: 'update-required' }
  | { kind: 'no-permission' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; inventory: TypeInventory[]; readAt: Date };

function formatDate(d: Date): string {
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Lit Health Connect et renvoie l'état à afficher. */
async function fetchScreenState(): Promise<ScreenState> {
  try {
    const status = await getStatus();
    if (status !== 'available') return { kind: status };
    const granted = await getGrantedReadTypes();
    if (!SYNC_TYPES.some(({ type }) => granted.has(type))) return { kind: 'no-permission' };
    const inventory = await readInventory(DAYS);
    return { kind: 'ready', inventory, readAt: new Date() };
  } catch (e) {
    return { kind: 'error', message: e instanceof Error ? e.message : String(e) };
  }
}

export default function InventoryScreen() {
  const router = useRouter();
  const [state, setState] = useState<ScreenState>({ kind: 'loading' });
  const [sync, setSync] = useState<SyncState>({ kind: 'idle' });

  const startSync = useCallback(async () => {
    setSync({ kind: 'running' });
    setSync(await runSync());
  }, []);

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    setState(await fetchScreenState());
  }, []);

  const requestAccess = useCallback(async () => {
    try {
      await askReadPermissions();
    } catch (e) {
      setState({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
      return;
    }
    await load();
  }, [load]);

  useEffect(() => {
    fetchScreenState().then(setState);
  }, []);

  // Dernières synchros mesurées (lot 5b) : relues après chaque synchro (bouton ou accueil).
  const { nights, syncing, reload } = useHealthData();
  const [runs, setRuns] = useState<SyncRun[] | null>(null);
  useEffect(() => {
    if (syncing) return;
    loadSyncRuns()
      .then(setRuns)
      .catch(() => setRuns(null));
  }, [sync, syncing]);

  // Séances par type (base locale, 90 jours) : relu après chaque synchro.
  const [types, setTypes] = useState<SessionTypeCount[] | null>(null);
  useEffect(() => {
    loadExercises(Date.now() - 90 * 24 * 60 * 60 * 1000)
      .then((s) => setTypes(sessionTypeCounts(s)))
      .catch(() => setTypes(null));
  }, [sync]);

  // Qualité des données (lot 5b) : fusions de séances (90 jours).
  const [merges, setMerges] = useState<SessionMerge[] | null>(null);
  useEffect(() => {
    loadExerciseMerges(Date.now() - 90 * 24 * 60 * 60 * 1000)
      .then(setMerges)
      .catch(() => setMerges(null));
  }, [sync]);

  // Avis sur les alertes par type (lot 5c, étape 1) : comptages des 60 derniers jours.
  const [feedback, setFeedback] = useState<FeedbackCount[] | null | undefined>(undefined);
  useEffect(() => {
    const today = dayKey(new Date());
    loadRatedAlerts(addDays(today, -(SETTINGS.alertTuning.windowDays - 1)))
      .then((rows) => setFeedback(feedbackByRule(rows, today)))
      .catch(() => setFeedback(null));
  }, [sync]);

  // Moteur statistique (lot 5b, étape 4) : analyses du jour (les découvertes ont leur écran depuis le lot 5c).
  const [analyses, setAnalyses] = useState<{ day: string; computedMs: number; results: AnalysisResult[] } | null | undefined>(undefined);
  useEffect(() => {
    if (syncing) return;
    loadLatestAnalysisRun()
      .then(setAnalyses)
      .catch(() => setAnalyses(null));
  }, [sync, syncing]);

  // Lot 5d : charge cardiaque et charge perçue (vérification, avant / après).
  const [effortLoad, setEffortLoad] = useState<EffortLoadView | null | undefined>(undefined);
  useEffect(() => {
    const now = new Date();
    loadEffortLoadView(nights, dayKey(now), now)
      .then(setEffortLoad)
      .catch(() => setEffortLoad(undefined));
  }, [nights, sync]);

  // Séances des 28 derniers jours et ce que le calcul de charge en fait (relu après chaque synchro).
  const [checks, setChecks] = useState<SessionCheck[] | null | undefined>(undefined);
  useEffect(() => {
    loadSessionChecks(nights, new Date())
      .then(setChecks)
      .catch(() => setChecks(undefined));
  }, [nights, sync]);

  return (
    <Screen bottomInset>
      <BackHeader title={SOURCES.dataCheck} onBack={() => router.back()} />
      <Text style={styles.subtitle}>Données reçues sur les {DAYS} derniers jours</Text>
      {state.kind === 'loading' && <ActivityIndicator size="large" color={colors.text} style={styles.block} />}

      {state.kind === 'unavailable' && (
        <Message text="Health Connect n'est pas disponible sur ce téléphone. Il est intégré à Android 14 et plus récent." />
      )}

      {state.kind === 'update-required' && (
        <Message text="Health Connect doit être mis à jour (Play Store), puis relance l'app." />
      )}

      {state.kind === 'no-permission' && (
        <View style={styles.block}>
          <Message text="L'app n'a pas encore le droit de lire tes données Health Connect. Elle demande uniquement la lecture, jamais l'écriture." />
          <Button title="Autoriser la lecture" onPress={requestAccess} />
          <View style={styles.spacer} />
          <Button title="Ouvrir les réglages Health Connect" onPress={openSettings} />
        </View>
      )}

      {state.kind === 'error' && (
        <View style={styles.block}>
          <Message text={`La lecture a échoué : ${state.message}`} />
          <Button title="Réessayer" onPress={load} />
        </View>
      )}

      {state.kind === 'ready' && (
        <View style={styles.block}>
          <SyncSection state={sync} onSync={startSync} />
          <SyncRunsSection runs={runs} />
          <WriteErrorSection />
          <CoachRunsSection />
          <UnknownQuestionsSection />
          <HistorySection onDone={reload} />
          <SessionTypesSection types={types} />
          <LoadCheckSection checks={checks} />
          <EffortLoadSection view={effortLoad} />
          <QualitySection nights={nights} merges={merges} checks={checks} today={dayKey(state.readAt)} />
          <AlertFeedbackSection counts={feedback} />
          {__DEV__ && <AlertTuningTestSection />}
          <AnalysesSection run={analyses} />
          <SportRecoverySection />
          <ExperimentsSection />
          <EffortTargetSection />
          <SleepPrepSection />
          <ProteinMealsSection />
      <WeighingsSection />
      <DaylightSection />
          <Text style={styles.section}>Inventaire</Text>
          <Text style={styles.meta}>Lu le {formatDate(state.readAt)}</Text>
          <Button title="Actualiser" onPress={load} />
          <View style={styles.spacer} />
          {state.inventory.some((t) => t.state === 'denied') && (
            <>
              <Button title="Autoriser les types manquants" onPress={requestAccess} />
              <View style={styles.spacer} />
            </>
          )}
          {state.inventory.every((t) => t.origins.length === 0) && (
            <Message text="Aucune donnée trouvée. Vérifie que l'app Zepp est bien connectée à Health Connect et a synchronisé." />
          )}
          {state.inventory.map((item) => (
            <TypeCard key={item.type} item={item} />
          ))}
        </View>
      )}
    </Screen>
  );
}

function Message({ text }: { text: string }) {
  return <Text style={styles.message}>{text}</Text>;
}

function TypeCard({ item }: { item: TypeInventory }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{item.label}</Text>
      {item.state === 'denied' && <Text style={styles.warning}>Permission refusée</Text>}
      {item.state === 'not-requested' && (
        <Text style={styles.muted}>Non demandé (inutile au lot 1)</Text>
      )}
      {item.state === 'error' && (
        <Text style={styles.warning}>Lecture impossible : {item.errorMessage}</Text>
      )}
      {item.state === 'ok' && item.origins.length === 0 && (
        <Text style={styles.muted}>Aucune donnée</Text>
      )}
      {item.origins.map((o) => (
        <View key={o.origin} style={styles.origin}>
          <Text style={styles.originName}>{originLabel(o.origin)}</Text>
          {originLabel(o.origin) !== o.origin && <Text style={styles.muted}>{o.origin}</Text>}
          <Text>{o.count} enregistrement(s)</Text>
          <Text style={styles.muted}>
            du {formatDate(o.first)} au {formatDate(o.last)}
          </Text>
        </View>
      ))}
    </View>
  );
}

const TABLE_LABELS: Record<string, string> = {
  hc_sleep: 'Séances de sommeil',
  hc_hrv: 'Mesures HRV',
  hc_resting_hr: 'Mesures FC au repos',
  hc_heart_rate: 'Mesures FC (sommeil et séances)',
  hc_steps: 'Enregistrements de pas',
  weight: 'Pesées',
  hc_exercise: "Séances d'exercice",
  hc_nutrition: 'Repas',
  strength_set: 'Séries de musculation saisies',
};

/**
 * Charge : activités des 28 derniers jours, avec leurs points (mesurés ou estimés), ou pourquoi elles
 * n'en ont pas. Seules les séances sont listées ; les activités courtes, nombreuses, sont résumées.
 */
/** Charge cardiaque et charge perçue (lot 5d, étape 4) : comptages, lien, facteur, avant / après. */
function EffortLoadSection({ view }: { view: EffortLoadView | null | undefined }) {
  if (view === undefined) return null;
  const min = SETTINGS.evidence.effortLoad.minCorrelation;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{EFFORT_LOAD.title}</Text>
      <Text style={styles.muted}>{EFFORT_LOAD.help}</Text>
      {view === null ? (
        <Text style={styles.block}>{EFFORT_LOAD.profileMissing}</Text>
      ) : view.check.sessions < view.check.required ? (
        <Text style={styles.block}>{EFFORT_LOAD.waiting(view.check.sessions, view.check.required)}</Text>
      ) : (
        <>
          <Text>{EFFORT_LOAD.link(view.check.correlation)}</Text>
          {view.check.factor !== null && <Text>{EFFORT_LOAD.factor(view.check.factor)}</Text>}
          <Text>{view.check.active ? EFFORT_LOAD.active : EFFORT_LOAD.inactive(min)}</Text>
          {view.comparison && <Text>{EFFORT_LOAD.comparison(view.comparison.without, view.comparison.with)}</Text>}
        </>
      )}
    </View>
  );
}

function LoadCheckSection({ checks }: { checks: SessionCheck[] | null | undefined }) {
  if (checks === undefined) return null;
  const listed = checks?.filter((c) => c.isSession) ?? [];
  const short = (checks?.length ?? 0) - listed.length;
  const count = (r: SessionCheck['reason'], estimated = false) =>
    checks?.filter((c) => c.reason === r && c.estimated === estimated).length ?? 0;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{LOAD_CHECK.title}</Text>
      <Text style={styles.muted}>{LOAD_CHECK.help}</Text>
      {checks === null && <Text style={styles.block}>{LOAD_CHECK.profileMissing}</Text>}
      {checks !== null && checks.length === 0 && <Text style={styles.block}>{LOAD_CHECK.none}</Text>}
      {checks !== null && checks.length > 0 && (
        <>
          <Text style={styles.block}>
            {LOAD_CHECK.summary(count(null), count(null, true), count('no-heart-rate'), count('no-resting-hr'))}
          </Text>
          <FoldedList
            items={newestFirst(listed, (c) => c.start)}
            render={(c) => (
            <View key={c.id} style={styles.origin}>
              <Text style={styles.originName}>
                {new Date(c.start).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })} ·{' '}
                {exerciseTypeLabel(c.exerciseType)} · {formatDuration(Math.round(c.durationMinutes))}
              </Text>
              <Text style={styles.muted}>
                {LOAD_CHECK.coverage(Math.round(c.coverage * 100), c.samples)} ·{' '}
                {c.reason === null
                  ? c.estimated
                    ? LOAD_CHECK.estimatedPoints(Math.round(c.trimp ?? 0))
                    : LOAD_CHECK.points(Math.round(c.trimp ?? 0))
                  : LOAD_CHECK.rejected[c.reason]}
              </Text>
            </View>
            )}
          />
          {short > 0 && <Text style={[styles.muted, styles.block]}>{LOAD_CHECK.shortHidden(short)}</Text>}
        </>
      )}
    </View>
  );
}

/**
 * Liste repliée : les `SETTINGS.display.diagnosticListShown` premiers éléments (les plus récents),
 * les autres derrière un bouton. Les éléments arrivent déjà du plus récent au plus ancien.
 */
function FoldedList<T>({ items, render }: { items: readonly T[]; render: (item: T) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const shown = Math.max(1, Math.round(SETTINGS.display.diagnosticListShown));
  const hidden = items.length - shown;
  return (
    <>
      {(open || hidden <= 0 ? items : items.slice(0, shown)).map(render)}
      {hidden > 0 && (
        <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }}>
          <Text style={styles.fold}>{open ? FOLDED_LIST.less : FOLDED_LIST.more(hidden)}</Text>
        </Pressable>
      )}
    </>
  );
}

/** Du plus récent au plus ancien, d'après une clé de date triable (« AAAA-MM-JJ » ou nombre). */
function newestFirst<T>(items: readonly T[], key: (item: T) => string | number): T[] {
  return [...items].sort((a, b) => (key(a) < key(b) ? 1 : key(a) > key(b) ? -1 : 0));
}

const shortDate = (key: string) =>
  new Date(`${key}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });

/** Cartes « qualité des données » (lot 5b) : dates et comptages seulement, jamais de valeurs. */
function QualitySection({
  nights,
  merges,
  checks,
  today,
}: {
  /** Jour de la lecture de l'écran (pas d'horloge pendant l'affichage). */
  today: string;
  nights: NightValue[];
  merges: SessionMerge[] | null;
  checks: SessionCheck[] | null | undefined;
}) {
  const since = addDays(today, -90);
  const recent = nights.filter((n) => n.date >= since);
  const joined = joinedNights(recent);
  const discarded = nightsWithDiscarded(recent);
  const estimated = (checks ?? []).filter((c) => c.estimated);
  return (
    <>
      {merges !== null && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{QUALITY.mergedTitle}</Text>
          <Text style={styles.muted}>{QUALITY.mergedHelp}</Text>
          {merges.length === 0 && <Text style={styles.block}>{QUALITY.mergedNone}</Text>}
          <FoldedList
            items={newestFirst(merges, (m) => m.date)}
            render={(m) => <Text key={m.id}>{QUALITY.merged(shortDate(m.date), m.count)}</Text>}
          />
        </View>
      )}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{QUALITY.joinedTitle}</Text>
        <Text style={styles.muted}>{QUALITY.joinedHelp}</Text>
        {joined.length === 0 && <Text style={styles.block}>{QUALITY.joinedNone}</Text>}
        <FoldedList
          items={newestFirst(joined, (n) => n.date)}
          render={(n) => <Text key={n.date}>{QUALITY.joined(shortDate(n.date), n.parts)}</Text>}
        />
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{QUALITY.discardedTitle}</Text>
        <Text style={styles.muted}>{QUALITY.discardedHelp}</Text>
        {discarded.length === 0 ? (
          <Text style={styles.block}>{QUALITY.discardedNone}</Text>
        ) : (
          <Text style={styles.block}>{QUALITY.discardedTotal(totalOf(discarded, (d) => d.hrv + d.restingHr))}</Text>
        )}
        <FoldedList
          items={newestFirst(discarded, (d) => d.date)}
          render={(d) => <Text key={d.date}>{QUALITY.discarded(shortDate(d.date), d.hrv, d.restingHr)}</Text>}
        />
      </View>
      {checks !== undefined && checks !== null && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{QUALITY.estimatedTitle}</Text>
          <Text style={styles.muted}>{QUALITY.estimatedHelp}</Text>
          {estimated.length === 0 && <Text style={styles.block}>{QUALITY.estimatedNone}</Text>}
          <FoldedList
            items={newestFirst(estimated, (c) => c.start)}
            render={(c) => (
              <Text key={c.id}>
                {QUALITY.estimated(shortDate(c.date), exerciseTypeLabel(c.exerciseType), formatDuration(Math.round(c.durationMinutes)))}
              </Text>
            )}
          />
        </View>
      )}
    </>
  );
}


/** Analyses en préparation (lot 5b) : une ligne par analyse (statut, jours, estimation, fourchette, certitude). */
function AnalysesSection({ run }: { run: { day: string; computedMs: number; results: AnalysisResult[] } | null | undefined }) {
  if (run === undefined) return null;
  const at = run ? new Date(run.computedMs) : null;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{ANALYSES.title}</Text>
      <Text style={styles.muted}>{ANALYSES.help}</Text>
      {!run || !at ? (
        <Text style={styles.block}>{ANALYSES.none}</Text>
      ) : (
        <>
          <Text style={styles.meta}>
            {ANALYSES.computedAt(at.toLocaleDateString('fr-FR'), at.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }))}
          </Text>
          {run.results.map((r) => (
            <View key={r.id} style={styles.origin}>
              <Text style={styles.originName}>
                {ANALYSES.names[r.id] ?? r.id} ({r.sheet})
              </Text>
              <Text style={styles.muted}>
                {r.blocked === 'profile'
                  ? ANALYSES.blockedProfile
                  : r.blocked === 'load'
                    ? ANALYSES.blockedLoad
                    : r.blocked === 'range'
                      ? ANALYSES.blockedRange
                    : r.status === 'computed'
                      ? ANALYSES.computed(r.days)
                      : r.missing
                        ? ANALYSES.missing(r.missing.kind, r.missing.have, r.missing.need)
                        : ANALYSES.waiting(r.days, r.required)}
              </Text>
              {r.unexpected && <Text style={styles.warning}>{ANALYSES.unexpected}</Text>}
              {r.estimates.map((e) => (
                <View key={e.key}>
                  <Text>{ANALYSES.estimate(e.key, e.estimate, e.low, e.high, e.certainty)}</Text>
                  {e.before !== undefined && (
                    <Text style={styles.muted}>
                      {ANALYSES.adjusted(e.key, e.before, (e.others ?? []).map((h) => ANALYSES.habits[h]))}
                    </Text>
                  )}
                </View>
              ))}
              {r.linked?.map((p) => (
                <Text key={p.habits.join()} style={styles.warning}>
                  {ANALYSES.linked(ANALYSES.habits[p.habits[0]], ANALYSES.habits[p.habits[1]], p.share)}
                </Text>
              ))}
            </View>
          ))}
        </>
      )}
    </View>
  );
}

/** Récupération par sport (lot 6b) : séances, puis écart et nombre de nuits pour J+1 à J+3. */
function SportRecoverySection() {
  const { ready, waiting } = useSportRecovery();
  const sports = [...ready, ...waiting];
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{SPORT_RECOVERY.check.title}</Text>
      <Text style={styles.muted}>{SPORT_RECOVERY.check.help}</Text>
      {sports.length === 0 ? (
        <Text style={styles.block}>{SPORT_RECOVERY.check.none}</Text>
      ) : (
        sports.map((s) => (
          <Text key={s.sport} style={styles.block}>
            {SPORT_RECOVERY.check.line(s)}
          </Text>
        ))
      )}
    </View>
  );
}

/**
 * Cible d'effort du jour (lot 5e, étape 3) : charge habituelle, score et coefficients, plafond, cible et
 * charge déjà faite ; ou la raison de l'absence de cible. Même calcul que l'accueil (jamais enregistré).
 */
function EffortTargetSection() {
  const { effortTarget } = useHealthData();
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{EFFORT_TARGET_CHECK.title}</Text>
      {effortTargetCheckLines(effortTarget).map((line) => (
        <Text key={line} style={styles.block}>
          {line}
        </Text>
      ))}
    </View>
  );
}

/** Nuit (lot 6, étape 1) : dette nuit par nuit, heure de réveil prévue, coucher habituel, rattrapage, heure conseillée. */
function SleepPrepSection() {
  const { sleepPrep } = useHealthData();
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{SLEEP_PREP_CHECK.title}</Text>
      {sleepPrepCheckLines(sleepPrep).map((line, i) => (
        <Text key={i} style={styles.block}>
          {line}
        </Text>
      ))}
    </View>
  );
}

/** Repas (lot 6, étape 2) : repas regroupés d'hier, poids moyen, seuil d'un repas protéiné, repas le plus pauvre. */
function ProteinMealsSection() {
  const [meals, setMeals] = useState<ProteinMeals | null>(null);
  useEffect(() => {
    const now = new Date();
    loadYesterdayProteinMeals(dayKey(now), now)
      .then(setMeals)
      .catch(() => setMeals(null));
  }, []);
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{PROTEIN_MEALS_CHECK.title}</Text>
      {proteinMealsCheckLines(meals).map((line, i) => (
        <Text key={i} style={styles.block}>
          {line}
        </Text>
      ))}
    </View>
  );
}

/** Soleil (lot 6, étape 4) : ville, heures calculées, durée du jour et décalage horaire du téléphone. */
function DaylightSection() {
  const [lines, setLines] = useState<string[] | null>(null);
  useEffect(() => {
    getUserSettings()
      .then((user) => {
        const city = cityById(user.cityId);
        const today = dayKey(new Date());
        const offset = utcOffsetMinutes(today);
        setLines(DAYLIGHT_CHECK.lines(city, daylightOn(today, city, offset), offset));
      })
      .catch(() => setLines(null));
  }, []);
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{DAYLIGHT_CHECK.title}</Text>
      {(lines ?? ['Soleil non calculable.']).map((line, i) => (
        <Text key={i} style={styles.block}>
          {line}
        </Text>
      ))}
    </View>
  );
}

/** Pesées (lot 6, étape 3) : saisies, pesées Zepp gardées ou écartées (avec motif), non vérifiées, masse grasse saisie. */
function WeighingsSection() {
  const [extras, setExtras] = useState<BodyExtras | null>(null);
  useEffect(() => {
    loadBodyExtras()
      .then(setExtras)
      .catch(() => setExtras(null));
  }, []);
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Pesées (14 jours)</Text>
      {extras ? (
        weighingCheckLines(extras.weighings, extras.manualWeightDays, extras.fatEntries).map((line, i) => (
          <Text key={i} style={styles.block}>
            {line}
          </Text>
        ))
      ) : (
        <Text style={styles.block}>Pesées non lisibles.</Text>
      )}
    </View>
  );
}

/** Résultat d'expérience en texte nu (effet, fourchette, valeur p, jours). */
function experimentResultText(r: ExperimentResult): string {
  return r.status === 'not-enough'
    ? EXPERIMENT_CHECK.notEnough(r.withDays, r.withoutDays)
    : EXPERIMENT_CHECK.computed(r.metric, r.effect, r.low, r.high, r.p, r.withDays, r.withoutDays);
}

type ExperimentsView = {
  experiments: Experiment[];
  running: { experiment: Experiment; progress: Progress; compute: () => ExperimentResult } | null;
};

/**
 * Expériences (lot 5e, étape 2) : expérience en cours (tirage, jours valables et retirés, consigne de chaque jour
 * déjà donné), résultats terminés. APK de développement seulement : « Calculer maintenant » sur les vrais jours
 * déjà notés ; le calcul s'affiche ici seulement, jamais sur l'écran de l'expérience.
 */
function ExperimentsSection() {
  const [view, setView] = useState<ExperimentsView | null | 'error'>(null);
  const [computed, setComputed] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      const today = dayKey(new Date());
      const experiments = await loadExperiments();
      const experiment = runningExperiment(experiments);
      if (!experiment) return { experiments, running: null };
      const data = await loadExperimentData(experiment, today);
      return {
        experiments,
        running: { experiment, progress: experimentProgress(experiment, data), compute: () => experimentResult(experiment, data) },
      };
    })()
      .then(setView)
      .catch(() => setView('error'));
  }, []);
  if (view === null) return null;
  const e = SETTINGS.experiments;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{EXPERIMENT_CHECK.title}</Text>
      {view === 'error' ? (
        <Text style={styles.warning}>{EXPERIMENTS.error}</Text>
      ) : view.experiments.length === 0 ? (
        <Text style={styles.block}>{EXPERIMENT_CHECK.none}</Text>
      ) : (
        <>
          {view.running && (
            <View style={styles.origin}>
              <Text style={styles.originName}>
                {EXPERIMENT_CHECK.running(
                  EXPERIMENTS.label(view.running.experiment.kind, view.running.experiment.hour),
                  view.running.progress.schedule.assigned,
                  view.running.progress.schedule.total,
                )}
              </Text>
              <Text style={styles.muted}>{EXPERIMENT_CHECK.draw(e.blockSize, view.running.experiment.seed)}</Text>
              <Text>{EXPERIMENT_CHECK.counts(view.running.progress.withDays, view.running.progress.withoutDays, view.running.progress.removed)}</Text>
              <FoldedList
                items={newestFirst(view.running.progress.evaluations, (d) => d.date)}
                render={(d) => (
                  <Text key={d.date} style={styles.muted}>
                    {d.date} · {d.arm === 'with' ? 'avec' : 'sans'} ·{' '}
                    {d.pending ? 'nuit à venir' : d.used ? 'utilisé' : `retiré (${d.removed})`}
                  </Text>
                )}
              />
              <Text style={styles.muted}>{EXPERIMENT_CHECK.pValueLater}</Text>
              {__DEV__ && (
                <View style={styles.block}>
                  <Text style={styles.muted}>{EXPERIMENT_CHECK.computeHelp}</Text>
                  <Button
                    title={EXPERIMENT_CHECK.computeNow}
                    onPress={() => {
                      try {
                        setComputed(experimentResultText(view.running!.compute()));
                      } catch {
                        setComputed(EXPERIMENT_CHECK.computeFailed);
                      }
                    }}
                  />
                  {computed && <Text style={styles.block}>{computed}</Text>}
                </View>
              )}
            </View>
          )}
          <FoldedList
            items={newestFirst(
              view.experiments.filter((x) => x.status !== 'running'),
              (x) => x.end ?? '',
            )}
            render={(x) => (
              <View key={x.id} style={styles.origin}>
                <Text style={styles.originName}>
                  {x.status === 'stopped'
                    ? EXPERIMENT_CHECK.stoppedRow(EXPERIMENTS.label(x.kind, x.hour), x.end ?? '')
                    : EXPERIMENT_CHECK.finishedRow(EXPERIMENTS.label(x.kind, x.hour), x.end ?? '')}
                </Text>
                <Text style={styles.muted}>{EXPERIMENT_CHECK.draw(e.blockSize, x.seed)}</Text>
                {x.result && <Text>{experimentResultText(x.result)}</Text>}
              </View>
            )}
          />
        </>
      )}
    </View>
  );
}

/** Avis sur les alertes (lot 5c, étape 1) : comptages par type, et seuil de proposition atteint ou non. */
function AlertFeedbackSection({ counts }: { counts: FeedbackCount[] | null | undefined }) {
  if (counts === undefined || counts === null) return null;
  const t = SETTINGS.alertTuning;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{ALERT_FEEDBACK.title(t.windowDays)}</Text>
      <Text style={styles.muted}>{ALERT_FEEDBACK.help(t.minFeedback, Math.round(t.falseShare * 100), t.minFalse)}</Text>
      {counts.length === 0 && <Text style={styles.block}>{ALERT_FEEDBACK.none}</Text>}
      {counts.map((c) => (
        <View key={c.rule} style={styles.origin}>
          <Text style={styles.originName}>{ALERT_FEEDBACK.rule(c.rule)}</Text>
          <Text>{ALERT_FEEDBACK.counts(c.total, c.useful, c.notUseful, c.falseAlarm)}</Text>
          <Text style={styles.muted}>{c.reachesThreshold ? ALERT_FEEDBACK.reaches : ALERT_FEEDBACK.notYet}</Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Test de l'ajustement d'une alerte (lot 5c, étape 4), APK de développement seulement : force la proposition
 * d'une alerte dans Réglages > Notifications, même sans assez d'avis. Aucune donnée inventée.
 */
function AlertTuningTestSection() {
  const [levels, setLevels] = useState<TuningLevels | null>(null);
  const [done, setDone] = useState<TunableRule | null>(null);
  useEffect(() => {
    loadTuningDecisions()
      .then((d) => setLevels(currentLevels(d)))
      .catch(() => setLevels(null));
  }, []);
  if (!levels) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{ALERT_TUNING_TEST.title}</Text>
      <Text style={styles.muted}>{ALERT_TUNING_TEST.help}</Text>
      {TUNABLE_RULES.map((rule) => {
        const maxed = (levels[rule] ?? 0) >= SETTINGS.alertTuning.maxSteps;
        const name = ALERT_TUNING.ruleName(rule);
        return (
          <View key={rule} style={styles.block}>
            <Button
              title={maxed ? `${name} (${ALERT_TUNING_TEST.maxed})` : name}
              disabled={maxed}
              onPress={() => {
                setForcedTuningRule(rule)
                  .then(() => setDone(rule))
                  .catch(() => setDone(null));
              }}
            />
          </View>
        );
      })}
      {done && <Text style={styles.block}>{ALERT_TUNING_TEST.done(ALERT_TUNING.ruleName(done))}</Text>}
    </View>
  );
}

type HistoryState =
  | { kind: 'idle' }
  | { kind: 'running'; progress: HistoryProgress }
  | { kind: 'done'; result: HistoryResult }
  | { kind: 'error'; message: string };

/** Rattrapage de l'historique (365 jours) : progression, puis plus ancien enregistrement par source. */
function HistorySection({ onDone }: { onDone: () => Promise<void> }) {
  const [state, setState] = useState<HistoryState>({ kind: 'idle' });
  const start = useCallback(async () => {
    setState({ kind: 'running', progress: { done: 0, total: 0 } });
    try {
      const result = await backfillHistory((progress) => setState({ kind: 'running', progress }));
      setState({ kind: 'done', result });
      await onDone();
    } catch (e) {
      setState({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  }, [onDone]);
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{HISTORY.title}</Text>
      <Text style={styles.muted}>{HISTORY.help}</Text>
      <View style={styles.spacer} />
      <Button title={HISTORY.button} onPress={start} disabled={state.kind === 'running'} />
      {state.kind === 'running' && (
        <View style={styles.block}>
          <ActivityIndicator color={colors.text} />
          <Text style={styles.meta}>{HISTORY.progress(state.progress.done, state.progress.total)}</Text>
        </View>
      )}
      {state.kind === 'error' && <Text style={styles.warning}>{HISTORY.error(state.message)}</Text>}
      {state.kind === 'done' && (
        <View style={styles.block}>
          {state.result.movedBack === 0 && <Text style={styles.block}>{HISTORY.nothingOlder}</Text>}
          {state.result.failedReads > 0 && <Text style={styles.warning}>{HISTORY.failed(state.result.failedReads)}</Text>}
          <Text style={styles.originName}>{HISTORY.oldestTitle}</Text>
          {state.result.oldest.map((o) => (
            <Text key={`${o.label}-${o.origin}`} style={styles.muted}>
              {HISTORY.oldest(o.label, originLabel(o.origin), new Date(o.oldest).toLocaleDateString('fr-FR'))}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

const TYPE_LABELS: Record<string, string> = {
  ...Object.fromEntries(SYNC_TYPES.map(({ type, label }) => [type, label])),
  'HeartRate:night': SYNC_RUNS.heartRateNight,
};

/** Dernières synchros : durées et comptages (jamais de valeurs), détail par type à l'appui. */
/** Dernier échec d'enregistrement d'une saisie : type d'erreur, écran et heure (jamais la saisie). */
function WriteErrorSection() {
  const [last, setLast] = useState<WriteError | null | undefined>(undefined);
  useEffect(() => {
    loadLastWriteError()
      .then(setLast)
      .catch(() => setLast(null));
  }, []);
  if (last === undefined) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{WRITE_ERRORS.title}</Text>
      <Text style={styles.muted}>{WRITE_ERRORS.help}</Text>
      {last === null ? (
        <Text style={styles.block}>{WRITE_ERRORS.none}</Text>
      ) : (
        <Text style={styles.warning}>
          {WRITE_ERRORS.line(
            WRITE_ERRORS.screen[last.screen] ?? last.screen,
            WRITE_ERRORS.kind[last.kind],
            last.code,
            formatDate(new Date(last.atMs)),
          )}
        </Text>
      )}
    </View>
  );
}

/** Essais du coach : bilan par modèle (issues et durée moyenne), pour comparer les modèles. */
function CoachRunsSection() {
  const [summary, setSummary] = useState<CoachRunSummary[] | null>(null);
  useEffect(() => {
    loadCoachRuns()
      .then((runs) => setSummary(summarizeCoachRuns(runs)))
      .catch(() => setSummary(null));
  }, []);
  if (summary === null) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{COACH_RUNS.title}</Text>
      <Text style={styles.muted}>{COACH_RUNS.help(SETTINGS.coach.runsKept)}</Text>
      {summary.length === 0 && <Text style={styles.block}>{COACH_RUNS.none}</Text>}
      {summary.map((m) => (
        <Text key={m.model} style={styles.block}>
          {`${m.model} : ${COACH_RUNS.count(m.count)}\n${COACH_RUNS.detail(m.firstTry, m.retried, m.salvaged, m.fallback, m.stopped)}\n${COACH_RUNS.mean(m.meanMs)}`}
        </Text>
      ))}
    </View>
  );
}

/** Questions tapées auxquelles l'app n'a pas su répondre (lot 8). */
function UnknownQuestionsSection() {
  const [list, setList] = useState<{ createdMs: number; question: string }[] | null>(null);
  useEffect(() => {
    loadUnknownQuestions(SETTINGS.coach.questions.unknownShown)
      .then(setList)
      .catch(() => setList(null));
  }, []);
  if (list === null) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{UNKNOWN_QUESTIONS.title}</Text>
      <Text style={styles.muted}>{UNKNOWN_QUESTIONS.help}</Text>
      {list.length === 0 && <Text style={styles.block}>{UNKNOWN_QUESTIONS.none}</Text>}
      {list.map((q) => (
        <Text key={q.createdMs} style={styles.block}>
          {q.question}
        </Text>
      ))}
    </View>
  );
}

function SyncRunsSection({ runs }: { runs: SyncRun[] | null }) {
  const [open, setOpen] = useState<number | null>(null);
  if (runs === null) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{SYNC_RUNS.title}</Text>
      <Text style={styles.muted}>{SYNC_RUNS.help(SETTINGS.sync.runsKept)}</Text>
      {activeRunStartedMs() !== null && (
        <Text style={styles.block}>{SYNC_RUNS.running(formatDate(new Date(activeRunStartedMs()!)))}</Text>
      )}
      {syncRunSaveError() !== null && (
        <Text style={styles.warning}>{SYNC_RUNS.saveError(syncRunSaveError()!)}</Text>
      )}
      {runs.length === 0 && <Text style={styles.block}>{SYNC_RUNS.none}</Text>}
      <FoldedList
        items={runs}
        render={(run) => {
        const totals = runTotals(run);
        const expanded = open === run.startedMs;
        return (
          <Pressable
            key={run.startedMs}
            onPress={() => setOpen(expanded ? null : run.startedMs)}
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            style={styles.origin}
          >
            <Text style={styles.originName}>
              {formatDate(new Date(run.startedMs))} ·{' '}
              {SYNC_RUNS.line(
                [run.origin, ...run.joined].map((o) => SYNC_RUNS.origin[o]).join(' + '),
                run.totalMs,
                run.homeReadyMs,
              )}
            </Text>
            <Text style={styles.muted}>{SYNC_RUNS.totals(totals.calls, totals.read, totals.written, totals.inserted)}</Text>
            {expanded && (
              <View style={styles.block}>
                <Text style={styles.muted}>{SYNC_RUNS.access(run.accessCalls)}</Text>
                {run.types.map((t) => {
                  const label = TYPE_LABELS[t.type] ?? t.type;
                  return (
                    <Text key={t.type} style={styles.muted}>
                      {t.state === 'ok'
                        ? SYNC_RUNS.type(label, t.durationMs, t.calls, t.read, t.written, t.inserted)
                        : t.state === 'denied'
                          ? SYNC_RUNS.denied(label)
                          : SYNC_RUNS.error(label)}
                    </Text>
                  );
                })}
                <Text style={styles.muted}>{SYNC_RUNS.nights(run.nightsRuns, run.nightsReadMs, run.nightsComputeMs)}</Text>
                {run.steps ? (
                  <>
                    <Text style={styles.muted}>{SYNC_RUNS.stepsTitle}</Text>
                    {run.steps.map((s) => (
                      <Text key={s.step} style={styles.muted}>
                        {SYNC_RUNS.stepLine(SYNC_RUNS.step[s.step] ?? s.step, s.durationMs)}
                      </Text>
                    ))}
                    {totals.otherMs !== null && <Text style={styles.muted}>{SYNC_RUNS.other(totals.otherMs)}</Text>}
                  </>
                ) : (
                  <Text style={styles.muted}>{SYNC_RUNS.noSteps}</Text>
                )}
              </View>
            )}
          </Pressable>
        );
        }}
      />
    </View>
  );
}

/** Séances par type : sert à vérifier sous quel type Zepp enregistre chaque sport. */
function SessionTypesSection({ types }: { types: SessionTypeCount[] | null }) {
  if (types === null) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Séances par type (90 jours)</Text>
      <Text style={styles.muted}>
        Les types marqués « saisie » proposent la saisie de musculation. Un type manquant se règle dans
        src/domain/settings.ts.
      </Text>
      {types.length === 0 && <Text>Aucune séance dans la base.</Text>}
      {types.map((t) => (
        <Text key={t.type}>
          {t.label} ({t.type}) : {t.count}
          {t.strength ? ' · saisie' : ''}
        </Text>
      ))}
    </View>
  );
}

function SyncSection({ state, onSync }: { state: SyncState; onSync: () => void }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Synchronisation</Text>
      <Text style={styles.muted}>
        Copie les données dans la base du téléphone (90 jours la première fois), puis calcule une
        valeur par nuit.
      </Text>
      <View style={styles.spacer} />
      <Button title="Synchroniser maintenant" onPress={onSync} disabled={state.kind === 'running'} />
      {state.kind === 'running' && <ActivityIndicator color={colors.text} style={styles.block} />}
      {state.kind === 'error' && (
        <Text style={styles.warning}>La synchronisation a échoué : {state.message}</Text>
      )}
      {state.kind === 'done' && (
        <View style={styles.block}>
          <Text style={styles.meta}>Faite le {formatDate(state.at)}</Text>
          {state.reports.map((r) => (
            <Text key={r.type}>
              {r.label} :{' '}
              {r.state === 'ok'
                ? `${r.count} enregistrement(s) lu(s)`
                : r.state === 'denied'
                  ? 'permission refusée'
                  : `erreur (${r.errorMessage})`}
            </Text>
          ))}
          <Text style={styles.originName}>Dans la base</Text>
          {Object.entries(state.rows).map(([table, n]) => (
            <Text key={table}>
              {TABLE_LABELS[table] ?? table} : {n}
            </Text>
          ))}
          <Text style={styles.originName}>Nuits calculées (90 jours)</Text>
          <Text>Nuits avec sommeil principal : {state.nights.nights}</Text>
          <Text>… avec HRV calculable : {state.nights.withHrv}</Text>
          <Text>… avec FC au repos calculable : {state.nights.withRestingHr}</Text>
          <Text style={styles.muted}>
            FC au repos tirée des mesures « FC au repos » : {state.nights.restingHrFromResting}, de
            la FC continue (secours) : {state.nights.restingHrFromHeartRate}
          </Text>
          <Text>… avec phases de sommeil : {state.nights.withStages}</Text>
          {state.nights.firstDate && (
            <Text style={styles.muted}>
              Du {state.nights.firstDate} au {state.nights.lastDate}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: 18, fontFamily: fonts.body600, marginTop: 20, marginBottom: 4 },
  subtitle: { fontSize: 14, color: colors.textMuted },
  block: { marginTop: 8 },
  spacer: { height: 8 },
  meta: { fontSize: 12, color: colors.textMuted, marginBottom: 8 },
  message: { fontSize: 15, marginBottom: 12 },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 12, marginTop: 12 },
  cardTitle: { fontSize: 17, fontFamily: fonts.body600, marginBottom: 4 },
  origin: { marginTop: 6 },
  originName: { fontFamily: fonts.body600, marginTop: 6 },
  muted: { fontSize: 12, color: colors.textMuted },
  warning: { color: colors.low },
  fold: { fontSize: 13, color: colors.infoText, marginTop: 8, paddingVertical: 6 },
});
