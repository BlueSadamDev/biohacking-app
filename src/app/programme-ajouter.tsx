// Ajouter une séance à la semaine (lot 12 ; DESIGN.md, « Écrans du lot 12 ») : activité, jour, durée, intensité.

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { scheduleMorningNotifications } from '@/background/morningNotification';
import { AppText } from '@/components/AppText';
import { PrimaryButton } from '@/components/Buttons';
import { Card } from '@/components/Card';
import { ChoiceOption } from '@/components/ChoiceOption';
import { ChoiceChips, journalDayLabel } from '@/components/JournalViews';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { Stepper } from '@/components/StrengthControls';
import { colors } from '@/components/theme';
import { usePrograms, type ProgramsView } from '@/components/usePrograms';
import { saveAdded } from '@/db/programData';
import { addDays } from '@/domain/dates';
import { EXERCISE_TYPE_LABEL, exerciseTypeLabel } from '@/domain/exerciseTypes';
import { addDaysChoices, addedWarning } from '@/domain/programExtra';
import type { WeekState } from '@/domain/programWeek';
import { SETTINGS } from '@/domain/settings';
import { ERRORS } from '@/domain/texts/common';
import { PROGRAM } from '@/domain/texts/program';
import { ADD_SESSION } from '@/domain/texts/programExtra';

const ALL_TYPES = Object.keys(EXERCISE_TYPE_LABEL)
  .map(Number)
  .sort((a, b) => exerciseTypeLabel(a).localeCompare(exerciseTypeLabel(b), 'fr'));

export default function AddSessionScreen() {
  const router = useRouter();
  const { view, error } = usePrograms();
  return (
    <Screen bottomInset>
      <BackHeader title={ADD_SESSION.title} onBack={() => router.back()} />
      {error && !view && <AppText variant="bodySmall">{PROGRAM.loadError}</AppText>}
      {!view && !error && <ActivityIndicator color={colors.text} />}
      {view &&
        (view.active && view.week ? (
          <Form view={view} programId={view.active.id} week={view.week.current} />
        ) : (
          <AppText variant="bodySmall">{PROGRAM.notFound}</AppText>
        ))}
    </Screen>
  );
}

function Form({ view, programId, week }: { view: ProgramsView; programId: string; week: WeekState }) {
  const router = useRouter();
  const s = SETTINGS.programExtra;
  const days = addDaysChoices(week.week.monday, view.today);
  const [type, setType] = useState<number | null>(null);
  const [day, setDay] = useState(days[0]);
  const [minutes, setMinutes] = useState<number>(s.defaultMinutes);
  const [intense, setIntense] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const frequent = SETTINGS.programReplace.frequentTypes.other;
  const listed = showAll ? ALL_TYPES : type === null || frequent.includes(type) ? frequent : [type, ...frequent];
  const warning = type === null || !day ? null : addedWarning(week.sessions, week.extras, { day, type, minutes, intense });

  async function save() {
    if (type === null || !day) return;
    setBusy(true);
    setFailed(false);
    try {
      await saveAdded(programId, { day, type, minutes, intense });
      scheduleMorningNotifications().catch(() => undefined);
      router.back();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <>
      <AppText variant="small">{ADD_SESSION.help}</AppText>
      <Card style={styles.card}>
        <AppText variant="label">{ADD_SESSION.what}</AppText>
        <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={ADD_SESSION.what}>
          {listed.map((t) => (
            <ChoiceOption key={t} label={exerciseTypeLabel(t)} selected={t === type} onPress={() => setType(t)} />
          ))}
        </View>
        <Pressable accessibilityRole="button" onPress={() => setShowAll(!showAll)} style={styles.link}>
          <AppText variant="bodySmall" style={{ color: colors.infoText }}>
            {showAll ? ADD_SESSION.fewer : ADD_SESSION.all}
          </AppText>
        </Pressable>
      </Card>
      <Card style={styles.card}>
        <AppText variant="label">{ADD_SESSION.day}</AppText>
        <ChoiceChips
          label={ADD_SESSION.day}
          items={days.map((d) => ({ value: d, name: journalDayLabel(d, view.today, addDays(view.today, -1)) }))}
          value={day}
          onChange={(v) => v && setDay(v)}
        />
        <AppText variant="label">{ADD_SESSION.duration}</AppText>
        <Stepper
          value={minutes}
          unit="min"
          step={s.stepMinutes}
          min={s.minMinutes}
          max={s.maxMinutes}
          label={ADD_SESSION.duration}
          spokenUnit="minutes"
          onChange={setMinutes}
        />
        <AppText variant="label">{ADD_SESSION.intensity}</AppText>
        <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={ADD_SESSION.intensity}>
          <ChoiceOption label={ADD_SESSION.easy} selected={!intense} onPress={() => setIntense(false)} />
          <ChoiceOption label={ADD_SESSION.hard} selected={intense} onPress={() => setIntense(true)} />
        </View>
      </Card>
      {warning && <RichText variant="bodySmall" text={ADD_SESSION.warning[warning]} style={{ color: colors.mid }} />}
      {failed && <RichText variant="bodySmall" text={ERRORS.save} style={{ color: colors.low }} />}
      <PrimaryButton title={ADD_SESSION.confirm} busy={busy} disabled={type === null} onPress={save} />
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  list: { gap: 8 },
  link: { minHeight: 44, justifyContent: 'center' },
});
