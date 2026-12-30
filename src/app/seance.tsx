// Saisie de séance de musculation (DESIGN.md, « Écrans du lot 3 »).
// Retour + « Ta séance » + « Tes séries, exercice par exercice ». Carte de la séance détectée,
// carte « Effort de la séance » (lot 5d, échelle 0 à 10 ; seulement avec une séance détectée),
// puis une carte par exercice clé : « Je l’ai fait » reprend les séries de la dernière fois (charge et
// répétitions de chacune), 1RM estimé de la meilleure et écart à ton niveau.
// Séance retenue : la séance de musculation du jour pas encore saisie, sinon la dernière du jour
// (pour corriger), sinon aucune (saisie datée d'aujourd'hui).

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { PrimaryButton, SecondaryButton } from '@/components/Buttons';
import { Card } from '@/components/Card';
import { EffortScale } from '@/components/Controls';
import { formatDecimal, formatDuration, formatLongDate } from '@/components/format';
import { ListRow } from '@/components/ListRows';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { Stepper } from '@/components/StrengthControls';
import { WorkZoneCard } from '@/components/WorkZoneCard';
import { colors, fonts, radius } from '@/components/theme';
import { reloadFromDb } from '@/components/useHealthData';
import { cancelEffortReminder } from '@/background/effortReminder';
import { loadExerciseHeartRate, loadExercises } from '@/db/healthData';
import { loadPrograms } from '@/db/program';
import { loadProgramWeek } from '@/db/programData';
import { loadSessionEfforts, saveSessionEffort } from '@/db/sessionEffort';
import { loadStrengthHistory, saveStrengthSession, type SetInput } from '@/db/strength';
import { loadZoneAnswers, saveWorkZone } from '@/db/workZones';
import { originalTypeOf, type CorrectedSession } from '@/domain/activityCorrection';
import { dayKey } from '@/domain/dates';
import { exerciseTypeLabel } from '@/domain/exerciseTypes';
import { liftSets, plannedLifts, type PlannedLift } from '@/domain/programToday';
import { SETTINGS } from '@/domain/settings';
import { correctRow } from '@/domain/texts/activities';
import { ERRORS } from '@/domain/texts/common';
import { TODAY_PLAN } from '@/domain/texts/programToday';
import { EFFORT, effortLabel, STRENGTH_ENTRY } from '@/domain/texts/sport';
import {
  bestSet,
  compareSet,
  EXERCISE_LABEL,
  EXERCISES,
  isStrengthSession,
  lastSets,
  pendingStrengthSession,
  sessionKeyOf,
  setsOf,
  type Exercise,
  type StrengthEntry,
  type StrengthSet,
} from '@/domain/strength';
import { hasWorkZone, proposeZone, type WorkZone, type ZoneAnswer } from '@/domain/workZone';
import { originLabel } from '@/sources/healthConnect';

type Draft = { sets: StrengthSet[]; skipped: boolean };
type Detected = { session: CorrectedSession; avgHr: number | null } | null;

const DAY_MS = 24 * 60 * 60 * 1000;
const s = SETTINGS.strength;

/** Séries prévues par le programme pour cette séance ; rien sans programme ou si la lecture échoue. */
async function loadPlanned(day: string, sessionId: string | null): Promise<Partial<Record<Exercise, PlannedLift>>> {
  const { active } = await loadPrograms(dayKey(new Date()));
  if (!active || day < active.plan.start) return {};
  const loaded = await loadProgramWeek(active, day);
  return loaded ? plannedLifts(loaded.view.current.sessions, day, sessionId) : {};
}

function sourceText(origin: string): string {
  return origin === 'com.huami.watch.hmwatchmanager' ? 'détectée par le Helio Strap' : `détectée par ${originLabel(origin)}`;
}

