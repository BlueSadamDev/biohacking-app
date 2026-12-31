// Accueil (DESIGN.md, « Refonte des écrans », étape 2) : une décision d'abord, le détail à un toucher.
// Le jour : l'anneau et le conseil, puis le plan. Dès 18 h : l'heure de coucher, puis le plan.

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, View } from 'react-native';

import { scheduleMorningNotifications } from '@/background/morningNotification';
import { AccessBanner } from '@/components/AccessBanner';
import { AppText } from '@/components/AppText';
import { AlertsButton, levelColor } from '@/components/AlertViews';
import { PrimaryButton, RoundButton } from '@/components/Buttons';
import { PeriodBanner } from '@/components/PeriodViews';
import { getUserSettings } from '@/db/appSettings';
import { loadExperiments } from '@/db/experiments';
import { savePeriod } from '@/db/periods';
import { loadPrograms } from '@/db/program';
import { loadProgramWeek } from '@/db/programData';
import { loadSwapOffer } from '@/db/swapData';
import { dayKey } from '@/domain/dates';
import { homeExperiment, reminderTime, type HomeExperiment } from '@/domain/experimentView';
import { homeMoment } from '@/domain/homeView';
import type { Period } from '@/domain/periods';
import type { ProgramWeekView } from '@/domain/programWeek';
import { todayRow } from '@/domain/texts/programWeek';
import { Card } from '@/components/Card';
import { RichText } from '@/components/RichText';
import { formatHeaderDate } from '@/components/format';
import { FlaskIcon, JournalIcon, MealIcon, MoonIcon, MountainIcon, SettingsIcon, SportIcon } from '@/components/Icons';
import { ListRow, RowGroup, Section } from '@/components/ListRows';
import { OpenZeppCard } from '@/components/OpenZeppCard';
import { MetricTile } from '@/components/MetricTile';
import { metricView } from '@/components/metricView';
import { DayAdviceBlock, MorningSummaryCard } from '@/components/RecommendationCard';
import { RecoveryRing, type RingState } from '@/components/RecoveryRing';
import { Screen } from '@/components/Screen';
import { Logo } from '@/components/Logo';
import { colors, fonts, space, zoneColor } from '@/components/theme';
import { useHealthData } from '@/components/useHealthData';
import type { Metric, MorningRecap } from '@/domain/recap';
import { alertRow, bedRow, effortRow, experimentRow, HOME_ROWS, proteinRow } from '@/domain/texts/home';
import { HOME } from '@/domain/texts/today';

const METRICS: Metric[] = ['hrv', 'restingHr', 'sleep'];

/**
 * Calibration : progression n / 28 (même sans nuit du jour). Sinon le score, ou « — » s'il manque.
 * Pendant une période (lot 5a) : le score reste affiché, en gris, sans jugement de couleur.
 */
function ringOf(recap: MorningRecap | null): RingState {
  if (!recap) return { kind: 'empty' };
  const { calibration, recovery, recommendation } = recap;
  if (recap.period && recovery.score !== null) return { kind: 'score', score: recovery.score, color: colors.paused };
  if (!calibration.done) return { kind: 'calibration', nights: calibration.nights, required: calibration.required };
  if (recovery.score === null) return { kind: 'empty' };
  return { kind: 'score', score: recovery.score, color: zoneColor(recommendation.zone) };
}

/** Expérience du jour (lot 5e) et heure du rappel en minutes depuis minuit (null : pas de rappel aujourd'hui). */
type ExperimentCardState = { home: HomeExperiment; reminder: number | null } | null;

/** Séance du programme prévue aujourd'hui (lot 7) ; rien sans programme actif. */
async function loadProgramToday(today: string): Promise<{ view: ProgramWeekView; offer: boolean } | null> {
  const { active } = await loadPrograms(today);
  if (!active || today < active.plan.start) return null;
  const view = (await loadProgramWeek(active, today))?.view;
  if (!view) return null;
  // Lot 12 : la ligne signale la proposition d'échange ; illisible, elle reste simplement absente.
  return { view, offer: !!(await loadSwapOffer(active, view, today).catch(() => null)) };
}

const minutesOf = (d: Date) => d.getHours() * 60 + d.getMinutes();

async function loadExperimentCard(periods: readonly Period[], today: string): Promise<ExperimentCardState> {
  const [experiments, user] = await Promise.all([loadExperiments(), getUserSettings()]);
  const home = homeExperiment(experiments, periods, today);
  if (!home) return null;
  const at =
    home.state === 'today' && user.experimentReminderEnabled
      ? reminderTime(home.experiment.kind, home.experiment.hour, home.arm, today, { start: user.quietStart, end: user.quietEnd })
      : null;
  return { home, reminder: at === null ? null : minutesOf(new Date(at)) };
}

