// Composants du programme (lot 7) : frise des phases, liste « À préparer », lignes « libellé, valeur », pastilles des
// séances et cibles de la phase.

import { Pressable, StyleSheet, View } from 'react-native';

import type { CorrectedSession } from '@/domain/activityCorrection';
import { milestoneState, type MilestoneState, type Plan, type PlanPhase, type PrepItem, type ProgramAnswers } from '@/domain/program';
import type { MatchVerdict, PhaseTargets, PlannedState } from '@/domain/programWeek';
import type { StrengthEntry } from '@/domain/strength';
import { MILESTONE_STATE, milestoneText, phaseAim, PHASES, PREP, PROGRAM } from '@/domain/texts/program';
import type { Change } from '@/domain/texts/programAdjust';
import { plannedDetail, plannedPill, plannedTitle, PROGRAM_WEEK, targetRows } from '@/domain/texts/programWeek';

import { AppText } from './AppText';
import { Card, Pill } from './Card';
import { CheckIcon, ChevronIcon } from './Icons';
import { colors, fonts, radius, TOUCH } from './theme';

export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact} accessible accessibilityLabel={`${label}, ${value}`}>
      <AppText variant="bodySmall" style={styles.factLabel}>
        {label}
      </AppText>
      <AppText variant="bodySmall" style={styles.factValue}>
        {value}
      </AppText>
    </View>
  );
}

export const MATCH_COLOR: Record<MatchVerdict, string | undefined> = {
  equivalent: colors.good,
  partial: colors.mid,
  other: undefined,
  incomplete: colors.infoText,
};

/** Séance prévue de la semaine : but, durée, jour, et pastille. La ligne ouvre l'analyse. */
export function PlannedRow({ session, pain, onPress }: { session: PlannedState; pain?: string; onPress: () => void }) {
  const pill = plannedPill(session);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[plannedTitle(session), plannedDetail(session), pill, pain].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [styles.planned, pressed && { opacity: 0.7 }]}>
      <View style={styles.flex}>
        <AppText style={styles.plannedTitle}>{plannedTitle(session)}</AppText>
        <AppText variant="small">{plannedDetail(session)}</AppText>
      </View>
      {pain && <Pill text={pain} color={colors.mid} />}
      <Pill text={pill} color={session.match ? MATCH_COLOR[session.match.verdict] : undefined} />
      <ChevronIcon size={18} color={colors.textMuted} />
    </Pressable>
  );
}

/** Séance faite en plus du programme : même ligne, avec « En plus ». */
export function ExtraRow({ title, detail, pill = PROGRAM_WEEK.extra, onPress }: { title: string; detail: string; pill?: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${detail}, ${pill}`}
      onPress={onPress}
      style={({ pressed }) => [styles.planned, pressed && { opacity: 0.7 }]}>
      <View style={styles.flex}>
        <AppText style={styles.plannedTitle}>{title}</AppText>
        <AppText variant="small">{detail}</AppText>
      </View>
      <Pill text={pill} color={colors.infoText} />
      <ChevronIcon size={18} color={colors.textMuted} />
    </Pressable>
  );
}

/** « Mes cibles de la phase » : jauges `info`, valeur sur cible à droite. */
export function TargetsCard({ targets }: { targets: PhaseTargets }) {
  const rows = targetRows(targets);
  if (rows.length === 0) return null;
  return (
    <Card style={styles.targets}>
      <AppText variant="label" accessibilityRole="header">
        {PROGRAM_WEEK.targets}
      </AppText>
      {rows.map((r) => (
        <View key={r.label} style={styles.target} accessible accessibilityLabel={`${r.label}, ${r.text}`}>
          <View style={styles.targetHead}>
            <AppText style={styles.targetLabel}>{r.label}</AppText>
            <AppText style={styles.targetValue}>{r.text}</AppText>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.min(100, (100 * r.value) / r.target)}%` }]} />
          </View>
        </View>
      ))}
    </Card>
  );
}

/** « avant → après », comme l'ajustement d'une alerte. */
export function ChangeRow({ label, before, after }: Change) {
  return (
    <View style={styles.change} accessible accessibilityLabel={`${label} : ${before}, puis ${after}`}>
      <AppText variant="bodySmall" style={styles.flex}>
        {label}
      </AppText>
      <AppText variant="bodySmall" style={{ color: colors.textMuted }}>
        {before} →
      </AppText>
      <AppText style={styles.changeAfter}>{after}</AppText>
    </View>
  );
}

const STATE_COLOR: Record<MilestoneState, string | undefined> = {
  done: colors.good,
  todo: undefined,
  missed: colors.mid,
  'no-climb': colors.mid,
  'no-distance': colors.mid,
};

type TimelineProps = {
  plan: Plan;
  answers: ProgramAnswers;
  /** Sorties et séries faites, et jour, pour l'état des étapes ; absents avant le démarrage. */
  progress?: { sessions: readonly CorrectedSession[]; strength: readonly StrengthEntry[]; today: string };
};

