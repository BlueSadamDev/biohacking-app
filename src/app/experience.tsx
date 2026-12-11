// Une expérience (lot 5e ; DESIGN.md, « Écrans du lot 5e ») :
// - `?kind=…` : présentation (ce que tu vas faire, ce qui est mesuré, ce que dit la recherche), heure testée pour
//   la caféine, « Commencer demain » ; dans l'APK de développement seulement, « Commencer aujourd'hui (test) » ;
// - `?id=…` d'une expérience en cours : suivi (comptages seulement, jamais l'effet) et « Arrêter » ;
// - `?id=…` d'une expérience terminée : résultat figé, barres « Avec » / « Sans », jours utilisés, « Prolonger »
//   (une seule fois, s'il manque des jours), « Pourquoi ? » du coach (étape 4) quand le résultat est calculé et
//   que le modèle du coach est installé.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { runExperimentEngine } from '@/background/experimentEngine';
import { isCoachAvailable } from '@/coach/availability';
import { AppText } from '@/components/AppText';
import { PrimaryButton, SecondaryButton } from '@/components/Buttons';
import { Card } from '@/components/Card';
import { WhySheet, type WhyRequest } from '@/components/CoachViews';
import { ArmRule, ResultBars, ResultCardView, RunningExperimentCard } from '@/components/ExperimentViews';
import { dateFromKey } from '@/components/format';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { colors, fonts, radius, TOUCH } from '@/components/theme';
import { useExperiments, confirmStop, type ExperimentsState } from '@/components/useExperiments';
import { useHealthData } from '@/components/useHealthData';
import { extendExperiment, loadExperiments, newExperimentId, startExperiment } from '@/db/experiments';
import { bedtimeMinutes } from '@/domain/alerts';
import { experimentFacts, experimentResearch, hasExperimentWhy } from '@/domain/coachExperiments';
import { addDays, daysBetween } from '@/domain/dates';
import {
  caffeineLimit,
  canExtend,
  hoursBeforeBedtime,
  newSeed,
  nextCaffeineHour,
  plannedDaysFor,
  type Experiment,
  type ExperimentKind,
} from '@/domain/experiments';
import { SETTINGS } from '@/domain/settings';
import { mean } from '@/domain/stats';
import {
  caffeineLimitText,
  clock,
  EXPERIMENTS,
  nextHourText,
  RESULT,
  resultCard,
} from '@/domain/texts/experiments';
import { plainText } from '@/domain/texts/markup';

const longDate = (key: string) => dateFromKey(key).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const isKind = (v: unknown): v is ExperimentKind => typeof v === 'string' && (SETTINGS.experiments.kinds as readonly string[]).includes(v);

/** Heure proposée pour une nouvelle expérience caféine : la suivante d'après le dernier résultat, sinon 14 h. */
function suggestedHour(experiments: readonly Experiment[]): number {
  const last = experiments.find((e) => e.kind === 'caffeine' && e.status === 'finished' && e.hour !== null);
  if (!last || last.hour === null) return SETTINGS.experiments.caffeineDefaultHour;
  return nextCaffeineHour(last.hour, last.result) ?? last.hour;
}

export default function ExperimentScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; kind?: string }>();
  const { state, reload } = useExperiments();

  const title = isKind(params.kind)
    ? EXPERIMENTS.name(params.kind)
    : state && state !== 'error'
      ? (() => {
          const e = state.experiments.find((x) => x.id === params.id);
          return e ? EXPERIMENTS.name(e.kind) : EXPERIMENTS.title;
        })()
      : EXPERIMENTS.title;

  return (
    <Screen bottomInset>
      <BackHeader title={title} onBack={() => router.back()} />
      {state === null ? (
        <ActivityIndicator color={colors.text} />
      ) : state === 'error' ? (
        <Card>
          <AppText variant="bodySmall" style={styles.soft}>
            {EXPERIMENTS.error}
          </AppText>
        </Card>
      ) : isKind(params.kind) ? (
        <Presentation kind={params.kind} state={state} />
      ) : (
        <ExperimentDetail id={params.id ?? ''} state={state} reload={reload} />
      )}
      <AppText variant="small" style={styles.center}>
        {EXPERIMENTS.reminder}
      </AppText>
    </Screen>
  );
}

