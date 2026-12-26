// « Organiser ma semaine » (lot 7, étape 5 ; DESIGN.md, « Écrans du lot 7 ») : mes jours, le week-end gardé pour
// l'endurance, le jour long. Vaut à partir du lundi qui vient : les semaines passées et celle en cours ne changent pas.

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { AppText } from '@/components/AppText';
import { PrimaryButton } from '@/components/Buttons';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { colors } from '@/components/theme';
import { usePrograms } from '@/components/usePrograms';
import { WeekPicker, type WeekChoice } from '@/components/WeekPicker';
import { updateProgram, type StoredProgram } from '@/db/program';
import { layoutFrom, nextMonday } from '@/domain/program';
import { ERRORS } from '@/domain/texts/common';
import { PROGRAM } from '@/domain/texts/program';
import { ORGANIZE } from '@/domain/texts/programAdjust';

export default function OrganizeScreen() {
  const router = useRouter();
  const { view, error } = usePrograms();
  return (
    <Screen bottomInset>
      <BackHeader title={ORGANIZE.title} onBack={() => router.back()} />
      {error && !view && <AppText variant="bodySmall">{PROGRAM.loadError}</AppText>}
      {!view && !error && <ActivityIndicator color={colors.text} />}
      {view && (view.active ? <Form program={view.active} from={nextMonday(view.today)} /> : <AppText variant="bodySmall">{PROGRAM.notFound}</AppText>)}
    </Screen>
  );
}

function Form({ program, from }: { program: StoredProgram; from: string }) {
  const router = useRouter();
  const { answers, plan } = program;
  const [choice, setChoice] = useState<WeekChoice>({ weekdays: answers.weekdays, longDay: answers.longDay, weekendEndurance: !!answers.weekendEndurance });
  const long = answers.goal !== 'strength';
  const longDay = long ? choice.longDay : choice.weekdays[0];
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save() {
    if (longDay === undefined) return;
    setBusy(true);
    setFailed(false);
    const next = { ...answers, ...choice, longDay };
    try {
      await updateProgram(program.id, next, { ...plan, layouts: [...plan.layouts.filter((l) => l.from < from), layoutFrom(next, from)] });
      router.back();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <>
      <WeekPicker value={choice} onChange={setChoice} long={long} />
      <AppText variant="small">{ORGANIZE.from(from)}</AppText>
      {failed && <RichText variant="bodySmall" text={ERRORS.save} style={{ color: colors.low }} />}
      <PrimaryButton title={ORGANIZE.save} busy={busy} disabled={choice.weekdays.length < 2 || longDay === undefined} onPress={save} />
    </>
  );
}
