// Découvertes : une carte pour tous les sports (DESIGN.md « Écrans du lot 6b ») : constat, une ligne par sport
// avec sa jauge de 3 jours, certitude en mots, action, « Pourquoi ? ».

import { StyleSheet, View } from 'react-native';

import { SETTINGS } from '@/domain/settings';
import type { SportRecovery } from '@/domain/sportRecovery';
import { plainText } from '@/domain/texts/markup';
import { SPORT_RECOVERY } from '@/domain/texts/sportRecovery';

import { AppText } from './AppText';
import { WhyLink } from './CoachViews';
import { RichText } from './RichText';
import { colors, fonts, radius } from './theme';

type Ready = Extract<SportRecovery, { status: 'ready' }>;

const DAYS = Array.from({ length: SETTINGS.analyses.sportRecovery.maxDays }, (_, i) => i + 1);

/** Lignes données au coach pour « Pourquoi ? » (texte nu). */
export function sportRecoveryFacts(ready: Ready[]): string[] {
  return [plainText(SPORT_RECOVERY.finding(ready)), SPORT_RECOVERY.certainty(ready)];
}

export function SportRecoveryCard({ ready, onWhy }: { ready: Ready[]; onWhy?: () => void }) {
  return (
    <View style={styles.card}>
      <AppText style={styles.name}>{SPORT_RECOVERY.title}</AppText>
      <RichText variant="constat" text={SPORT_RECOVERY.finding(ready)} />
      {ready.map((s) => {
        const name = SPORT_RECOVERY.name(s.sport);
        return (
          <View key={s.sport} style={styles.row} accessible accessibilityLabel={SPORT_RECOVERY.gauge(name, s.days)}>
            <View style={styles.header}>
              <AppText variant="bodySmall">
                {name} <AppText variant="small">{SPORT_RECOVERY.sessions(s.sessions)}</AppText>
              </AppText>
              <AppText variant="strong">{SPORT_RECOVERY.delay(s.days)}</AppText>
            </View>
            <View style={styles.gauge}>
              {DAYS.map((d) => (
                <View key={d} style={[styles.segment, (s.days === null || d <= s.days) && styles.filled]} />
              ))}
            </View>
          </View>
        );
      })}
      <AppText style={styles.range}>{SPORT_RECOVERY.certainty(ready)}</AppText>
      <RichText style={styles.action} text={SPORT_RECOVERY.action(ready)} />
      {onWhy && <WhyLink onPress={onWhy} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, gap: 8 },
  name: { fontFamily: fonts.body600, fontSize: 14, color: colors.textSoft },
  row: { gap: 4 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  gauge: { flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.surfaceAlt },
  filled: { backgroundColor: colors.info },
  range: { fontFamily: fonts.body400, fontSize: 13, color: colors.textSoft },
  action: { fontSize: 14 },
});
