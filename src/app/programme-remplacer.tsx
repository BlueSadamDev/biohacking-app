// Remplacer une séance prévue (lot 9, étape 2 ; DESIGN.md, « Écrans du lot 9 ») : par quoi, à quelle intensité, puis
// ce que ça vaut avant de la faire. Rien n'est changé sans « Remplacer ».

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { PrimaryButton, SecondaryButton } from '@/components/Buttons';
import { Card, Pill } from '@/components/Card';
import { ChoiceOption } from '@/components/ChoiceOption';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { colors } from '@/components/theme';
import { WorkZoneCard } from '@/components/WorkZoneCard';
import { loadPrograms, type StoredProgram } from '@/db/program';
import { loadProgramWeek, saveReplacement } from '@/db/programData';
import { dayKey } from '@/domain/dates';
import { EXERCISE_TYPE_LABEL, exerciseTypeLabel } from '@/domain/exerciseTypes';
import { canReplace, missesGoal, needsZone, replaceVerdict, tooMuchIntense, type Replacement } from '@/domain/programReplace';
import { rebalanceChoices, type PlannedState, type WeekState } from '@/domain/programWeek';
import { SETTINGS } from '@/domain/settings';
import { ERRORS } from '@/domain/texts/common';
import { PAIN_PROGRAM } from '@/domain/texts/pain';
import { REPLACE, REPLACE_COLOR_KEY, replaceAim, replaceIntro, replaceText } from '@/domain/texts/programReplace';
import type { WorkZone } from '@/domain/workZone';

const ALL_TYPES = Object.keys(EXERCISE_TYPE_LABEL)
  .map(Number)
  .sort((a, b) => exerciseTypeLabel(a).localeCompare(exerciseTypeLabel(b), 'fr'));

export default function ReplaceSessionScreen() {
  const router = useRouter();
  const { planned: plannedId, pain } = useLocalSearchParams<{ planned: string; pain?: string }>();
  const [data, setData] = useState<{ program: StoredProgram; week: WeekState; session: PlannedState } | null | undefined>(undefined);
  const [type, setType] = useState<number | null>(null);
  const [intense, setIntense] = useState(false);
  const [zone, setZone] = useState<WorkZone | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const { active } = await loadPrograms(dayKey(new Date()));
        const loaded = active && (await loadProgramWeek(active, plannedId.slice(0, 10)));
        const session = loaded?.view.current.sessions.find((s) => s.id === plannedId);
        if (!active || !loaded || !session || session.activity || !canReplace(session)) return setData(null);
        setData({ program: active, week: loaded.view.current, session });
        setType((current) => current ?? session.replacement?.type ?? (pain ? SETTINGS.pain.suggestedType : null));
        setIntense(session.replacement?.intense ?? false);
        setZone(session.replacement?.zone ?? null);
      })().catch(() => setError(REPLACE.loadError));
    }, [plannedId, pain]),
  );

  const session = data?.session;
  const zoneNeeded = !!session && type !== null && needsZone(session, type);
  const choice: Replacement | null =
    type === null || (zoneNeeded && zone === null) ? null : { type, intense, ...(zoneNeeded && { zone: zone! }) };
  const result = session && choice ? replaceVerdict(session, choice) : null;
  const frequent = SETTINGS.programReplace.frequentTypes[session?.kind === 'climb' ? 'climb' : 'other'];
  const listed = showAll ? ALL_TYPES : type === null || frequent.includes(type) ? frequent : [type, ...frequent];

  function replace() {
    if (!data || !choice) return;
    setError(null);
    const { program, week, session: target } = data;
    // Venu d'une gêne : on ne reporte pas ailleurs l'effort qu'on cherche à éviter.
    const rebalance = !pain && missesGoal(replaceVerdict(target, choice)) && rebalanceChoices(program.plan, week, target.id, dayKey(new Date())).length > 0;
    saveReplacement(program.id, target.id, choice)
      .then(() => (rebalance ? router.replace({ pathname: '/programme-reequilibrer', params: { planned: target.id } }) : router.back()))
      .catch(() => setError(ERRORS.save));
  }

  return (
    <Screen bottomInset>
      <BackHeader title={REPLACE.title} onBack={() => router.back()} />
      {data === undefined && !error && <ActivityIndicator color={colors.text} />}
      {data === null && <AppText variant="bodySmall">{REPLACE.notFound}</AppText>}
      {session && (
        <>
          <RichText variant="bodySmall" text={replaceIntro(session)} />
          {pain && <RichText variant="bodySmall" text={PAIN_PROGRAM.replaceHint} />}
          <Card style={styles.card}>
            <AppText variant="label">{REPLACE.what}</AppText>
            <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={REPLACE.what}>
              {listed.map((t) => (
                <ChoiceOption key={t} label={exerciseTypeLabel(t)} selected={t === type} onPress={() => setType(t)} />
              ))}
            </View>
            <Pressable accessibilityRole="button" onPress={() => setShowAll(!showAll)} style={styles.link}>
              <AppText variant="bodySmall" style={{ color: colors.infoText }}>
                {showAll ? REPLACE.fewer : REPLACE.all}
              </AppText>
            </Pressable>
          </Card>
          <Card style={styles.card}>
            <AppText variant="label">{REPLACE.intensity}</AppText>
            <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={REPLACE.intensity}>
              <ChoiceOption label={REPLACE.easy} selected={!intense} onPress={() => setIntense(false)} />
              <ChoiceOption label={REPLACE.hard} selected={intense} onPress={() => setIntense(true)} />
            </View>
            <AppText variant="small">{REPLACE.intensityHelp}</AppText>
          </Card>
          {zoneNeeded && <WorkZoneCard value={zone} help={REPLACE.zoneHelp} onChange={setZone} />}
          {result && choice && (
            <Card style={styles.card}>
              <View style={styles.row}>
                <AppText variant="strong" style={styles.flex}>
                  {REPLACE.worth}
                </AppText>
                <Pill text={REPLACE.verdict[result.verdict]} color={REPLACE_COLOR_KEY[result.verdict] && colors[REPLACE_COLOR_KEY[result.verdict]!]} />
              </View>
              <RichText variant="constat" text={replaceText(session, choice, result)} />
              <RichText variant="bodySmall" text={replaceAim(session, choice)} />
              {data && tooMuchIntense(data.week.sessions, session.id, choice, data.week.extras) && (
                <RichText variant="bodySmall" text={REPLACE.tooIntense} style={{ color: colors.mid }} />
              )}
            </Card>
          )}
          {error && <RichText variant="bodySmall" text={error} style={{ color: colors.low }} />}
          <PrimaryButton title={REPLACE.confirm} disabled={!choice} onPress={replace} />
          <SecondaryButton title={REPLACE.keep} onPress={() => router.back()} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  list: { gap: 8 },
  link: { minHeight: 44, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
});
