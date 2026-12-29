// Analyse d'une séance pour le programme (lot 7, étape 4 ; DESIGN.md, « Écrans du lot 7 ») : verdict en une phrase, ce
// qui était prévu, quoi garder dans la semaine, puis corriger, rattacher, ajouter la montre ou la note d'effort.
// Sans activité (`planned`) : ce que la séance prévue demande, et ce qui compte à sa place.

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { SecondaryButton } from '@/components/Buttons';
import { Card, Pill } from '@/components/Card';
import { ChoiceOption } from '@/components/ChoiceOption';
import { formatDateTime } from '@/components/format';
import { ListRow, RowGroup } from '@/components/ListRows';
import { Fact, MATCH_COLOR } from '@/components/ProgramViews';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { colors } from '@/components/theme';
import { loadPrograms } from '@/db/program';
import { loadProgramWeek, saveLink, saveMoves, saveReplacement } from '@/db/programData';
import { hasClimb, originalTypeOf, type CorrectedSession } from '@/domain/activityCorrection';
import { dayKey } from '@/domain/dates';
import { exerciseTypeLabel } from '@/domain/exerciseTypes';
import { canReplace, missesGoal, replaceVerdict, tooMuchIntense } from '@/domain/programReplace';
import { moveDays, moveSession, rebalanceChoices, type PlannedState, type ProgramWeekView, type WeekState } from '@/domain/programWeek';
import type { Plan } from '@/domain/program';
import { sessionMinutes } from '@/domain/sessionEffort';
import { isStrengthSession } from '@/domain/strength';
import { correctRow } from '@/domain/texts/activities';
import { ERRORS } from '@/domain/texts/common';
import {
  countsText,
  howText,
  keepText,
  matchFacts,
  MATCH_TEXT,
  matchText,
  minutesText,
  plannedDetail,
  plannedName,
  plannedPill,
  plannedTitle,
  PROGRAM_WEEK,
} from '@/domain/texts/programWeek';
import { hardText, moveLabel, ORGANIZE } from '@/domain/texts/programAdjust';
import { REPLACE, REPLACE_COLOR_KEY, replaceAim, replacementName, replaceText } from '@/domain/texts/programReplace';
import { watchRow } from '@/domain/texts/suunto';

type Data = {
  programId: string;
  plan: Plan;
  view: ProgramWeekView;
  activity: CorrectedSession | null;
  planned: PlannedState | null;
  /** Rattachée à la main (ou détachée). */
  linked: boolean;
};

async function read(id: string | undefined, plannedId: string | undefined): Promise<Data | null> {
  const { active } = await loadPrograms(dayKey(new Date()));
  if (!active) return null;
  // Une séance prévue porte le lundi de sa semaine ; une activité, son heure de début.
  let loaded = await loadProgramWeek(active, plannedId ? plannedId.slice(0, 10) : dayKey(new Date()));
  let activity = loaded?.inputs.activities.find((s) => s.id === id) ?? null;
  if (activity && loaded && ![...loaded.view.current.others, ...loaded.view.current.sessions.map((s) => s.activity)].includes(activity)) {
    loaded = await loadProgramWeek(active, dayKey(activity.start));
    activity = loaded?.inputs.activities.find((s) => s.id === id) ?? null;
  }
  if (!loaded || (id && !activity)) return null;
  const { sessions } = loaded.view.current;
  const planned = sessions.find((s) => (activity ? s.activity?.id === activity.id : s.id === plannedId)) ?? null;
  if (!activity && !planned) return null;
  return { programId: active.id, plan: active.plan, view: loaded.view, activity, planned, linked: !!activity && loaded.inputs.links.has(activity.id) };
}

