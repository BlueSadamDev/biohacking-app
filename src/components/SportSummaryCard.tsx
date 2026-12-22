// Résumé de la semaine, en tête de l'onglet Sport (refonte, étape 3) : séances et zone 2 avec leur jauge, puis la
// charge en une phrase, sans conseil. Un toucher ouvre « Ta semaine ».

import { Pressable, StyleSheet, View } from 'react-native';

import type { SportWeek } from '@/db/sportData';
import type { LoadSummary } from '@/domain/load';
import { loadLine, SPORT_ROWS, zone2Shown } from '@/domain/texts/sportRows';

import { AppText } from './AppText';
import { ChevronIcon } from './Icons';
import { colors, fonts, radius } from './theme';

function Goal({ label, value, target, unit }: { label: string; value: number | null; target: number; unit?: string }) {
  const part = value === null || target <= 0 ? 0 : Math.min(1, value / target);
  return (
    <View style={styles.goal}>
      <AppText style={styles.label}>{label}</AppText>
      <AppText style={styles.value} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {value ?? '—'}
        <AppText variant="unit">
          {' '}
          / {target}
          {unit ? ` ${unit}` : ''}
        </AppText>
      </AppText>
      <View style={styles.track}>{part > 0 && <View style={[styles.fill, { width: `${part * 100}%` }]} />}</View>
    </View>
  );
}

export function SportSummaryCard({ week, load, onPress }: { week: SportWeek; load: LoadSummary | null; onPress: () => void }) {
  const zone2 = zone2Shown(week);
  const line = loadLine(load);
  const spoken = [
    `${SPORT_ROWS.sessions} : ${week.sessions} sur ${week.sessionsTarget}`,
    `${SPORT_ROWS.zone2} : ${zone2 ?? '—'} sur ${week.zone2Target} min`,
    line,
  ];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken.filter(Boolean).join('. ')}
      accessibilityHint={SPORT_ROWS.weekTitle}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}>
      <View style={styles.goals}>
        <Goal label={SPORT_ROWS.sessions} value={week.sessions} target={week.sessionsTarget} />
        <Goal label={SPORT_ROWS.zone2} value={zone2} target={week.zone2Target} unit="min" />
      </View>
      <View style={styles.foot}>
        <AppText style={styles.line}>{line ?? SPORT_ROWS.weekTitle}</AppText>
        <ChevronIcon size={18} color={colors.textMuted} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, gap: 14 },
  goals: { flexDirection: 'row', gap: 20 },
  goal: { flex: 1, gap: 6 },
  label: { fontSize: 13, color: colors.textMuted },
  value: { fontFamily: fonts.display600, fontSize: 24, color: colors.text },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.info },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  line: { flex: 1, color: colors.textSoft },
});
