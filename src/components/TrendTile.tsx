// Tuile d'une mesure de l'onglet Tendances (refonte, étape 3) : libellé, moyenne sur 7 jours, mot de tendance en gris
// (un constat, sans jugement) et petite courbe sur 30 jours. Un toucher ouvre le détail.

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { AppText } from './AppText';
import { colors, radius } from './theme';

const HEIGHT = 40;
const MARGIN = 5;

/** Courbe sans axe : le trait s'interrompt les jours sans mesure ; un point marque la dernière valeur. */
function Sparkline({ points }: { points: (number | null)[] }) {
  const [width, setWidth] = useState(0);
  const values = points.filter((v): v is number => v !== null);
  const min = Math.min(...values);
  const span = Math.max(...values) - min;
  const x = (i: number) => MARGIN + (i / Math.max(1, points.length - 1)) * (width - 2 * MARGIN);
  const y = (v: number) => (span === 0 ? HEIGHT / 2 : HEIGHT - MARGIN - ((v - min) / span) * (HEIGHT - 2 * MARGIN));

  let d = '';
  let last = -1;
  points.forEach((v, i) => {
    if (v === null) return;
    const at = `${x(i).toFixed(1)},${y(v).toFixed(1)}`;
    // Un jour isolé reste visible : trait de longueur nulle, à bout rond.
    d += last === i - 1 && last >= 0 ? `L${at} ` : `M${at} L${at} `;
    last = i;
  });

  return (
    <View style={styles.curve} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && last >= 0 && (
        <Svg width={width} height={HEIGHT}>
          <Path d={d} stroke={colors.bar} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Circle cx={x(last)} cy={y(points[last]!)} r={4} fill={colors.text} />
        </Svg>
      )}
    </View>
  );
}

type Props = {
  label: string;
  value: string;
  unit?: string;
  /** « En hausse », « Stable », « En baisse » ; absent si non calculable. */
  word?: string;
  points: (number | null)[];
  onPress: () => void;
};

export function TrendTile({ label, value, unit, word, points, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[label, `${value} ${unit ?? ''}`.trim(), word].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && { opacity: 0.8 }]}>
      <AppText variant="small" style={styles.label}>
        {label}
      </AppText>
      <View style={styles.row}>
        <AppText variant="tileValue" numberOfLines={1}>
          {value}
          {unit ? <AppText variant="unit"> {unit}</AppText> : null}
        </AppText>
        {word && (
          <AppText style={styles.word} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {word}
          </AppText>
        )}
      </View>
      <Sparkline points={points} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { flexGrow: 1, flexBasis: '45%', backgroundColor: colors.surface, borderRadius: radius.tile, padding: 14, gap: 4 },
  label: { fontSize: 13 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 },
  word: { flexShrink: 1, fontSize: 13, color: colors.textSoft },
  curve: { height: HEIGHT },
});