export default function HomeScreen() {
  const router = useRouter();
  const { loading, syncing, access, recap, nights, periods, effortTarget, sleepPrep, alerts, nutrition, journalFilled, error, sync, syncOnReturn, reload } =
    useHealthData();
  const [experiment, setExperiment] = useState<ExperimentCardState>(null);
  const [program, setProgram] = useState<{ view: ProgramWeekView; offer: boolean } | null>(null);
  // Heure affichée : relue au retour sur l'accueil et au retour dans l'app (bascule du soir, rappel passé, date).
  const [now, setNow] = useState(() => new Date());
  const today = dayKey(now);
  const period = recap?.period ?? null;

  /** « Terminer la période » : la fin est aujourd'hui ; les alertes reprennent demain. */
  async function endPeriod(p: Period) {
    await savePeriod({ ...p, end: today }).catch(() => undefined);
    await afterPeriodChange();
  }

  async function afterPeriodChange() {
    await reload();
    // Le texte des notifications du matin à venir change (en pause ou non).
    scheduleMorningNotifications().catch(() => undefined);
  }

  // En revenant sur l'accueil (après une saisie par exemple), on relit la base.
  useFocusEffect(
    useCallback(() => {
      const refresh = () => {
        setNow(new Date());
        reload();
      };
      refresh();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') refresh();
      });
      return () => subscription.remove();
    }, [reload]),
  );
  // Expérience en cours (lot 5e) et séance du programme (lot 7) : relues au retour sur l'accueil et après chaque synchro.
  const refreshExperiment = useCallback(() => {
    loadExperimentCard(periods, today)
      .then(setExperiment)
      .catch(() => setExperiment(null));
    loadProgramToday(today)
      .then(setProgram)
      .catch(() => setProgram(null));
  }, [periods, today]);
  useFocusEffect(refreshExperiment);
  useEffect(refreshExperiment, [nights, refreshExperiment]);

  const recommendation = recap?.recommendation;
  const evening = homeMoment(now.getHours(), sleepPrep) === 'evening';
  const bed = sleepPrep?.advice.state === 'ok' ? sleepPrep.advice : null;
  const icon = { size: 20, color: colors.textSoft };

  const effort = effortRow(effortTarget);
  const session = program && !period ? todayRow(program.view, today, effortTarget, program.offer) : null;
  const experimentLine = experimentRow(experiment?.home ?? null, experiment?.reminder ?? null, minutesOf(now));
  // Le soir, l'heure de coucher est déjà en tête : pas de ligne en double.
  const bedLine = evening ? null : bedRow(sleepPrep);
  const protein = proteinRow(nutrition);
  // Alerte du jour : jamais pendant la calibration ni pendant une période.
  const alert = !period && recap?.calibration.done ? (alerts?.today ?? null) : null;
  const openNight = () => router.push('/detail/nuit');

  const journalRow = journalFilled && (
    <ListRow
      icon={<JournalIcon {...icon} />}
      row={{ title: HOME_ROWS.journal, value: HOME_ROWS.journalDone, done: true }}
      onPress={() => router.push('/saisie')}
    />
  );

  return (
    <Screen refreshing={syncing} syncing={syncing} onRefresh={sync}>
      <View style={styles.header}>
        <View style={styles.brand}>
          <Logo size={18} />
          <AppText style={styles.wordmark}>aube</AppText>
          <AppText variant="small" style={styles.date} numberOfLines={1}>
            · {formatHeaderDate(now)}
          </AppText>
        </View>
        <View style={styles.headerButtons}>
          <AlertsButton
            unread={alerts?.unread ?? 0}
            level={alerts?.unreadLevel ?? null}
            onPress={() => router.push('/alertes')}
          />
          <RoundButton label="Réglages" onPress={() => router.push('/reglages')}>
            <SettingsIcon size={22} />
          </RoundButton>
        </View>
      </View>

      <AccessBanner access={access} />
      {/* Le détail technique de l'erreur reste réservé à l'écran de diagnostic. */}
      {error && <RichText variant="bodySmall" text={HOME.loadError} style={{ color: colors.low }} />}

      {/* Nuit d'aujourd'hui absente de Health Connect : proposer d'ouvrir Zepp (si installée). */}
      {!loading && (access === 'ok' || access === 'partial') && !recap?.night && <OpenZeppCard onReturn={syncOnReturn} />}

      {loading ? (
        <ActivityIndicator color={colors.text} style={styles.loading} />
      ) : nights.length === 0 ? (
        <>
          <Card style={styles.emptyCard}>
            <AppText variant="strong">{HOME.noNights}</AppText>
            <AppText variant="bodySmall" style={{ color: colors.textSoft }}>
              {HOME.noNightsHelp}
            </AppText>
          </Card>
          <RowGroup>{journalRow}</RowGroup>
        </>
      ) : (
        <>
          {period ? (
            // Période en cours : l'anneau en gris, et le bandeau à la place du conseil.
            <>
              <View style={styles.ring}>
                <RecoveryRing size="medium" {...ringOf(recap)} />
              </View>
              <PeriodBanner period={period} today={today} onEnd={() => endPeriod(period)} />
            </>
          ) : evening && bed ? (
            <Pressable
              accessibilityRole="button"
              onPress={openNight}
              style={({ pressed }) => [styles.tonight, pressed && { opacity: 0.7 }]}>
              <AppText style={styles.soft}>{HOME_ROWS.tonight}</AppText>
              <AppText style={styles.goToBed}>{HOME_ROWS.goToBed(bed.bedMinutes)}</AppText>
              <AppText style={styles.soft}>{HOME_ROWS.wakeTomorrow(bed.wakeMinutes)}</AppText>
            </Pressable>
          ) : (
            recommendation && (
              <DayAdviceBlock
                ring={ringOf(recap)}
                recommendation={recommendation}
                note={
                  recap?.night?.late
                    ? HOME.lateNight(new Date(recap.night.sleep.end).getHours(), new Date(recap.night.sleep.end).getMinutes())
                    : undefined
                }
              />
            )
          )}

          {(effort || session || experimentLine || bedLine) && (
            <Section title={evening ? HOME_ROWS.planEvening : HOME_ROWS.plan} updating={syncing}>
              <RowGroup>
                {effort && <ListRow icon={<SportIcon {...icon} />} row={effort} onPress={() => router.push('/detail/effort')} />}
                {session && <ListRow icon={<MountainIcon {...icon} />} row={session} onPress={() => router.push('/programme')} />}
                {experiment && experimentLine && (
                  <ListRow
                    icon={<FlaskIcon {...icon} />}
                    row={experimentLine}
                    onPress={() => router.push({ pathname: '/experience', params: { id: experiment.home.experiment.id } })}
                  />
                )}
                {bedLine && <ListRow icon={<MoonIcon {...icon} />} row={bedLine} onPress={openNight} />}
              </RowGroup>
            </Section>
          )}

          <Section title={evening ? HOME_ROWS.morning : HOME_ROWS.night}>
            {evening && recommendation && <MorningSummaryCard ring={ringOf(recap)} recommendation={recommendation} />}
            <View style={styles.tiles}>
              {METRICS.map((m) => {
                const view = metricView(recap, m);
                return (
                  <MetricTile
                    key={m}
                    label={view.label}
                    value={view.value}
                    unit={view.unit}
                    note={view.note}
                    context={view.context}
                    tone={view.tone}
                    onPress={() => router.push({ pathname: '/detail/[metric]', params: { metric: m } })}
                  />
                );
              })}
            </View>
          </Section>

          {(alert || protein || journalFilled) && (
            <Section title={HOME_ROWS.know}>
              <RowGroup>
                {alert && <ListRow dot={levelColor(alert.level)} row={alertRow(alert)} onPress={() => router.push('/alertes')} />}
                {protein && <ListRow icon={<MealIcon {...icon} />} row={protein} onPress={() => router.push('/detail/nutrition')} />}
                {journalRow}
              </RowGroup>
            </Section>
          )}
        </>
      )}

      {/* Journal du matin : le bouton disparaît une fois rempli (une ligne permet de le modifier). */}
      {!journalFilled && <PrimaryButton title={HOME.journal} onPress={() => router.push('/saisie')} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  headerButtons: { flexDirection: 'row', gap: 8 },
  brand: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  wordmark: { fontFamily: fonts.display600, fontSize: 15, letterSpacing: 15 * 0.04, color: colors.text },
  date: { flexShrink: 1, fontSize: 13 },
  loading: { marginVertical: 60 },
  emptyCard: { gap: 8 },
  ring: { alignItems: 'center' },
  tonight: { gap: 6, paddingVertical: 8 },
  goToBed: { fontFamily: fonts.display600, fontSize: 32, lineHeight: 38, color: colors.text },
  soft: { color: colors.textSoft },
  tiles: { flexDirection: 'row', gap: space.grid },
});