export default function StrengthEntryScreen() {
  const router = useRouter();
  const today = dayKey(new Date());
  const [detected, setDetected] = useState<Detected | undefined>(undefined);
  const [history, setHistory] = useState<StrengthEntry[]>([]);
  const [drafts, setDrafts] = useState<Record<Exercise, Draft> | null>(null);
  const [rpe, setRpe] = useState<number | null>(null);
  const [planned, setPlanned] = useState<Partial<Record<Exercise, PlannedLift>>>({});
  const [answers, setAnswers] = useState<ZoneAnswer[]>([]);
  /** undefined : je n'ai rien touché, la zone gardée ou proposée s'affiche. */
  const [zoneChoice, setZoneChoice] = useState<WorkZone | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const now = Date.now();
      const [sessions, entries, samples, efforts, zoneAnswers] = await Promise.all([
        loadExercises(now - DAY_MS),
        loadStrengthHistory(),
        loadExerciseHeartRate(now - DAY_MS),
        loadSessionEfforts(now - 2 * DAY_MS),
        loadZoneAnswers(),
      ]);
      const ofToday = sessions.filter((x) => isStrengthSession(x) && dayKey(x.start) === today).sort((a, b) => b.start - a.start);
      const session = pendingStrengthSession(sessions, entries, today) ?? ofToday[0] ?? null;
      let found: Detected = null;
      if (session) {
        const hr = samples.filter((p) => p.time >= session.start && p.time <= session.end).map((p) => p.value);
        found = { session, avgHr: hr.length ? hr.reduce((a, b) => a + b, 0) / hr.length : null };
      }
      // Valeurs de départ : saisie existante de cette séance, sinon les séries prévues, sinon les dernières faites.
      const plan = await loadPlanned(session ? dayKey(session.start) : today, session?.id ?? null).catch(() => ({}) as Partial<Record<Exercise, PlannedLift>>);
      const key = sessionKeyOf(session?.id ?? null, today);
      const initial = {} as Record<Exercise, Draft>;
      for (const ex of EXERCISES) {
        const existing = entries.find((e) => e.exercise === ex && sessionKeyOf(e.sessionId, e.date) === key);
        const kept = existing ? setsOf(existing) : [];
        // Rien n'est supposé fait : un exercice n'est compté que si je l'ajoute (ou s'il est déjà enregistré).
        const last = lastSets(entries, ex);
        const lift = plan[ex];
        const usual = last ?? [{ loadKg: s.loadDefaultKg[ex], reps: s.repsDefault }];
        initial[ex] = {
          sets: kept.length ? kept : lift ? liftSets(lift, bestSet(usual).loadKg) : usual,
          skipped: kept.length === 0,
        };
      }
      setPlanned(plan);
      setHistory(entries);
      setAnswers(zoneAnswers);
      setRpe(session ? (efforts.get(session.id)?.rpe ?? null) : null);
      setDetected(found);
      setDrafts(initial);
    })().catch(() => setError('Impossible de lire tes séances.'));
  }, [today]);

  const sessionId = detected?.session.id ?? null;
  // Retour de « Corriger l'activité » : seul le type affiché est relu, la saisie en cours reste.
  useFocusEffect(
    useCallback(() => {
      if (!sessionId) return;
      loadExercises(Date.now() - 2 * DAY_MS)
        .then((all) => {
          const fresh = all.find((x) => x.id === sessionId);
          if (fresh) setDetected((d) => (d ? { ...d, session: fresh } : d));
        })
        .catch(() => undefined);
    }, [sessionId]),
  );
  const date = detected ? dayKey(detected.session.start) : today;

  // Zone travaillée : la réponse gardée, sinon une proposition qui suit les séries de l'écran.
  const zoned = detected && hasWorkZone(detected.session.exerciseType) ? detected.session : null;
  const keptZone = zoned ? answers.find((a) => a.sessionId === zoned.id) : undefined;
  const proposal =
    zoned && drafts && !keptZone && zoneChoice === undefined
      ? proposeZone({ id: zoned.id, day: date }, EXERCISES.filter((ex) => !drafts[ex].skipped), answers)
      : null;
  const zone = zoneChoice !== undefined ? zoneChoice : keptZone ? keptZone.zone : (proposal?.zone ?? null);

  function update(ex: Exercise, patch: Partial<Draft>) {
    setSaved(false);
    setDrafts((d) => (d ? { ...d, [ex]: { ...d[ex], ...patch } } : d));
  }

  async function save() {
    if (!drafts) return;
    setSaving(true);
    setError(null);
    try {
      const sets: SetInput[] = EXERCISES.map((ex) =>
        drafts[ex].skipped ? { exercise: ex, skipped: true } : { exercise: ex, sets: drafts[ex].sets },
      );
      await saveStrengthSession(sessionId, date, sets);
      // Lot 5d : l'effort se note avec les séries (un seul rappel pour la musculation).
      if (detected && rpe !== null) {
        await saveSessionEffort(detected.session, rpe, Date.now());
        await cancelEffortReminder(detected.session.id);
      }
      if (zoned) await saveWorkZone(zoned, zone, Date.now());
      setHistory(await loadStrengthHistory());
      await reloadFromDb();
      setSaved(true);
    } catch {
      setError(ERRORS.save);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen bottomInset>
      <BackHeader title="Ta séance" onBack={() => router.back()} />
      <AppText variant="small">{STRENGTH_ENTRY.subtitle}</AppText>

      {detected === undefined ? null : detected ? (
        <Card style={styles.sessionCard}>
          <AppText variant="strong">
            {exerciseTypeLabel(detected.session.exerciseType)} · {formatDuration((detected.session.end - detected.session.start) / 60000)}
          </AppText>
          <AppText variant="bodySmall" style={styles.soft}>
            {formatLongDate(new Date(detected.session.start))} · {sourceText(detected.session.origin)}
          </AppText>
          <AppText variant="small">
            {detected.avgHr === null ? 'FC moyenne non disponible' : `FC moyenne ${Math.round(detected.avgHr)} bpm`}
          </AppText>
          <ListRow
            row={correctRow(originalTypeOf(detected.session), detected.session.originalType !== undefined)}
            onPress={() => router.push({ pathname: '/activite', params: { id: detected.session.id } })}
          />
        </Card>
      ) : (
        <Card>
          <AppText variant="bodySmall" style={styles.soft}>
            Aucune séance de musculation détectée aujourd’hui. Ta saisie sera datée d’aujourd’hui.
          </AppText>
        </Card>
      )}

      {zoned && drafts && (
        <WorkZoneCard
          value={zone}
          from={proposal?.from ?? null}
          day={new Date(zoned.start)}
          onChange={(value) => {
            setSaved(false);
            setZoneChoice(value);
          }}
        />
      )}

      {detected && (
        <Card style={styles.exCard}>
          <AppText variant="strong">{EFFORT.cardTitle}</AppText>
          <EffortScale
            value={rpe}
            onChange={(v) => {
              setSaved(false);
              setRpe(v);
            }}
            label={EFFORT.scaleLabel}
            describe={effortLabel}
          />
        </Card>
      )}

      {drafts &&
        EXERCISES.map((ex) => {
          const d = drafts[ex];
          const top = bestSet(d.sets);
          const cmp = compareSet(history, ex, top.loadKg, top.reps, date, sessionKeyOf(sessionId, date));
          const setAt = (i: number, patch: Partial<StrengthSet>) => update(ex, { sets: d.sets.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
          let deltaText = 'Premier repère pour cet exercice';
          let deltaColor: string = colors.textMuted;
          if (cmp.deltaToLevel !== null) {
            const delta = Math.round(cmp.deltaToLevel * 2) / 2;
            deltaText = `${delta >= 0 ? '+' : '−'}${formatDecimal(Math.abs(delta), delta % 1 === 0 ? 0 : 1)} kg par rapport à ton niveau`;
            if (cmp.deltaToLevel > 0) deltaColor = colors.good;
          }
          if (cmp.record) {
            deltaText += ' · record';
            deltaColor = colors.good;
          }
          return (
            <Card key={ex} style={[styles.exCard, d.skipped && styles.skipped]}>
              <View style={styles.exHeader}>
                <AppText variant="strong" style={styles.exName}>
                  {EXERCISE_LABEL[ex]}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: d.skipped }}
                  accessibilityLabel={`${EXERCISE_LABEL[ex]} : ${d.skipped ? STRENGTH_ENTRY.done : STRENGTH_ENTRY.skip}`}
                  onPress={() => update(ex, { skipped: !d.skipped })}
                  style={styles.skipButton}>
                  <AppText style={styles.skipText}>{d.skipped ? STRENGTH_ENTRY.done : STRENGTH_ENTRY.skip}</AppText>
                </Pressable>
              </View>
              {planned[ex] && (
                <AppText variant="bodySmall" style={styles.soft}>
                  {TODAY_PLAN.planned(planned[ex])}
                </AppText>
              )}
              {!d.skipped && (
                <>
                  {d.sets.map((set, i) => (
                    <View key={i} style={styles.set}>
                      <View style={styles.exHeader}>
                        <AppText variant="small" style={styles.exName}>
                          {STRENGTH_ENTRY.set(i + 1)}
                        </AppText>
                        {d.sets.length > 1 && (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={STRENGTH_ENTRY.removeSetA11y(i + 1, EXERCISE_LABEL[ex])}
                            hitSlop={12}
                            onPress={() => update(ex, { sets: d.sets.filter((_, j) => j !== i) })}>
                            <AppText variant="small">{STRENGTH_ENTRY.removeSet}</AppText>
                          </Pressable>
                        )}
                      </View>
                      <View style={styles.steppers}>
                        <View style={styles.stepperCol}>
                          <Stepper
                            value={set.loadKg}
                            unit="kg"
                            step={s.loadStepKg}
                            min={s.loadMinKg}
                            max={s.loadMaxKg}
                            decimals={set.loadKg % 1 === 0 ? 0 : 1}
                            label="Charge"
                            spokenUnit="kg"
                            onChange={(v) => setAt(i, { loadKg: v })}
                          />
                        </View>
                        <View style={styles.stepperCol}>
                          <Stepper
                            value={set.reps}
                            unit="rép."
                            step={1}
                            min={s.repsMin}
                            max={s.repsMax}
                            label="Répétitions"
                            spokenUnit="répétition"
                            onChange={(v) => setAt(i, { reps: v })}
                          />
                        </View>
                      </View>
                    </View>
                  ))}
                  {d.sets.length < s.maxSets && (
                    <SecondaryButton title={STRENGTH_ENTRY.addSet} onPress={() => update(ex, { sets: [...d.sets, d.sets[d.sets.length - 1]] })} />
                  )}
                  <AppText variant="bodySmall">
                    {STRENGTH_ENTRY.bestOneRm} <AppText style={styles.oneRm}>{Math.round(cmp.oneRm)} kg</AppText>
                  </AppText>
                  <AppText variant="small" style={{ color: deltaColor }}>
                    {deltaText}
                  </AppText>
                </>
              )}
            </Card>
          );
        })}

      {error && <RichText variant="bodySmall" text={error} style={{ color: colors.low }} />}

      <PrimaryButton
        title={saved ? 'Enregistré ✓' : 'Enregistrer la séance'}
        done={saved}
        busy={saving}
        disabled={!drafts}
        onPress={save}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  sessionCard: { gap: 4 },
  soft: { color: colors.textSoft },
  exCard: { gap: 10 },
  skipped: { opacity: 0.6 },
  exHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  exName: { flex: 1 },
  skipButton: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: { fontFamily: fonts.body600, fontSize: 13, color: colors.textSoft },
  steppers: { flexDirection: 'row', gap: 10 },
  stepperCol: { flex: 1, gap: 6 },
  set: { gap: 6 },
  oneRm: { fontFamily: fonts.display600, fontSize: 15, color: colors.text },
});
