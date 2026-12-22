// Progression d'un exercice de force (refonte, étape 3) : 1RM actuelle, tendance et 12 dernières semaines. Ouvert
// depuis les lignes « Force » de l'onglet Sport.

import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Pill } from '@/components/Card';
import { SportDetail } from '@/components/SportDetail';
import { StrengthCard } from '@/components/StrengthCard';
import { TREND_COLOR } from '@/components/StrengthControls';
import { useSportView } from '@/components/useSportView';
import { EXERCISE_LABEL, EXERCISES } from '@/domain/strength';
import { SPORT_ROWS, STRENGTH_TREND } from '@/domain/texts/sportRows';

export default function StrengthDetailScreen() {
  const params = useLocalSearchParams<{ exercise: string }>();
  const exercise = EXERCISES.find((e) => e === params.exercise) ?? EXERCISES[0];
  const data = useSportView();
  return (
    <SportDetail title={EXERCISE_LABEL[exercise]} data={data}>
      {(view) => {
        const progress = view.strength.find((p) => p.exercise === exercise);
        if (!progress) return null;
        return (
          <>
            <View style={styles.valueBlock}>
              <View style={styles.valueRow}>
                <AppText variant="detailValue">{progress.current === null ? '—' : Math.round(progress.current)}</AppText>
                <AppText variant="unit" style={styles.unit}>
                  {' '}
                  kg
                </AppText>
              </View>
              <Pill text={STRENGTH_TREND[progress.trend]} color={TREND_COLOR[progress.trend]} />
              <AppText variant="small" style={styles.center}>
                {SPORT_ROWS.strengthHelp}
              </AppText>
            </View>
            <StrengthCard progress={progress} />
          </>
        );
      }}
    </SportDetail>
  );
}

const styles = StyleSheet.create({
  valueBlock: { alignItems: 'center', gap: 10 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline' },
  unit: { fontSize: 18 },
  center: { textAlign: 'center' },
});
