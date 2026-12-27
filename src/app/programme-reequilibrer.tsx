// Rééquilibrer la semaine après un remplacement (lot 9, étape 3 ; DESIGN.md, « Écrans du lot 9 ») : un constat, les
// choix possibles, « Valider ». Rien n'est changé sans ce toucher ; seule la semaine en cours change.

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { PrimaryButton } from '@/components/Buttons';
import { Card } from '@/components/Card';
import { ChoiceOption } from '@/components/ChoiceOption';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { colors } from '@/components/theme';
import { loadPrograms } from '@/db/program';
import { loadProgramWeek, saveRebalance } from '@/db/programData';
import { dayKey } from '@/domain/dates';
import type { Rebalance, Replacement } from '@/domain/programReplace';
import { rebalanceChoices, type PlannedState } from '@/domain/programWeek';
import { ERRORS } from '@/domain/texts/common';
import { REBALANCE, rebalanceLabel, rebalanceText, REPLACE } from '@/domain/texts/programReplace';

type Data = {
  programId: string;
  session: PlannedState;
  chosen: Replacement;
  choices: Rebalance[];
  sessions: PlannedState[];
};

export default function RebalanceScreen() {
  const router = useRouter();
  const { planned } = useLocalSearchParams<{ planned: string }>();
  const [data, setData] = useState<Data | null | undefined>(undefined);
  /** null : la laisser passer. */
  const [choice, setChoice] = useState<Rebalance | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const today = dayKey(new Date());
        const { active } = await loadPrograms(today);
        const loaded = active && (await loadProgramWeek(active, planned.slice(0, 10)));
        const session = loaded?.view.current.sessions.find((s) => s.id === planned);
        if (!active || !loaded || !session?.replacement || session.movedAway) return setData(null);
        const choices = rebalanceChoices(active.plan, loaded.view.current, session.id, today);
        setData(choices.length ? { programId: active.id, session, chosen: session.replacement, choices, sessions: loaded.view.current.sessions } : null);
        setChoice(choices[0] ?? null);
      })().catch(() => setError(REPLACE.loadError));
    }, [planned]),
  );

  function confirm() {
    if (!data) return;
    if (!choice) return router.back();
    setError(null);
    saveRebalance(data.programId, data.session.id, choice)
      .then(() => router.back())
      .catch(() => setError(ERRORS.save));
  }

  return (
    <Screen bottomInset>
      <BackHeader title={REBALANCE.title} onBack={() => router.back()} />
      {data === undefined && !error && <ActivityIndicator color={colors.text} />}
      {data === null && <AppText variant="bodySmall">{REBALANCE.none}</AppText>}
      {data && (
        <>
          <RichText variant="constat" text={rebalanceText(data.session, data.chosen)} />
          <Card style={styles.card}>
            <AppText variant="label">{REBALANCE.question}</AppText>
            <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={REBALANCE.question}>
              {data.choices.map((c) => {
                const { title, detail } = rebalanceLabel(c, data.session, data.sessions);
                return (
                  <View key={title}>
                    <ChoiceOption label={title} selected={JSON.stringify(c) === JSON.stringify(choice)} onPress={() => setChoice(c)} />
                    <AppText variant="small">{detail}</AppText>
                  </View>
                );
              })}
              <View>
                <ChoiceOption label={REBALANCE.skip} selected={choice === null} onPress={() => setChoice(null)} />
                <AppText variant="small">{REBALANCE.skipDetail}</AppText>
              </View>
            </View>
            <AppText variant="small">{REBALANCE.note}</AppText>
          </Card>
          <PrimaryButton title={REBALANCE.confirm} onPress={confirm} />
        </>
      )}
      {error && <RichText variant="bodySmall" text={error} style={{ color: colors.low }} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  list: { gap: 8 },
});
