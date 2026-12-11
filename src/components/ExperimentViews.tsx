// Expériences (DESIGN.md, « Écrans du lot 5e ») : carte « Expérience du jour » de l'accueil, pastilles « avec » /
// « sans », carte « Résultat », barres « Avec » / « Sans », question « Consigne d'hier suivie ? » du journal.

import { Pressable, StyleSheet, View } from 'react-native';

import type { Arm, Experiment, ExperimentKind, Metric, Progress } from '@/domain/experiments';
import type { HomeExperiment } from '@/domain/experimentView';
import { periodOn, type Period } from '@/domain/periods';
import { SETTINGS } from '@/domain/settings';
import { countOf } from '@/domain/texts/common';
import {
  countsText,
  EXPERIMENTS,
  HOME_EXPERIMENT,
  instruction,
  JOURNAL_EXPERIMENT,
  periodName,
  RESULT,
  signedValue,
  type PrefillSource,
  type ResultCard,
} from '@/domain/texts/experiments';

import { AppText } from './AppText';
import { SecondaryButton } from './Buttons';
import { WhyLink } from './CoachViews';
import { Gauge } from './Controls';
import { ChoiceChips } from './JournalViews';
import { RichText } from './RichText';
import { colors, fonts, radius, tint, TOUCH } from './theme';

/** Carte « Expérience du jour » (sous l'anneau). `reminder` : heure du rappel du jour (« 13 h 30 »), ou null. */
export function HomeExperimentCard({ home, reminder, onOpen }: { home: HomeExperiment; reminder: string | null; onOpen: () => void }) {
  const { experiment } = home;
  if (home.state === 'finished') {
    return (
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={HOME_EXPERIMENT.finishedA11y}
        onPress={onOpen}
        style={({ pressed }) => [styles.homeCard, pressed && { opacity: 0.7 }]}>
        <AppText style={styles.homeLabel}>{HOME_EXPERIMENT.label}</AppText>
        <RichText variant="constat" text={HOME_EXPERIMENT.finished} />
      </Pressable>
    );
  }
  return (
    <View style={styles.homeCard}>
      <View style={styles.row}>
        <AppText style={styles.homeLabel}>{HOME_EXPERIMENT.label}</AppText>
        {home.state === 'today' && <AppText style={styles.dayOf}>{EXPERIMENTS.dayOf(home.day, home.total)}</AppText>}
      </View>
      {home.state === 'today' && (
        <>
          <RichText variant="constat" text={instruction(experiment.kind, experiment.hour, home.arm, 'today')} />
          <AppText style={styles.soft}>{HOME_EXPERIMENT.drawn(experiment.kind, reminder)}</AppText>
        </>
      )}
      {home.state === 'paused' && (
        <>
          <RichText variant="constat" text={HOME_EXPERIMENT.paused(periodName(home.period.type))} />
          <AppText style={styles.soft}>{HOME_EXPERIMENT.pausedHelp}</AppText>
          {home.longPause && <RichText style={styles.soft} text={EXPERIMENTS.longPause(home.pauseDays)} />}
        </>
      )}
      {home.state === 'not-started' && <AppText variant="constat">{EXPERIMENTS.startsTomorrow}</AppText>}
      {home.state === 'waiting' && <AppText variant="constat">{HOME_EXPERIMENT.waiting}</AppText>}
      <Pressable accessibilityRole="link" onPress={onOpen} hitSlop={8} style={styles.link}>
        <AppText style={styles.linkText}>{HOME_EXPERIMENT.open}</AppText>
      </Pressable>
    </View>
  );
}

/**
 * Carte de l'expérience en cours (Mes expériences, écran de l'expérience) : nom et jour, consigne du jour (ou pause),
 * mesure principale, jauge des jours écoulés, comptages, rappel « pas de coup d'œil », bouton « Arrêter ».
 * Jamais d'effet ni de valeur pendant l'expérience.
 */
