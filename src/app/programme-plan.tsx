// Rétroplanning (lot 7, étape 3 ; DESIGN.md, « Écrans du lot 7 ») : frise des phases, étapes de contrôle et leur état,
// « À préparer ». En bas, modifier les réponses ou arrêter le programme.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { SecondaryButton } from '@/components/Buttons';
import { legsExcludedBy, PlanTimeline, PrepList } from '@/components/ProgramViews';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { colors } from '@/components/theme';
import { usePrograms } from '@/components/usePrograms';
import { saveDraft, savePrep, stopProgram } from '@/db/program';
import { prepItems, type PrepItem } from '@/domain/program';
import { ERRORS } from '@/domain/texts/common';
import { fullDate, PROGRAM } from '@/domain/texts/program';

export default function PlanScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { view, error, refresh } = usePrograms(id);
  const [failed, setFailed] = useState(false);
  const program = view && [view.active, ...view.past].find((p) => p?.id === id);
  const active = program?.status === 'active';

  function attempt(action: Promise<void>, then: () => void) {
    setFailed(false);
    action.then(then).catch(() => setFailed(true));
  }

  function confirmStop() {
    Alert.alert(PROGRAM.stopTitle, PROGRAM.stopHelp, [
      { text: PROGRAM.cancel, style: 'cancel' },
      { text: PROGRAM.stopConfirm, style: 'destructive', onPress: () => attempt(stopProgram(id), () => router.back()) },
    ]);
  }

  return (
    <Screen bottomInset>
      <BackHeader title={PROGRAM.planRow} onBack={() => router.back()} />
      {error && !view && <AppText variant="bodySmall">{PROGRAM.loadError}</AppText>}
      {!view && !error && <ActivityIndicator color={colors.text} />}
      {view && !program && <AppText variant="bodySmall">{PROGRAM.notFound}</AppText>}
      {view && program && (
        <>
          <View>
            <AppText variant="strong">{program.answers.name}</AppText>
            <AppText variant="small">{fullDate(program.plan.goal)}</AppText>
          </View>
          <PlanTimeline
            plan={program.plan}
            packKg={program.answers.packKg}
            legsExcluded={legsExcludedBy(program.answers.pain)}
            progress={{ sessions: view.sessions, today: view.today }}
          />
          <PrepList
            items={prepItems(program.answers)}
            done={program.prep}
            onChange={active ? (done: PrepItem[]) => attempt(savePrep(program.id, done), refresh) : undefined}
          />
          {failed && <RichText variant="bodySmall" text={ERRORS.save} style={{ color: colors.low }} />}
          {active && (
            <View style={styles.actions}>
              <SecondaryButton
                title={PROGRAM.edit}
                onPress={() => attempt(saveDraft(view.draft ?? program.answers), () => router.push('/programme-questions'))}
              />
              <AppText variant="small">{PROGRAM.editHelp}</AppText>
              <SecondaryButton title={PROGRAM.stop} color={colors.low} onPress={confirmStop} />
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ actions: { gap: 10 } });
