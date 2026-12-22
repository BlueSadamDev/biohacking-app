// Ligne « lumière du jour » de l'écran « Ta nuit » (lot 6, étape 4 ; DESIGN.md « Accueil : lumière du jour ») :
// horizon en trait, heures du soleil et durée du jour. Sans carte, sans conseil, recalculée à chaque affichage.

import { StyleSheet, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import type { Daylight } from '@/domain/daylight';
import { daylightLine } from '@/domain/texts/daylight';

import { RichText } from './RichText';
import { colors } from './theme';

export function DaylightLine({ daylight }: { daylight: Daylight | null }) {
  if (!daylight) return null;
  return (
    <View style={styles.row}>
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.textSoft} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <Line x1={3} y1={18} x2={21} y2={18} />
        <Path d="M7 18a5 5 0 0 1 10 0" />
        <Line x1={12} y1={6} x2={12} y2={9} />
      </Svg>
      <RichText variant="bodySmall" text={daylightLine(daylight)} style={styles.text} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 },
  text: { flex: 1, color: colors.textSoft, fontSize: 13 },
});