export default function ProgramSessionScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; planned?: string }>();
  const [data, setData] = useState<Data | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  // Relu au retour d'une correction, d'un import ou d'une note d'effort.
  const refresh = useCallback(() => {
    read(params.id, params.planned)
      .then(setData)
      .catch(() => setError(PROGRAM_WEEK.loadError));
  }, [params.id, params.planned]);
  useFocusEffect(refresh);

  function attach(programId: string, sessionId: string, plannedId: string | null | undefined) {
    save(saveLink(programId, sessionId, plannedId));
  }

  function save(action: Promise<void>) {
    setError(null);
    action.then(refresh).catch(() => setError(ERRORS.save));
  }

  return (
    <Screen bottomInset>
      <BackHeader title={PROGRAM_WEEK.title} onBack={() => router.back()} />
      {data === undefined && !error && <ActivityIndicator color={colors.text} />}
      {data === null && <AppText variant="bodySmall">{PROGRAM_WEEK.notFound}</AppText>}
      {data?.activity ? (
        <Analysis data={data} activity={data.activity} onAttach={attach} />
      ) : (
        data?.planned && (
          <Todo
            planned={data.planned}
            plan={data.plan}
            state={data.view.current}
            onMove={(moves) => save(saveMoves(data.programId, moves))}
            onUndo={() => save(saveReplacement(data.programId, data.planned!.id, null))}
          />
        )
      )}
      {error && <RichText variant="bodySmall" text={error} style={{ color: colors.low }} />}
    </Screen>
  );
}

/** Séance prévue, pas encore faite : ce qu'elle demande, et changer de jour ou l'échanger. */
function Todo({
  planned,
  plan,
  state,
  onMove,
  onUndo,
}: {
  planned: PlannedState;
  plan: Plan;
  state: WeekState;
  onMove: (moves: [string, string][]) => void;
  onUndo: () => void;
}) {
  const router = useRouter();
  const chosen = planned.replacement;
  const result = chosen ? replaceVerdict(planned, chosen) : null;
  const canRebalance =
    !!result && missesGoal(result) && !planned.movedAway && rebalanceChoices(plan, state, planned.id, dayKey(new Date())).length > 0;
  const [choosing, setChoosing] = useState(false);
  const days = moveDays(state, planned.id, dayKey(new Date()));
  const warning = hardText(state.sessions);
  return (
    <>
      <Card style={styles.card}>
        <View style={styles.row}>
          <AppText variant="strong" style={styles.flex}>
            {plannedTitle(planned)}
          </AppText>
          <Pill text={plannedPill(planned)} />
        </View>
        <AppText variant="bodySmall" style={styles.muted}>
          {plannedDetail(planned)}
        </AppText>
        {!chosen && (
          <>
            <AppText variant="label">{PROGRAM_WEEK.how}</AppText>
            <RichText variant="constat" text={howText(planned)} />
            <AppText variant="label">{PROGRAM_WEEK.counts}</AppText>
            <AppText variant="bodySmall">{countsText(planned)}</AppText>
          </>
        )}
      </Card>
      {chosen && result && (
        <Card style={styles.card}>
          <View style={styles.row}>
            <AppText variant="strong" style={styles.flex}>
              {`${REPLACE.replacedBy} : ${replacementName(chosen)}`}
            </AppText>
            <Pill text={REPLACE.verdict[result.verdict]} color={REPLACE_COLOR_KEY[result.verdict] && colors[REPLACE_COLOR_KEY[result.verdict]!]} />
          </View>
          <RichText variant="constat" text={replaceText(planned, chosen, result)} />
          <RichText variant="bodySmall" text={replaceAim(planned, chosen)} />
          {tooMuchIntense(state.sessions, planned.id, chosen, state.extras) && <RichText variant="bodySmall" text={REPLACE.tooIntense} style={{ color: colors.mid }} />}
        </Card>
      )}
      {canRebalance && (
        <SecondaryButton title={REPLACE.rebalance} onPress={() => router.push({ pathname: '/programme-reequilibrer', params: { planned: planned.id } })} />
      )}
      {canReplace(planned) && !planned.passed && (
        <SecondaryButton title={REPLACE.button} onPress={() => router.push({ pathname: '/programme-remplacer', params: { planned: planned.id } })} />
      )}
      {chosen && <SecondaryButton title={REPLACE.undo} onPress={onUndo} />}
      {days.length > 0 && (
        <RowGroup>
          <ListRow row={{ title: ORGANIZE.move, detail: ORGANIZE.moveHelp }} onPress={() => setChoosing(!choosing)} />
        </RowGroup>
      )}
      {choosing && (
        <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={ORGANIZE.move}>
          {days.map(({ day, swapWith }) => (
            <ChoiceOption
              key={day}
              label={moveLabel(day, swapWith)}
              selected={false}
              onPress={() => {
                setChoosing(false);
                onMove(moveSession(state, planned.id, day));
              }}
            />
          ))}
        </View>
      )}
      {warning && <RichText variant="bodySmall" text={warning} />}
    </>
  );
}

