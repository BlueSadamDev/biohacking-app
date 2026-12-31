// Onglet Programme (lot 7 ; DESIGN.md, « Écrans du lot 7 ») : verdict et jours restants, séances de la semaine, cibles de
// la phase, puis deux lignes vers le rétroplanning et « À préparer ». Sans programme : une phrase et un bouton.

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import { scheduleMorningNotifications } from '@/background/morningNotification';
import { AppText } from '@/components/AppText';
import { ChevronRow, PrimaryButton, SecondaryButton } from '@/components/Buttons';
import { Card, Pill } from '@/components/Card';
import { formatDateTime } from '@/components/format';
import { journalDayLabel } from '@/components/JournalViews';
import { ListRow, RowGroup, Section } from '@/components/ListRows';
import { PainProgramCard } from '@/components/PainProgramCard';
import { SwapCard } from '@/components/SwapCard';
import { ExtraRow, PlannedRow, TargetsCard } from '@/components/ProgramViews';
import { RichText } from '@/components/RichText';
import { Screen } from '@/components/Screen';
import { colors, radius, tint } from '@/components/theme';
import { usePrograms, type ProgramsView } from '@/components/usePrograms';
import { loadActivePains } from '@/db/pain';
import { deleteDraft, saveDraft, type StoredProgram } from '@/db/program';
import { loadBaseline, removeAdded } from '@/db/programData';
import { loadProgramSynthesis, type LoadedSynthesis } from '@/db/sportReviewData';
import { answerSwap } from '@/db/swapData';
import { addDays, dayKey } from '@/domain/dates';
import { exerciseTypeLabel } from '@/domain/exerciseTypes';
import type { ActivePain } from '@/domain/pain';
import { goalOf, milestoneState, prepItems, programNow, suggestedHours } from '@/domain/program';
import { programPain } from '@/domain/programPain';
import { extraWarning, weekRows } from '@/domain/programWeek';
import { sessionMinutes } from '@/domain/sessionEffort';
import { ERRORS } from '@/domain/texts/common';
import { PAIN_ZONE_NAMES } from '@/domain/texts/pain';
import { ADD_SESSION } from '@/domain/texts/programExtra';
import { fullDate, milestoneText, PROGRAM } from '@/domain/texts/program';
import { ADJUST, adjustReason, ORGANIZE } from '@/domain/texts/programAdjust';
import { REVIEW } from '@/domain/texts/sportReview';
import { extraWarningText, minutesText, VERDICT_TEXT, weekCount, weekText } from '@/domain/texts/programWeek';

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
      {view?.active && <ActiveProgram program={view.active} view={view} refresh={refresh} />}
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

const VERDICT_COLOR = { 'on-track': colors.good, late: colors.mid, review: colors.low } as const;