export function PlanTimeline({ plan, answers, progress }: TimelineProps) {
  const today = progress?.today ?? '';
  return (
    <View>
      {plan.phases.map((phase, i) => (
        <PhaseItem
          key={phase.key}
          phase={phase}
          aim={phaseAim(phase.key, answers)}
          past={today > phase.end}
          current={today >= phase.start && today <= phase.end}
          last={i === plan.phases.length - 1}>
          {plan.milestones
            .filter((m) => m.phase === phase.key)
            .map((m) => {
              const state = progress ? milestoneState(m, phase.start, progress.sessions, today, progress.strength) : 'todo';
              return (
                <View key={m.id} style={styles.step} accessible accessibilityLabel={`${milestoneText(m)}, ${PROGRAM.before(m.by)}, ${MILESTONE_STATE[state]}`}>
                  <View style={styles.flex}>
                    <AppText variant="bodySmall">{milestoneText(m)}</AppText>
                    <AppText variant="small">{PROGRAM.before(m.by)}</AppText>
                  </View>
                  {progress && <Pill text={MILESTONE_STATE[state]} color={STATE_COLOR[state]} />}
                </View>
              );
            })}
        </PhaseItem>
      ))}
    </View>
  );
}

function PhaseItem(props: { phase: PlanPhase; aim: string; past: boolean; current: boolean; last: boolean; children: React.ReactNode }) {
  const { phase, current, past } = props;
  return (
    <View style={styles.phase}>
      <View style={styles.rail}>
        <View style={[styles.dot, past && styles.dotPast, current && styles.dotCurrent]} />
        {!props.last && <View style={styles.line} />}
      </View>
      <View style={styles.phaseBody}>
        <View style={styles.phaseHead}>
          <AppText variant="strong" style={styles.flex} accessibilityRole="header">
            {PHASES[phase.key].name}
          </AppText>
          {current ? <Pill text={PROGRAM.current} color={colors.infoText} /> : <AppText variant="small">{PROGRAM.weeks(phase.weeks)}</AppText>}
        </View>
        <AppText variant="small">{PROGRAM.phaseDates(phase.start, phase.end)}</AppText>
        <AppText variant="bodySmall" style={styles.soft}>
          {props.aim}
        </AppText>
        {props.children}
      </View>
    </View>
  );
}

/** Cases cochées par moi : un rappel, jamais une vérification. */
export function PrepList({ items, done, onChange }: { items: readonly PrepItem[]; done: readonly PrepItem[]; onChange?: (done: PrepItem[]) => void }) {
  return (
    <Card style={styles.prep}>
      <AppText variant="label" accessibilityRole="header">
        {PROGRAM.prepRow}
      </AppText>
      <AppText variant="bodySmall" style={styles.soft}>
        {PROGRAM.prepHelp}
      </AppText>
      {items.map((item) => {
        const checked = done.includes(item);
        return (
          <Pressable
            key={item}
            accessibilityRole="checkbox"
            accessibilityState={{ checked, disabled: !onChange }}
            accessibilityLabel={PREP[item]}
            disabled={!onChange}
            onPress={() => onChange?.(checked ? done.filter((d) => d !== item) : [...done, item])}
            style={styles.prepRow}>
            <View style={[styles.box, checked && styles.boxOn]}>{checked && <CheckIcon size={16} color={colors.bg} />}</View>
            <AppText style={styles.prepText}>{PREP[item]}</AppText>
          </Pressable>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  soft: { color: colors.textSoft },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  factLabel: { color: colors.textMuted, flexShrink: 1 },
  factValue: { flexShrink: 1, textAlign: 'right', fontFamily: fonts.body500 },
  planned: {
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.control,
    backgroundColor: colors.surfaceAlt,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  plannedTitle: { fontFamily: fonts.body600, fontSize: 14 },
  change: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 30 },
  changeAfter: { fontFamily: fonts.body600, fontSize: 16 },
  targets: { gap: 12 },
  target: { gap: 6 },
  targetHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  targetLabel: { flexShrink: 1, fontSize: 14 },
  targetValue: { fontFamily: fonts.body600, fontSize: 14 },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.info },
  phase: { flexDirection: 'row', gap: 14 },
  rail: { width: 14, alignItems: 'center' },
  dot: { width: 14, height: 14, borderRadius: 7, marginTop: 4, borderWidth: 2, borderColor: colors.bar },
  dotPast: { backgroundColor: colors.bar },
  dotCurrent: { borderColor: colors.info, backgroundColor: colors.info },
  line: { flex: 1, width: 2, backgroundColor: colors.border },
  phaseBody: { flex: 1, gap: 4, paddingBottom: 20 },
  phaseHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  step: {
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  prep: { gap: 6 },
  prepRow: { minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 12 },
  prepText: { flex: 1, fontSize: 14 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.bar, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.info, borderColor: colors.info },
});