export function RunningExperimentCard({
  experiment,
  progress,
  periods,
  today,
  onStop,
  busy,
}: {
  experiment: Experiment;
  progress: Progress;
  periods: readonly Period[];
  today: string;
  onStop: () => void;
  busy: boolean;
}) {
  const { schedule } = progress;
  const started = experiment.start <= today;
  const period = schedule.paused ? periodOn(today, periods) : null;
  const metric = SETTINGS.experiments.definitions[experiment.kind].primary;
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <AppText style={styles.cardLabel}>{EXPERIMENTS.label(experiment.kind, experiment.hour)}</AppText>
        {started && schedule.todayArm !== null && (
          <AppText style={styles.dayOf}>{EXPERIMENTS.dayOf(schedule.assigned, schedule.total)}</AppText>
        )}
      </View>
      {!started ? (
        <AppText variant="constat">{EXPERIMENTS.startsTomorrow}</AppText>
      ) : period ? (
        <RichText variant="constat" text={HOME_EXPERIMENT.paused(periodName(period.type))} />
      ) : schedule.todayArm !== null ? (
        <RichText variant="constat" text={instruction(experiment.kind, experiment.hour, schedule.todayArm, 'today')} />
      ) : (
        <AppText variant="constat">{RESULT.pending}</AppText>
      )}
      {schedule.longPause && <RichText style={styles.soft} text={EXPERIMENTS.longPause(schedule.pauseDays)} />}
      <AppText style={styles.soft}>{EXPERIMENTS.mainMetric(metric)}</AppText>
      <Gauge
        value={schedule.assigned}
        max={schedule.total}
        minLabel="0"
        maxLabel={countOf(schedule.total, 'jour')}
        accessibilityLabel={`${countOf(schedule.assigned, 'jour')} sur ${schedule.total}`}
      />
      <AppText variant="small">{countsText(progress.withDays, progress.withoutDays, progress.removed)}</AppText>
      <AppText variant="small">{EXPERIMENTS.noPeeking}</AppText>
      <SecondaryButton title={EXPERIMENTS.stop} onPress={onStop} busy={busy} />
    </View>
  );
}

/** Pastille « avec » (pleine) ou « sans » (contour), 52 × 24. */
export function ArmPill({ arm }: { arm: Arm }) {
  const on = arm === 'with';
  return (
    <View style={[styles.arm, on ? styles.armWith : styles.armWithout]}>
      <AppText style={[styles.armText, { color: on ? colors.bg : colors.infoText }]}>
        {on ? EXPERIMENTS.armWith : EXPERIMENTS.armWithout}
      </AppText>
    </View>
  );
}

/** Une consigne avec sa pastille (présentation et écran Résultat). */
export function ArmRule({ kind, hour, arm }: { kind: ExperimentKind; hour: number | null; arm: Arm }) {
  return (
    <View style={styles.rule}>
      <ArmPill arm={arm} />
      <RichText variant="bodySmall" style={styles.flex} text={instruction(kind, hour, arm, 'rule')} />
    </View>
  );
}

const TONES: Record<ResultCard['tone'], string | null> = {
  good: colors.good,
  info: colors.info,
  mid: colors.mid,
  neutral: null,
  outline: null,
};

/** Pastille d'état d'un résultat. */
export function ResultPill({ label, tone }: { label: string; tone: ResultCard['tone'] }) {
  const color = TONES[tone];
  return (
    <View
      style={[
        styles.pill,
        color ? { backgroundColor: tint(color) } : tone === 'neutral' ? { backgroundColor: colors.surfaceAlt } : styles.pillOutline,
      ]}>
      <AppText style={[styles.pillText, { color: color ?? (tone === 'outline' ? colors.textSoft : colors.textMuted) }]}>{label}</AppText>
    </View>
  );
}

/** Carte « Résultat » : constat, fourchette et certitude, action (ou encadré « à confirmer »). */
export function ResultCardView({ card, onWhy }: { card: ResultCard; onWhy?: () => void }) {
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <AppText style={styles.cardLabel}>{RESULT.title}</AppText>
        <ResultPill label={card.pill} tone={card.tone} />
      </View>
      <RichText variant="constat" text={card.finding} />
      {(card.range || card.certainty) && (
        <AppText style={styles.soft}>{[card.range, card.certainty].filter(Boolean).join(' ')}</AppText>
      )}
      {card.warnings.map((w) => (
        <View key={w} style={styles.warning}>
          <AppText style={styles.warningText}>{w}</AppText>
        </View>
      ))}
      {card.action && <RichText style={styles.action} text={card.action} />}
      {/* « Pourquoi ? » du coach (étape 4), masqué sans modèle installé. */}
      {onWhy && <WhyLink onPress={onWhy} />}
    </View>
  );
}

