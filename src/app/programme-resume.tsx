// Résumé et avis (lot 7, étape 3 ; DESIGN.md, « Écrans du lot 7 ») : avis d'Aube et sa raison, réponses, rétroplanning
// proposé. Rien ne démarre avant « Démarrer le programme » ; aucun plan sans l'accord d'un médecin quand il en faut un.

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { PrimaryButton, SecondaryButton } from '@/components/Buttons';
import { Card, Pill } from '@/components/Card';
import { ChangeRow, Fact, legsExcludedBy, PlanTimeline } from '@/components/ProgramViews';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { colors, fonts, radius, tint, TOUCH } from '@/components/theme';
import { loadPrograms, saveDraft, startProgram } from '@/db/program';
import { loadBaseline } from '@/db/programData';
import { dayKey } from '@/domain/dates';
import { exerciseTypeLabel } from '@/domain/exerciseTypes';
import { buildPlan, completeAnswers, extraHours, feasibility, weekSessions, type Plan, type SummitAnswers } from '@/domain/program';
import { longestOuting } from '@/domain/programAdjust';
import { countOf, ERRORS, hoursMinutes, joinList } from '@/domain/texts/common';
import { HOURS } from '@/domain/texts/programAdjust';
import { fullDate, gainText, PROGRAM, reasonText, RELIEF_TEXT, WEEKDAYS, weekTypeText } from '@/domain/texts/program';

type Summary = {
  answers: SummitAnswers | null;
  plan: Plan | null;
  updating: boolean;
  /** Heures au-delà de ma limite dont le plan aurait besoin, et le plan qu'elles donnent. */
  more: { hours: number; plan: Plan } | null;
};
const VERDICT_COLOR = { realistic: colors.good, tight: colors.mid, unlikely: colors.low } as const;

export default function SummaryScreen() {
  const router = useRouter();
  const [view, setView] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => {
    (async () => {
      const today = dayKey(new Date());
      const [programs, baseline] = await Promise.all([loadPrograms(today), loadBaseline()]);
      const answers = programs.draft && completeAnswers(programs.draft);
      const build = (a: SummitAnswers) => buildPlan(a, baseline, today);
      const hours = answers && extraHours(answers, build);
      const longer = answers && hours ? build({ ...answers, hours }) : null;
      setView({
        answers,
        plan: answers && build(answers),
        updating: programs.active !== null,
        more: hours && longer ? { hours, plan: longer } : null,
      });
    })().catch(() => setError(PROGRAM.loadError));
  }, []);
  useFocusEffect(refresh);

  /** Accepter plus d'heures : la réponse du questionnaire change, le plan est recalculé. */
  function acceptHours(answers: SummitAnswers, hours: number) {
    setError(null);
    saveDraft({ ...answers, hours })
      .then(refresh)
      .catch(() => setError(ERRORS.save));
  }

  async function start(answers: SummitAnswers, plan: Plan) {
    setBusy(true);
    setError(null);
    try {
      await startProgram(answers, plan);
      router.dismissTo('/programme');
    } catch {
      setError(ERRORS.save);
      setBusy(false);
    }
  }

  const answers = view?.answers;
  const plan = view?.plan;
  const blocked = !!answers && !answers.medicalOk;
  return (
    <Screen bottomInset>
      <BackHeader title={PROGRAM.summaryTitle} onBack={() => router.back()} />
      {!view && !error && <ActivityIndicator color={colors.text} />}
      {view && !answers && <AppText>{PROGRAM.incomplete}</AppText>}
      {blocked && (
        <Card style={styles.card}>
          <AppText variant="label">{PROGRAM.blockedTitle}</AppText>
          <RichText variant="constat" text={PROGRAM.blocked} />
          <PrimaryButton title={PROGRAM.blockedButton} onPress={() => router.replace({ pathname: '/programme-questions', params: { question: 'medical' } })} />
        </Card>
      )}
      {answers && !plan && <AppText>{PROGRAM.badDate}</AppText>}
      {answers && plan && !blocked && <Opinion answers={answers} plan={plan} />}
      {answers && plan && !blocked && view.more && (
        <Card style={styles.card}>
          <AppText variant="label">{HOURS.title}</AppText>
          <RichText variant="bodySmall" text={HOURS.text(view.more.hours, answers.hours)} />
          <ChangeRow label={PROGRAM.longest} before={hoursMinutes(longestOuting(plan))} after={hoursMinutes(longestOuting(view.more.plan))} />
          <SecondaryButton title={HOURS.accept(view.more.hours)} onPress={() => acceptHours(answers, view.more!.hours)} />
          <AppText variant="small">{HOURS.keep(answers.hours)}</AppText>
        </Card>
      )}
      {answers && <Answers answers={answers} onEdit={() => router.replace('/programme-questions')} />}
      {answers && plan && !blocked && (
        <>
          <Card style={styles.card}>
            <AppText variant="label">{PROGRAM.result}</AppText>
            <Fact label={PROGRAM.weekType} value={weekTypeText(weekSessions(answers))} />
            {plan.weeks.some((w) => w.light) && <Fact label={PROGRAM.lightWeeks} value={PROGRAM.lightWeeksValue} />}
            <Fact label={PROGRAM.longest} value={hoursMinutes(longestOuting(plan))} />
          </Card>
          <PlanTimeline plan={plan} packKg={answers.packKg} legsExcluded={legsExcludedBy(answers.pain)} />
          {answers.pain !== 'none' && <RichText variant="bodySmall" text={PROGRAM.painAdvice} />}
        </>
      )}
      {error && <RichText variant="bodySmall" text={error} style={{ color: colors.low }} />}
      {answers && plan && !blocked && (
        <PrimaryButton title={view?.updating ? PROGRAM.update : PROGRAM.start} busy={busy} onPress={() => start(answers, plan)} />
      )}
      {view && !answers && <PrimaryButton title={PROGRAM.change} onPress={() => router.replace('/programme-questions')} />}
      {view && <SecondaryButton title={PROGRAM.keep} disabled={busy} onPress={() => router.dismissTo('/programme')} />}
      {answers && plan && !blocked && (
        <AppText variant="small">
          {PROGRAM.disclaimer}
          {answers.guide === 'yes' ? ` ${PROGRAM.disclaimerGuide}` : ''}
        </AppText>
      )}
    </Screen>
  );
}

