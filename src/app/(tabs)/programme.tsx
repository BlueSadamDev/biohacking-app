// Onglet Programme (lot 7, étape 3 ; DESIGN.md, « Écrans du lot 7 ») : jours restants, phase, semaine en cours, puis
// deux lignes vers le rétroplanning et « À préparer ». Sans programme : une phrase et un bouton.
// Les séances de la semaine, les cibles et le verdict arrivent à l'étape 4.

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { PrimaryButton, SecondaryButton } from '@/components/Buttons';
import { Card } from '@/components/Card';
import { ListRow, RowGroup, Section } from '@/components/ListRows';
import { Fact } from '@/components/ProgramViews';
import { RichText } from '@/components/RichText';
import { Screen } from '@/components/Screen';
import { colors } from '@/components/theme';
import { usePrograms, type ProgramsView } from '@/components/usePrograms';
import { deleteDraft, saveDraft, type StoredProgram } from '@/db/program';
import { loadBaseline } from '@/db/programData';
import { milestoneState, prepItems, programNow, suggestedHours, weekSessions, type PlanWeek } from '@/domain/program';
import { ERRORS, hoursMinutes } from '@/domain/texts/common';
import { fullDate, milestoneText, PROGRAM, weekTypeText } from '@/domain/texts/program';

export default function ProgramScreen() {
  const router = useRouter();
  const { view, error, refresh } = usePrograms();
  const [failed, setFailed] = useState(false);

  async function create() {
    setFailed(false);
    try {
      // Prérempli avec ce qu'Aube connaît déjà.
      const baseline = await loadBaseline();
      await saveDraft({ hours: suggestedHours(baseline) });
      router.push('/programme-questions');
    } catch {
      setFailed(true);
    }
  }

  function confirmDiscard() {
    Alert.alert(PROGRAM.discardTitle, PROGRAM.discardHelp, [
      { text: PROGRAM.cancel, style: 'cancel' },
      {
        text: PROGRAM.discard,
        style: 'destructive',
        onPress: () =>
          deleteDraft()
            .then(refresh)
            .catch(() => setFailed(true)),
      },
    ]);
  }

  return (
    <Screen>
      <AppText variant="title" accessibilityRole="header">
        {PROGRAM.title}
      </AppText>
      {error && !view && <AppText variant="bodySmall">{PROGRAM.loadError}</AppText>}
      {!view && !error && <ActivityIndicator color={colors.text} />}
      {view?.active && <ActiveProgram program={view.active} view={view} />}
      {view && !view.active && view.draft && (
        <Card style={styles.card}>
          <AppText variant="label">{PROGRAM.draftTitle}</AppText>
          <AppText variant="strong">{view.draft.name?.trim() || PROGRAM.create}</AppText>
          <AppText variant="bodySmall" style={styles.soft}>
            {PROGRAM.draftHelp}
          </AppText>
          <PrimaryButton title={PROGRAM.resume} onPress={() => router.push('/programme-questions')} />
          <SecondaryButton title={PROGRAM.discard} color={colors.low} onPress={confirmDiscard} />
        </Card>
      )}
      {view && !view.active && !view.draft && (
        <>
          <AppText style={styles.soft}>{PROGRAM.empty}</AppText>
          <PrimaryButton title={PROGRAM.create} onPress={create} />
        </>
      )}
      {failed && <RichText variant="bodySmall" text={ERRORS.save} style={{ color: colors.low }} />}
      {view && view.past.length > 0 && (
        <Section title={PROGRAM.past}>
          <RowGroup>
            {view.past.map((p) => (
              <ListRow
                key={p.id}
                row={{ title: p.answers.name, detail: fullDate(p.plan.goal) }}
                onPress={() => router.push({ pathname: '/programme-plan', params: { id: p.id } })}
              />
            ))}
          </RowGroup>
        </Section>
      )}
    </Screen>
  );
}

function ActiveProgram({ program, view }: { program: StoredProgram; view: ProgramsView }) {
  const router = useRouter();
  const { plan, answers } = program;
  const now = programNow(plan, view.today);
  const next = plan.milestones.find((m) => {
    const phase = plan.phases.find((p) => p.key === m.phase);
    return m.by >= view.today && phase && milestoneState(m, phase.start, view.sessions, view.today) !== 'done';
  });
  const items = prepItems(answers);
  const done = items.filter((i) => program.prep.includes(i)).length;
  const open = () => router.push({ pathname: '/programme-plan', params: { id: program.id } });
  const week = now.state === 'running' ? now.week : now.state === 'before' ? plan.weeks[0] : null;

  return (
    <>
      <View style={styles.head}>
        <AppText variant="strong" style={styles.name}>
          {answers.name}
        </AppText>
        <AppText variant="detailValue" accessibilityLabel={'days' in now ? PROGRAM.countdownA11y(now.days) : PROGRAM.goalDay}>
          {'days' in now ? PROGRAM.countdown(now.days) : PROGRAM.goalDay}
        </AppText>
        <AppText variant="bodySmall" style={{ color: colors.textMuted }}>
          {now.state === 'running'
            ? PROGRAM.weekOf(now.week.phase, now.index, plan.weeks.length)
            : now.state === 'before'
              ? PROGRAM.startsOn(plan.start)
              : fullDate(plan.goal)}
        </AppText>
      </View>
      {now.state === 'goal-day' && <RichText variant="constat" text={PROGRAM.goalDayText} />}
      {week && (
        <Card style={styles.card}>
          <AppText variant="label">{now.state === 'before' ? PROGRAM.firstWeek : PROGRAM.thisWeek}</AppText>
          <RichText variant="constat" text={weekText(week)} />
          {!week.unavailable && (
            <>
              <Fact label={PROGRAM.weekTotal} value={hoursMinutes(week.minutes)} />
              <Fact label={PROGRAM.weekLong} value={hoursMinutes(week.longMinutes)} />
              {!week.light && week.phase !== 'taper' && <Fact label={PROGRAM.weekType} value={weekTypeText(weekSessions(answers))} />}
            </>
          )}
        </Card>
      )}
      <RowGroup>
        <ListRow row={{ title: PROGRAM.planRow, detail: next ? PROGRAM.nextStep(milestoneText(next), next.by) : PROGRAM.noStep }} onPress={open} />
        <ListRow row={{ title: PROGRAM.prepRow, detail: PROGRAM.prepDone(done, items.length) }} onPress={open} />
      </RowGroup>
    </>
  );
}

function weekText(week: PlanWeek): string {
  if (week.unavailable) return PROGRAM.unavailable;
  if (week.phase === 'taper') return PROGRAM.taper;
  if (week.light) return PROGRAM.light;
  return week.relief ? PROGRAM.relief : PROGRAM.normal;
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  head: { gap: 2 },
  name: { fontSize: 20 },
  soft: { color: colors.textSoft },
});