function ActiveProgram({ program, view, refresh }: { program: StoredProgram; view: ProgramsView; refresh: () => void }) {
  const router = useRouter();
  const { plan, answers } = program;
  const now = programNow(plan, view.today);
  const next = plan.milestones.find((m) => {
    const phase = plan.phases.find((p) => p.key === m.phase);
    return m.by >= view.today && phase && milestoneState(m, phase.start, view.sessions, view.today, view.strength) !== 'done';
  });
  const items = prepItems(answers);
  const done = items.filter((i) => program.prep.includes(i)).length;
  const open = () => router.push({ pathname: '/programme-plan', params: { id: program.id } });
  const { week } = view;
  const warning = week ? extraWarningText(extraWarning(week.current)) : null;
  // Synthèse de la semaine finie (lot 8) : recalculée à chaque ouverture, absente en cas d'échec.
  const [last, setLast] = useState<LoadedSynthesis | null>(null);
  // Gênes en cours (lot 11), relues à chaque retour : le journal a pu changer.
  const [pains, setPains] = useState<ActivePain[]>([]);
  useFocusEffect(
    useCallback(() => {
      loadActivePains(dayKey(new Date()))
        .then(setPains)
        .catch(() => setPains([]));
      loadProgramSynthesis()
        .then(setLast)
        .catch(() => setLast(null));
    }, []),
  );

  const pain = week && pains.length > 0 && !week.paused && now.state !== 'goal-day' ? programPain(week.current.sessions, pains, view.today) : null;

  function confirmRemove(id: string) {
    Alert.alert(ADD_SESSION.removeTitle, undefined, [
      { text: ADD_SESSION.keep, style: 'cancel' },
      { text: ADD_SESSION.remove, style: 'destructive', onPress: () =>
          removeAdded(id)
            .then(() => {
              refresh();
              return scheduleMorningNotifications();
            })
            .catch(() => undefined),
      },
    ]);
  }

  return (
    <>
      <View style={styles.head}>
        <View style={styles.row}>
          <AppText variant="strong" style={[styles.name, styles.flex]}>
            {answers.name}
          </AppText>
          {now.state === 'running' && week?.verdict && !week.paused && <Pill text={VERDICT_TEXT[week.verdict]} color={VERDICT_COLOR[week.verdict]} />}
        </View>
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
      {now.state === 'goal-day' && <RichText variant="constat" text={PROGRAM.goalDayText[goalOf(answers)]} />}
      {view.adjustment && (
        <View style={styles.proposal}>
          <AppText variant="label" style={{ color: colors.infoText }}>
            {ADJUST.title[view.adjustment.kind]}
          </AppText>
          <RichText variant="bodySmall" text={adjustReason(view.adjustment, answers.hours)} />
          <SecondaryButton title={ADJUST.see} onPress={() => router.push('/programme-ajustement')} />
        </View>
      )}
      {last && (
        <Card style={styles.card}>
          <AppText variant="label" accessibilityRole="header">
            {REVIEW.synthesisCard}
          </AppText>
          <RichText variant="bodySmall" text={last.synthesis.headline} />
          {last.synthesis.todo && <RichText variant="bodySmall" text={REVIEW.synthesisTodo(last.synthesis.todo)} />}
          <ChevronRow label={REVIEW.synthesisOpen} onPress={() => router.push('/programme-bilan')} />
        </Card>
      )}
      {view.swap && (
        <SwapCard
          offer={view.swap}
          onAnswer={(accept) =>
            answerSwap(program.id, view.swap!, view.today, accept)
              .then(() => {
                refresh();
                return scheduleMorningNotifications();
              })
              .catch(() => undefined)
          }
        />
      )}
      {pain && <PainProgramCard pain={pain} onReplace={(planned) => router.push({ pathname: '/programme-remplacer', params: { planned, pain: '1' } })} />}
      {week && now.state !== 'goal-day' && (
        <Card style={styles.card}>
          <View style={styles.row}>
            <AppText variant="label" style={styles.flex} accessibilityRole="header">
              {now.state === 'before' ? PROGRAM.firstWeek : PROGRAM.thisWeek}
            </AppText>
            <AppText variant="small">{weekCount(week.current)}</AppText>
          </View>
          <RichText variant="constat" text={weekText(week, view.today)} />
          {weekRows(week.current).map((row) =>
            'added' in row ? (
              <ExtraRow
                key={row.added.id}
                title={exerciseTypeLabel(row.added.type)}
                detail={`${journalDayLabel(row.added.day, view.today, addDays(view.today, -1))} · ${ADD_SESSION.detail(minutesText(row.added.minutes), row.added.intense)}`}
                pill={row.added.activity ? ADD_SESSION.done : row.added.day < view.today ? ADD_SESSION.missed : ADD_SESSION.pill}
                onPress={() =>
                  row.added.activity ? router.push({ pathname: '/programme-seance', params: { id: row.added.activity.id } }) : confirmRemove(row.added.id)
                }
              />
            ) : 'session' in row ? (
              <PlannedRow
                key={row.session.id}
                session={row.session}
                pain={pain?.flagged.has(row.session.id) ? PAIN_ZONE_NAMES[pain.flagged.get(row.session.id)!] : undefined}
                onPress={() =>
                  router.push({ pathname: '/programme-seance', params: row.session.activity ? { id: row.session.activity.id } : { planned: row.session.id } })
                }
              />
            ) : (
              <ExtraRow
                key={row.extra.id}
                title={exerciseTypeLabel(row.extra.exerciseType)}
                detail={`${formatDateTime(row.extra.start)} · ${minutesText(sessionMinutes(row.extra))}`}
                onPress={() => router.push({ pathname: '/programme-seance', params: { id: row.extra.id } })}
              />
            ),
          )}
          {warning && <RichText variant="bodySmall" text={warning} style={{ color: colors.mid }} />}
          {now.state === 'running' && <SecondaryButton title={ADD_SESSION.button} onPress={() => router.push('/programme-ajouter')} />}
        </Card>
      )}
      {now.state === 'running' && week && <TargetsCard targets={week.targets} />}
      <RowGroup>
        <ListRow row={{ title: PROGRAM.planRow, detail: next ? PROGRAM.nextStep(milestoneText(next), next.by) : PROGRAM.noStep }} onPress={open} />
        <ListRow row={{ title: ORGANIZE.title, detail: answers.goal === 'strength' ? ORGANIZE.rowDays : ORGANIZE.row }} onPress={() => router.push('/programme-semaine')} />
        <ListRow row={{ title: PROGRAM.prepRow, detail: PROGRAM.prepDone(done, items.length) }} onPress={open} />
      </RowGroup>
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  head: { gap: 2 },
  proposal: { backgroundColor: tint(colors.info), borderRadius: radius.card, padding: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  name: { fontSize: 20 },
  soft: { color: colors.textSoft },
});
