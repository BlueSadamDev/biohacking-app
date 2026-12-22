// Progression d'un exercice (écran Force, ouvert depuis l'onglet Sport) : une barre par semaine sur 12 semaines, la
// valeur écrite au-dessus. L'échelle va de la plus basse à la plus haute semaine : c'est le chiffre qui fait foi.

import { StyleSheet, View } from 'react-native';

import type { ExerciseProgress } from '@/domain/strength';
import { SPORT_ROWS } from '@/domain/texts/sportRows';

import { AppText } from './AppText';
import { Card } from './Card';
import { TREND_COLOR } from './StrengthControls';
import { colors } from './theme';

const BAR_MIN = 24;
const BAR_MAX = 120;

export function StrengthCard({ progress }: { progress: ExerciseProgress }) {
  const values = progress.weekly.filter((v): v is number => v !== null);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const height = (v: number) => (high === low ? (BAR_MIN + BAR_MAX) / 2 : BAR_MIN + ((v - low) / (high - low)) * (BAR_MAX - BAR_MIN));
  const last = progress.weekly.length - 1;

  return (
    <Card style={styles.card}>
      <AppText variant="label">{SPORT_ROWS.strengthChart}</AppText>
      {values.length === 0 ? (
        <AppText variant="bodySmall" style={styles.soft}>
          {SPORT_ROWS.strengthEmpty}
        </AppText>
      ) : (
        <View>
          <View style={styles.bars}>
            {progress.weekly.map((v, i) => (
              <View key={i} style={styles.slot}>
                {v !== null && (
                  <AppText variant="small" style={styles.value} numberOfLines={1}>
                    {Math.round(v)}
                  </AppText>
                )}
                <View
                  style={[
                    styles.bar,
                    v === null
                      ? { height: 2, backgroundColor: colors.track }
                      : { height: height(v), backgroundColor: i === last ? TREND_COLOR[progress.trend] : colors.bar },
                  ]}
                />
              </View>
            ))}
          </View>
          <View style={styles.axis}>
            <AppText variant="small" style={styles.value}>
              {SPORT_ROWS.firstWeek}
            </AppText>
            <AppText variant="small" style={styles.value}>
              {SPORT_ROWS.thisWeek}
            </AppText>
          </View>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  soft: { color: colors.textSoft },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: BAR_MAX + 20 },
  slot: { flex: 1, alignItems: 'center', gap: 4 },
  bar: { alignSelf: 'stretch', borderRadius: 4 },
  value: { fontSize: 11 },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
});
