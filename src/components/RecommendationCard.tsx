// Bloc du jour de l'accueil (refonte, étape 2) : l'anneau à gauche, l'état de la nuit et le conseil à droite,
// la raison dessous. L'état garde la couleur de la nuit ; le conseil peut être adouci par la semaine (dayAdvice.ts).
// Le soir, « Ce matin » : le petit anneau, l'état et la raison.

import { StyleSheet, View } from 'react-native';

import type { Recommendation } from '@/domain/recommendation';

import { AppText } from './AppText';
import { Card, Pill } from './Card';
import { RecoveryRing, type RingState } from './RecoveryRing';
import { RichText } from './RichText';
import { colors, zoneColor } from './theme';

/** Couleur de l'état de la nuit ; undefined : contour neutre. */
function statusColor(r: Recommendation): string | undefined {
  return r.zone === 'neutral' || r.zone === 'paused' ? undefined : zoneColor(r.zone);
}

export function DayAdviceBlock({ ring, recommendation, note }: { ring: RingState; recommendation: Recommendation; note?: string }) {
  return (
    <View style={styles.block}>
      <View style={styles.row}>
        <RecoveryRing size="medium" {...ring} />
        <View style={styles.advice}>
          <View style={styles.pill}>
            <Pill text={recommendation.status} color={statusColor(recommendation)} />
          </View>
          <RichText variant="constat" text={recommendation.action} />
        </View>
      </View>
      {recommendation.reason !== '' && (
        <AppText variant="bodySmall" style={styles.soft}>
          {recommendation.reason}
        </AppText>
      )}
      {note && <AppText variant="small">{note}</AppText>}
    </View>
  );
}

export function MorningSummaryCard({ ring, recommendation }: { ring: RingState; recommendation: Recommendation }) {
  return (
    <Card style={styles.row}>
      <RecoveryRing size="small" {...ring} />
      <View style={styles.summary}>
        <AppText variant="strong" style={{ color: statusColor(recommendation) ?? colors.text }}>
          {recommendation.status}
        </AppText>
        {recommendation.reason !== '' && (
          <AppText variant="bodySmall" style={styles.soft}>
            {recommendation.reason}
          </AppText>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  block: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  advice: { flex: 1, gap: 10 },
  pill: { flexDirection: 'row' },
  summary: { flex: 1, gap: 4 },
  soft: { color: colors.textSoft },
});