function Opinion({ answers, plan }: { answers: SummitAnswers; plan: Plan }) {
  const opinion = feasibility(answers, plan.weeks.length);
  const gain = gainText(opinion);
  return (
    <View style={styles.opinion}>
      <View style={styles.row}>
        <AppText variant="label" style={styles.flex}>
          {PROGRAM.opinion}
        </AppText>
        <Pill text={PROGRAM.verdict[opinion.verdict]} color={VERDICT_COLOR[opinion.verdict]} />
      </View>
      <RichText variant="constat" text={reasonText(answers, plan.weeks.length, opinion.limits)} />
      {gain && <AppText variant="bodySmall">{gain}</AppText>}
    </View>
  );
}

function Answers({ answers: a, onEdit }: { answers: SummitAnswers; onEdit: () => void }) {
  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <AppText variant="label" style={styles.flex}>
          {PROGRAM.answers}
        </AppText>
        <Pressable accessibilityRole="button" onPress={onEdit} style={styles.edit}>
          <AppText style={styles.editText}>{PROGRAM.change}</AppText>
        </Pressable>
      </View>
      <Fact label="Objectif" value={a.altitudeM === null ? a.name : `${a.name}, ${a.altitudeM} m`} />
      <Fact label="Date" value={fullDate(a.date)} />
      <Fact label="Durée et montée" value={`${countOf(a.days, 'jour')}, ${a.climbM} m le plus gros jour`} />
      <Fact label="Temps disponible" value={`${a.hours} h, ${countOf(a.weekdays.length, 'jour')} par semaine`} />
      <Fact label="Jour long" value={WEEKDAYS[a.longDay]} />
      {a.weekendEndurance && <Fact label="Week-end" value="Gardé pour l’endurance" />}
      <Fact label="Week-ends en relief" value={RELIEF_TEXT[a.relief]} />
      {a.kept.length > 0 && <Fact label="Activités gardées" value={joinList(a.kept.map(exerciseTypeLabel))} />}
      {a.unavailable.length > 0 && <Fact label="Indisponible" value={countOf(a.unavailable.length, 'semaine')} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  opinion: { backgroundColor: tint(colors.info), borderRadius: radius.card, padding: 16, gap: 10 },
  edit: { minHeight: TOUCH, minWidth: TOUCH, justifyContent: 'center', alignItems: 'flex-end' },
  editText: { fontFamily: fonts.body600, fontSize: 13, color: colors.infoText },
});