/** Rappel des deux consignes, de la mesure et de la recherche. */
function Rules({ kind, hour }: { kind: ExperimentKind; hour: number | null }) {
  const definition = SETTINGS.experiments.definitions[kind];
  return (
    <>
      <Card style={styles.card}>
        <AppText variant="label">{EXPERIMENTS.whatYouDo}</AppText>
        <ArmRule kind={kind} hour={hour} arm="with" />
        <ArmRule kind={kind} hour={hour} arm="without" />
        <AppText style={styles.soft}>{EXPERIMENTS.draw(kind)}</AppText>
        <AppText style={styles.soft}>{EXPERIMENTS.answer}</AppText>
      </Card>
      <Card style={styles.card}>
        <AppText variant="label">{EXPERIMENTS.whatIsMeasured}</AppText>
        <RichText variant="bodySmall" text={EXPERIMENTS.measuredMain(definition.primary)} />
        {definition.info.length > 0 && <AppText variant="small">{EXPERIMENTS.measuredInfo(definition.info)}</AppText>}
      </Card>
      <Card style={styles.card}>
        <AppText variant="label">{EXPERIMENTS.whatResearchSays}</AppText>
        <AppText style={styles.soft}>{EXPERIMENTS.research(kind)}</AppText>
      </Card>
    </>
  );
}