/** Barres « Avec » / « Sans » : écart moyen à la norme de chaque groupe. */
export function ResultBars({ metric, withMean, withoutMean }: { metric: Metric; withMean: number; withoutMean: number }) {
  const max = Math.max(Math.abs(withMean), Math.abs(withoutMean), 1);
  const bar = (label: string, value: number, color: string) => (
    <View style={styles.barRow} accessible accessibilityLabel={`${label} : ${signedValue(metric, value)}`}>
      <AppText style={styles.barLabel}>{label}</AppText>
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${(Math.abs(value) / max) * 100}%`, backgroundColor: color }]} />
      </View>
      <AppText style={styles.barValue}>{signedValue(metric, value)}</AppText>
    </View>
  );
  return (
    <View style={styles.card}>
      <AppText style={styles.cardLabel}>{RESULT.barsTitle(metric)}</AppText>
      {bar(RESULT.barWith, withMean, colors.bar)}
      {bar(RESULT.barWithout, withoutMean, colors.info)}
      <AppText variant="small">{RESULT.barsHelp}</AppText>
    </View>
  );
}

/** Journal du matin : « Consigne d'hier suivie ? », pré-remplie quand l'app peut le savoir. */
export function ExperimentQuestion({
  kind,
  hour,
  arm,
  title,
  value,
  source,
  onChange,
}: {
  kind: ExperimentKind;
  hour: number | null;
  arm: Arm;
  /** « Consigne d’hier suivie ? » ou « Consigne du 3 décembre suivie ? ». */
  title: string;
  value: boolean | null;
  /** Origine du pré-remplissage ; null : réponse saisie à la main (ou pas de réponse). */
  source: PrefillSource;
  onChange: (v: boolean | null) => void;
}) {
  return (
    <View style={styles.question}>
      <AppText style={styles.homeLabel}>{JOURNAL_EXPERIMENT.label(kind)}</AppText>
      <AppText style={styles.questionTitle}>{title}</AppText>
      <AppText style={styles.soft}>{instruction(kind, hour, arm, 'yesterday')}</AppText>
      <ChoiceChips
        items={[
          { value: 'yes', name: JOURNAL_EXPERIMENT.yes },
          { value: 'no', name: JOURNAL_EXPERIMENT.no },
        ]}
        value={value === null ? null : value ? 'yes' : 'no'}
        onChange={(v) => onChange(v === null ? null : v === 'yes')}
        label={title}
      />
      {/* Réponse saisie à la main : pas de ligne d'aide. */}
      {(value === null || source !== null) && <AppText variant="small">{JOURNAL_EXPERIMENT.help(value === null ? null : source)}</AppText>}
    </View>
  );
}

const styles = StyleSheet.create({
  homeCard: {
    backgroundColor: tint(colors.info),
    borderWidth: 1,
    borderColor: tint(colors.info, 0.4),
    borderRadius: radius.card,
    padding: 16,
    gap: 8,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  homeLabel: {
    fontFamily: fonts.body500,
    fontSize: 12,
    color: colors.infoText,
    textTransform: 'uppercase',
    letterSpacing: 12 * 0.08,
  },
  dayOf: { fontFamily: fonts.body400, fontSize: 12, color: colors.textSoft },
  soft: { fontFamily: fonts.body400, fontSize: 13, color: colors.textSoft },
  link: { minHeight: TOUCH, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { fontFamily: fonts.body600, fontSize: 13, color: colors.infoText },
  arm: { width: 52, height: 24, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  armWith: { backgroundColor: colors.info },
  armWithout: { borderWidth: 1, borderColor: colors.info },
  armText: { fontFamily: fonts.body600, fontSize: 12 },
  rule: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  flex: { flex: 1 },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, gap: 10 },
  cardLabel: { fontFamily: fonts.body600, fontSize: 12, color: colors.infoText, flexShrink: 1 },
  pill: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  pillOutline: { borderWidth: 1, borderColor: colors.border },
  pillText: { fontFamily: fonts.body600, fontSize: 12 },
  action: { fontSize: 14 },
  warning: { backgroundColor: tint(colors.mid), borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12 },
  warningText: { fontFamily: fonts.body500, fontSize: 13, color: colors.mid },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  barLabel: { width: 40, fontFamily: fonts.body500, fontSize: 13, color: colors.textSoft },
  barTrack: { flex: 1, height: 10, borderRadius: 5, backgroundColor: colors.track, overflow: 'hidden' },
  barFill: { height: 10, borderRadius: 5 },
  barValue: { minWidth: 64, textAlign: 'right', fontFamily: fonts.display600, fontSize: 15, color: colors.text },
  question: {
    backgroundColor: tint(colors.info, 0.1),
    borderWidth: 1,
    borderColor: colors.info,
    borderRadius: radius.card,
    padding: 16,
    gap: 8,
  },
  questionTitle: { fontFamily: fonts.body600, fontSize: 15, color: colors.text },
});
