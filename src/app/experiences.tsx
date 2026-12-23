// Mes expériences (lot 5e ; DESIGN.md, « Écrans du lot 5e ») : expérience en cours (comptages seulement),
// expériences terminées (une ligne par expérience, pastille de résultat), choix d'une nouvelle expérience
// (une seule à la fois), rappel en bas. Ouvert depuis Tendances.

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { ResultPill, RunningExperimentCard } from '@/components/ExperimentViews';
import { dateFromKey } from '@/components/format';
import { ChevronIcon } from '@/components/Icons';
import { ProposalCard } from '@/components/ProposalViews';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { colors, fonts, radius } from '@/components/theme';
import { confirmStop, useExperiments } from '@/components/useExperiments';
import { useInsights } from '@/components/useInsights';
import { useProposal } from '@/components/useProposal';
import { skipExperiment } from '@/db/experiments';
import { dayKey } from '@/domain/dates';
import { SETTINGS } from '@/domain/settings';
import { EXPERIMENTS, PROPOSAL, resultPill } from '@/domain/texts/experiments';

const longDate = (key: string) => dateFromKey(key).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

/** Liens illisibles : la proposition se fait sur les analyses seules. */
const NO_LINKS: never[] = [];

export default function ExperimentsScreen() {
  const router = useRouter();
  const { state, reload } = useExperiments();
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const { links, linksError } = useInsights();
  const { proposal, reload: reloadProposal } = useProposal(linksError ? NO_LINKS : links);

  async function later() {
    if (!proposal) return;
    setBusy(true);
    try {
      await skipExperiment(proposal.kind, dayKey(new Date()));
      await reloadProposal();
    } catch {
      Alert.alert(PROPOSAL.saveFailed);
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    setRefreshing(true);
    await Promise.all([reload(), reloadProposal()]);
    setRefreshing(false);
  }

  const ended = state && state !== 'error' ? state.experiments.filter((e) => e.status !== 'running') : [];
  const hasRunning = !!state && state !== 'error' && state.running !== null;

  return (
    <Screen bottomInset refreshing={refreshing} onRefresh={refresh}>
      <BackHeader title={EXPERIMENTS.title} onBack={() => router.back()} />
      <AppText variant="small">{EXPERIMENTS.help}</AppText>
      {state === null ? (
        <ActivityIndicator color={colors.text} />
      ) : state === 'error' ? (
        <Card>
          <AppText variant="bodySmall" style={styles.soft}>
            {EXPERIMENTS.error}
          </AppText>
        </Card>
      ) : (
        <>
          {proposal && !hasRunning && (
            <ProposalCard
              proposal={proposal}
              busy={busy}
              onStart={() => router.push({ pathname: '/experience', params: { kind: proposal.kind } })}
              onLater={later}
            />
          )}
          {state.running && (
            <>
              <AppText variant="label">{EXPERIMENTS.running}</AppText>
              <RunningExperimentCard
                experiment={state.running.experiment}
                progress={state.running.progress}
                periods={state.running.data.periods}
                today={state.today}
                busy={busy}
                onStop={() => confirmStop(state.running!.experiment, state.today, reload, setBusy)}
              />
            </>
          )}

          {ended.length > 0 && <AppText variant="label">{EXPERIMENTS.finished}</AppText>}
          {ended.map((e) => {
            const pill = resultPill(e.status === 'stopped' ? 'stopped' : 'finished', e.result);
            return (
              <Pressable
                key={e.id}
                accessibilityRole="button"
                accessibilityLabel={`${EXPERIMENTS.label(e.kind, e.hour)}, ${pill.label}`}
                onPress={() => router.push({ pathname: '/experience', params: { id: e.id } })}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
                <View style={styles.flex}>
                  <AppText style={styles.rowName}>{EXPERIMENTS.label(e.kind, e.hour)}</AppText>
                  {e.end && <AppText variant="small">{longDate(e.end)}</AppText>}
                </View>
                <ResultPill label={pill.label} tone={pill.tone} />
                <ChevronIcon size={20} color={colors.textMuted} />
              </Pressable>
            );
          })}

          <AppText variant="label">{EXPERIMENTS.choose}</AppText>
          {hasRunning && <RichText variant="small" text={EXPERIMENTS.oneAtATime} />}
          {SETTINGS.experiments.kinds.map((kind) => (
            <Pressable
              key={kind}
              accessibilityRole="button"
              accessibilityState={{ disabled: hasRunning }}
              disabled={hasRunning}
              onPress={() => router.push({ pathname: '/experience', params: { kind } })}
              style={({ pressed }) => [styles.row, hasRunning && styles.disabled, pressed && { opacity: 0.7 }]}>
              <View style={styles.flex}>
                <AppText style={styles.rowName}>{EXPERIMENTS.name(kind)}</AppText>
                <AppText variant="small">{EXPERIMENTS.chooseRow(kind, SETTINGS.experiments.definitions[kind].primary)}</AppText>
              </View>
              <ChevronIcon size={20} color={colors.textMuted} />
            </Pressable>
          ))}
        </>
      )}
      <AppText variant="small" style={styles.center}>
        {EXPERIMENTS.reminder}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  soft: { color: colors.textSoft },
  row: {
    backgroundColor: colors.surface,
    borderRadius: radius.tile,
    minHeight: 64,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  flex: { flex: 1, gap: 2 },
  rowName: { fontFamily: fonts.body600, fontSize: 14, color: colors.text },
  disabled: { opacity: 0.6 },
  center: { textAlign: 'center', marginTop: 8 },
});
