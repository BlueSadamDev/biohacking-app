// Composants du programme (lot 7, étape 3) : frise des phases, liste « À préparer », lignes « libellé, valeur ».

import { Pressable, StyleSheet, View } from 'react-native';

import type { CorrectedSession } from '@/domain/activityCorrection';
import { milestoneState, type MilestoneState, type Plan, type PlanPhase, type PrepItem } from '@/domain/program';
import { SETTINGS } from '@/domain/settings';
import { MILESTONE_STATE, milestoneText, phaseAim, PHASES, PREP, PROGRAM } from '@/domain/texts/program';

import { AppText } from './AppText';
import { Card, Pill } from './Card';
import { CheckIcon } from './Icons';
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

const STATE_COLOR: Record<MilestoneState, string | undefined> = {
  done: colors.good,
  todo: undefined,
  missed: colors.mid,
  'no-climb': colors.mid,
};

type TimelineProps = {
  plan: Plan;
  packKg: number | null;
  legsExcluded: boolean;
  /** Marches faites et jour, pour l'état des étapes ; absents avant le démarrage. */
  progress?: { sessions: readonly CorrectedSession[]; today: string };
};

export function PlanTimeline({ plan, packKg, legsExcluded, progress }: TimelineProps) {
  const today = progress?.today ?? '';
  return (
    <View>
      {plan.phases.map((phase, i) => (
        <PhaseItem
          key={phase.key}
          phase={phase}
          aim={phaseAim(phase.key, packKg, legsExcluded)}
          past={today > phase.end}
          current={today >= phase.start && today <= phase.end}
          last={i === plan.phases.length - 1}>
          {plan.milestones
            .filter((m) => m.phase === phase.key)
            .map((m) => {
              const state = progress ? milestoneState(m, phase.start, progress.sessions, today) : 'todo';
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

export const legsExcludedBy = (pain: string): boolean => SETTINGS.program.legPain.includes(pain);

const styles = StyleSheet.create({
  flex: { flex: 1 },
  soft: { color: colors.textSoft },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  factLabel: { color: colors.textMuted, flexShrink: 1 },
  factValue: { flexShrink: 1, textAlign: 'right', fontFamily: fonts.body500 },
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
