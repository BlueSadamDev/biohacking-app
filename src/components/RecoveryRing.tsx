// Anneau de récupération : arc proportionnel au score. Trois tailles : 196 px (seul), 132 px (à côté du
// conseil du jour) et 72 px (accueil du soir, sans libellé).
// Pendant la calibration : arc « info » proportionnel à n / 28, sans score.

import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { AppText } from './AppText';
import { colors } from './theme';

const SIZES = {
  large: { size: 196, stroke: 14, score: 56, calibration: 44, unit: 24 },
  medium: { size: 132, stroke: 11, score: 38, calibration: 30, unit: 17 },
  small: { size: 72, stroke: 7, score: 22, calibration: 20, unit: 0 },
} as const;

export type RingState =
  | { kind: 'score'; score: number; color: string }
  | { kind: 'calibration'; nights: number; required: number }
  | { kind: 'empty' };

export function RecoveryRing({ size: name = 'large', ...props }: RingState & { size?: keyof typeof SIZES }) {
  const { size, stroke, score, calibration, unit } = SIZES[name];
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  let fraction = 0;
  let color: string = colors.surfaceAlt;
  if (props.kind === 'score') {
    fraction = props.score / 100;
    color = props.color;
  } else if (props.kind === 'calibration') {
    fraction = Math.min(1, props.nights / props.required);
    color = colors.info;
  }

  return (
    <View style={{ width: size, height: size }} accessible accessibilityLabel={describe(props)}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.surfaceAlt} strokeWidth={stroke} fill="none" />
        {fraction > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circumference * fraction} ${circumference}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      <View style={styles.center}>
        {props.kind === 'score' && (
          <AppText variant="score" style={{ fontSize: score }}>
            {props.score}
            {unit > 0 && (
              <AppText variant="unit" style={{ fontSize: unit }}>
                {' %'}
              </AppText>
            )}
          </AppText>
        )}
        {props.kind === 'calibration' && (
          <AppText variant="score" style={{ fontSize: calibration }}>
            {Math.min(props.nights, props.required)}
            {unit > 0 && (
              <AppText variant="unit" style={{ fontSize: unit }}>
                {` / ${props.required}`}
              </AppText>
            )}
          </AppText>
        )}
        {props.kind === 'empty' && <AppText variant="score" style={{ fontSize: score, color: colors.textMuted }}>—</AppText>}
        {name !== 'small' && <AppText variant="small">{props.kind === 'calibration' ? 'Calibration' : 'Récupération'}</AppText>}
      </View>
    </View>
  );
}

function describe(props: RingState): string {
  if (props.kind === 'score') return `Récupération ${props.score} %`;
  if (props.kind === 'calibration') return `Calibration ${props.nights} sur ${props.required} jours`;
  return 'Récupération non calculable';
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