function Analysis({ data, activity, onAttach }: { data: Data; activity: CorrectedSession; onAttach: (programId: string, sessionId: string, plannedId: string | null | undefined) => void }) {
  const router = useRouter();
  const [choosing, setChoosing] = useState(false);
  const { planned, view, programId } = data;
  const facts = view.factsOf(activity);
  const verdict = planned?.match?.verdict ?? 'other';
  const strength = isStrengthSession(activity);
  const choose = (plannedId: string | null | undefined) => {
    setChoosing(false);
    onAttach(programId, activity.id, plannedId);
  };
  return (
    <>
      <Card style={styles.card}>
        <View style={styles.row}>
          <AppText variant="strong" style={styles.flex}>
            {exerciseTypeLabel(activity.exerciseType)}
          </AppText>
          <Pill text={MATCH_TEXT[verdict]} color={MATCH_COLOR[verdict]} />
        </View>
        <AppText variant="bodySmall" style={styles.muted}>
          {[formatDateTime(activity.start), minutesText(sessionMinutes(activity)), facts.rpe === null ? '' : `effort ${facts.rpe} sur 10`].filter(Boolean).join(' · ')}
        </AppText>
        <RichText variant="constat" text={matchText(activity, planned, planned?.match ?? null)} />
      </Card>

      <Card style={styles.card}>
        <AppText variant="label">{PROGRAM_WEEK.forProgram}</AppText>
        <Fact label={PROGRAM_WEEK.planned} value={planned ? plannedTitle(planned) : PROGRAM_WEEK.notPlanned} />
        {planned && matchFacts(activity, planned, facts).map((f) => <Fact key={f.label} {...f} />)}
        <RichText variant="bodySmall" text={keepText(view.current)} />
      </Card>

      <RowGroup>
        <ListRow
          row={correctRow(originalTypeOf(activity), activity.originalType !== undefined)}
          onPress={() => router.push({ pathname: '/activite', params: { id: activity.id } })}
        />
        <ListRow
          row={{ title: PROGRAM_WEEK.attach, detail: PROGRAM_WEEK.current(planned ? plannedName(planned) : PROGRAM_WEEK.notPlanned) }}
          onPress={() => setChoosing(!choosing)}
        />
        {(activity.watch || hasClimb(activity.exerciseType)) && (
          <ListRow
            row={watchRow(activity.watch)}
            onPress={() =>
              activity.watch ? router.push({ pathname: '/seance-suunto', params: { id: activity.watch.ids[0] } }) : router.push('/suunto')
            }
          />
        )}
        {strength ? (
          <ListRow row={{ title: PROGRAM_WEEK.sets }} onPress={() => router.push('/seance')} />
        ) : (
          <ListRow
            row={{ title: PROGRAM_WEEK.effort, detail: facts.rpe === null ? PROGRAM_WEEK.noEffort : `${facts.rpe} sur 10` }}
            onPress={() => router.push({ pathname: '/effort', params: { id: activity.id } })}
          />
        )}
      </RowGroup>

      {choosing && (
        <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={PROGRAM_WEEK.attach}>
          {view.current.sessions.map((s) => (
            <ChoiceOption key={s.id} label={plannedName(s)} selected={planned?.id === s.id} onPress={() => choose(s.id)} />
          ))}
          <ChoiceOption label={PROGRAM_WEEK.attachNone} selected={!planned} onPress={() => choose(null)} />
          {data.linked && <ChoiceOption label={PROGRAM_WEEK.attachAuto} selected={false} onPress={() => choose(undefined)} />}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  muted: { color: colors.textMuted },
  list: { gap: 8 },
});
