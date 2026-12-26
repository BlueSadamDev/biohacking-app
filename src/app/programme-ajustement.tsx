// Ajustement proposé (lot 7, étape 5 ; DESIGN.md, « Écrans du lot 7 ») : raison, avant et après, « Appliquer » ou « Garder
// le plan ». En cas de retard important, deux autres choix : décaler la date ou ajouter du temps.

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { PrimaryButton, SecondaryButton } from '@/components/Buttons';
import { ListRow, RowGroup, Section } from '@/components/ListRows';
import { ChangeRow } from '@/components/ProgramViews';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { colors, radius, tint } from '@/components/theme';
import { usePrograms, type ProgramsView } from '@/components/usePrograms';
import { decideAdjustment, saveDraft, type StoredProgram } from '@/db/program';
import { startOfWeek } from '@/domain/dates';
import type { Adjustment } from '@/domain/programAdjust';
import { ERRORS } from '@/domain/texts/common';
import { PROGRAM } from '@/domain/texts/program';
import { ADJUST, adjustChanges, adjustReason, stepChanges } from '@/domain/texts/programAdjust';

export default function AdjustmentScreen() {
  const router = useRouter();
  const { view, error } = usePrograms();
  return (
    <Screen bottomInset>
      <BackHeader title={ADJUST.screenTitle} onBack={() => router.back()} />
      {error && !view && <AppText variant="bodySmall">{PROGRAM.loadError}</AppText>}
      {!view && !error && <ActivityIndicator color={colors.text} />}
      {view &&
        (view.active && view.adjustment ? (
          <Proposal program={view.active} adjustment={view.adjustment} view={view} />
        ) : (
          <AppText variant="bodySmall">{ADJUST.none}</AppText>
        ))}
    </Screen>
  );
}

function Proposal({ program, adjustment, view }: { program: StoredProgram; adjustment: Adjustment; view: ProgramsView }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = (action: Promise<void>, then: () => void) => {
    setBusy(true);
    setFailed(false);
    action.then(then).catch(() => {
      setFailed(true);
      setBusy(false);
    });
  };
  const decide = (applied: boolean) => run(decideAdjustment(program.id, startOfWeek(view.today), adjustment, applied), () => router.back());
  const edit = (question: string) =>
    run(saveDraft(view.draft ?? program.answers), () => router.replace({ pathname: '/programme-questions', params: { question } }));
  const steps = stepChanges(program.plan, adjustment.plan);
  return (
    <>
      <View style={styles.card}>
        <AppText variant="label" style={{ color: colors.infoText }} accessibilityRole="header">
          {ADJUST.title[adjustment.kind]}
        </AppText>
        <RichText variant="constat" text={adjustReason(adjustment, program.answers.hours)} />
        {adjustChanges(adjustment, program).map((c) => (
          <ChangeRow key={c.label} {...c} />
        ))}
        {steps.map((s) => (
          <AppText key={s} variant="bodySmall">
            {s}
          </AppText>
        ))}
        <AppText variant="small">{ADJUST.dateKept}</AppText>
      </View>
      {failed && <RichText variant="bodySmall" text={ERRORS.save} style={{ color: colors.low }} />}
      <PrimaryButton title={adjustment.kind === 'late' ? ADJUST.shorter : ADJUST.apply} busy={busy} onPress={() => decide(true)} />
      <SecondaryButton title={ADJUST.keep} disabled={busy} onPress={() => decide(false)} />
      {adjustment.kind === 'late' && (
        <Section title={ADJUST.otherChoices}>
          <RowGroup>
            <ListRow row={{ title: ADJUST.changeDate }} onPress={() => edit('date')} />
            <ListRow row={{ title: ADJUST.addTime }} onPress={() => edit('hours')} />
          </RowGroup>
        </Section>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: tint(colors.info), borderRadius: radius.card, borderWidth: 1, borderColor: colors.info, padding: 16, gap: 10 },
});