/** Présentation d'une expérience et lancement (début le lendemain). */
function Presentation({ kind, state }: { kind: ExperimentKind; state: ExperimentsState }) {
  const router = useRouter();
  const [hour, setHour] = useState<number>(() => suggestedHour(state.experiments));
  const [busy, setBusy] = useState(false);
  const caffeineHourChoice = kind === 'caffeine' ? hour : null;

  async function start(first: string) {
    setBusy(true);
    try {
      // Une expérience à la fois : on relit la base juste avant d'enregistrer.
      if ((await loadExperiments()).some((e) => e.status === 'running')) {
        Alert.alert(EXPERIMENTS.busy);
        return;
      }
      const now = Date.now();
      const experiment: Experiment = {
        id: newExperimentId(now),
        kind,
        hour: caffeineHourChoice,
        seed: newSeed(now),
        start: first,
        plannedDays: plannedDaysFor(kind),
        extended: false,
        extendedFrom: null,
        status: 'running',
        end: null,
        result: null,
      };
      await startExperiment(experiment, now);
      // Consigne du jour et rappel (test : l'expérience commence aujourd'hui).
      await runExperimentEngine().catch(() => undefined);
      router.replace({ pathname: '/experience', params: { id: experiment.id } });
    } catch {
      Alert.alert(plainText(EXPERIMENTS.startFailed));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <AppText variant="small">{EXPERIMENTS.question(kind)}</AppText>
      {state.running && <RichText variant="bodySmall" style={styles.soft} text={EXPERIMENTS.oneAtATime} />}
      {kind === 'caffeine' && (
        <View style={styles.hourBlock}>
          <AppText variant="label">{EXPERIMENTS.hourTitle}</AppText>
          <View style={styles.hours} accessibilityRole="radiogroup" accessibilityLabel={EXPERIMENTS.hourTitle}>
            {SETTINGS.experiments.caffeineHours.map((h) => {
              const on = h === hour;
              return (
                <Pressable
                  key={h}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={EXPERIMENTS.hourA11y(h)}
                  onPress={() => setHour(h)}
                  style={[styles.hour, on ? styles.hourOn : styles.hourOff]}>
                  <AppText style={[styles.hourText, { color: on ? colors.bg : colors.textSoft }]}>{clock(h * 60)}</AppText>
                </Pressable>
              );
            })}
          </View>
          <AppText variant="small">{EXPERIMENTS.hourNext(hour)}</AppText>
        </View>
      )}
      <Rules kind={kind} hour={caffeineHourChoice} />
      <AppText variant="small">{EXPERIMENTS.periods}</AppText>
      <PrimaryButton
        title={EXPERIMENTS.startTomorrow}
        onPress={() => start(addDays(state.today, 1))}
        busy={busy}
        disabled={!!state.running}
      />
      {__DEV__ && (
        <>
          <SecondaryButton
            title={EXPERIMENTS.startToday}
            onPress={() => start(state.today)}
            busy={busy}
            disabled={!!state.running}
          />
          <AppText variant="small">{EXPERIMENTS.startTodayHelp}</AppText>
        </>
      )}
    </>
  );
}

/** Suivi d'une expérience en cours, ou résultat d'une expérience terminée ou arrêtée. */
function ExperimentDetail({ id, state, reload }: { id: string; state: ExperimentsState; reload: () => Promise<void> }) {
  const { nights } = useHealthData();
  const [busy, setBusy] = useState(false);
  // « Pourquoi ? » (étape 4) seulement si le modèle du coach est installé.
  const [coach, setCoach] = useState(false);
  const [why, setWhy] = useState<WhyRequest | null>(null);
  useEffect(() => {
    isCoachAvailable()
      .then(setCoach)
      .catch(() => setCoach(false));
  }, []);
  const experiment = state.experiments.find((e) => e.id === id);
  if (!experiment) {
    return (
      <Card>
        <AppText variant="bodySmall" style={styles.soft}>
          {EXPERIMENTS.notFound}
        </AppText>
      </Card>
    );
  }

  if (experiment.status === 'running' && state.running?.experiment.id === id) {
    const running = state.running;
    return (
      <>
        <AppText variant="small">{EXPERIMENTS.question(experiment.kind)}</AppText>
        <RunningExperimentCard
          experiment={experiment}
          progress={running.progress}
          periods={running.data.periods}
          today={state.today}
          busy={busy}
          onStop={() => confirmStop(experiment, state.today, reload, setBusy)}
        />
        <Rules kind={experiment.kind} hour={experiment.hour} />
      </>
    );
  }

  const end = experiment.end ?? state.today;
  if (experiment.status === 'stopped' || !experiment.result) {
    return (
      <>
        {experiment.end && <AppText variant="small">{RESULT.stopped(longDate(experiment.end))}</AppText>}
        <Card>
          <AppText variant="bodySmall" style={styles.soft}>
            {RESULT.stoppedBody}
          </AppText>
        </Card>
        <Rules kind={experiment.kind} hour={experiment.hour} />
      </>
    );
  }

  const result = experiment.result;
  const extendable = canExtend(experiment, result) && state.running === null;
  const card = resultCard(experiment.kind, experiment.hour, result, extendable);
  const definition = SETTINGS.experiments.definitions[experiment.kind];

  // Caféine : heure suivante proposée, et heure limite retenue (aussi en heures avant le coucher moyen).
  let caffeineLines: string[] = [];
  if (experiment.kind === 'caffeine' && experiment.hour !== null) {
    const next = nextHourText(nextCaffeineHour(experiment.hour, result), experiment.hour);
    const limit = caffeineLimit(state.experiments);
    const from = addDays(state.today, -SETTINGS.correlations.normDays);
    const bedtimes = nights.filter((n) => n.date >= from).map((n) => bedtimeMinutes(n.sleep.start));
    const before = limit !== null && bedtimes.length ? hoursBeforeBedtime(limit, mean(bedtimes)) : null;
    caffeineLines = [next, limit !== null ? caffeineLimitText(limit, before) : null].filter((t): t is string => t !== null);
  }

  async function extend() {
    setBusy(true);
    try {
      await extendExperiment(experiment!.id, addDays(state.today, 1));
      await runExperimentEngine().catch(() => undefined);
      await reload();
    } catch {
      Alert.alert(plainText(RESULT.extendFailed));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <AppText variant="small">{RESULT.ended(longDate(end), daysBetween(experiment.start, end))}</AppText>
      <View style={styles.rules}>
        <ArmRule kind={experiment.kind} hour={experiment.hour} arm="with" />
        <ArmRule kind={experiment.kind} hour={experiment.hour} arm="without" />
        <AppText variant="small">{EXPERIMENTS.mainMetric(definition.primary)}</AppText>
      </View>
      <ResultCardView
        card={card}
        onWhy={
          coach && hasExperimentWhy(experiment) && result.status === 'computed'
            ? () =>
                setWhy({
                  task: {
                    kind: 'why-insight',
                    experiment: true,
                    facts: experimentFacts(experiment.kind, experiment.hour, result),
                    research: experimentResearch(experiment.kind, result.unexpected),
                  },
                  date: null,
                  title: EXPERIMENTS.name(experiment.kind),
                })
            : undefined
        }
      />
      <WhySheet request={why} onClose={() => setWhy(null)} />
      {caffeineLines.map((t) => (
        <RichText key={t} variant="bodySmall" text={t} />
      ))}
      {result.status === 'computed' && (
        <ResultBars metric={result.metric} withMean={result.withMean} withoutMean={result.withoutMean} />
      )}
      <Card style={styles.card}>
        <AppText style={styles.cardLabel}>{RESULT.daysTitle}</AppText>
        <AppText variant="bodySmall">{RESULT.days(result.withDays, result.withoutDays, result.removed)}</AppText>
        {result.status === 'computed' && result.info.length > 0 && <AppText variant="small">{RESULT.info(result.info)}</AppText>}
      </Card>
      {extendable && (
        <PrimaryButton title={RESULT.extend(SETTINGS.experiments.extensionDays)} onPress={extend} busy={busy} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  soft: { fontFamily: fonts.body400, fontSize: 13, color: colors.textSoft },
  center: { textAlign: 'center', marginTop: 8 },
  card: { gap: 10 },
  cardLabel: { fontFamily: fonts.body600, fontSize: 12, color: colors.infoText },
  rules: { gap: 8 },
  hourBlock: { gap: 8 },
  hours: { flexDirection: 'row', gap: 8 },
  hour: { flex: 1, height: TOUCH, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  hourOn: { backgroundColor: colors.text },
  hourOff: { borderWidth: 1, borderColor: colors.border },
  hourText: { fontFamily: fonts.body600, fontSize: 14 },
});
