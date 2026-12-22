// Composants musculation (DESIGN.md, « Écrans du lot 3 ») : couleur de la tendance de force, et
// sélecteur − / + : champ 48 px, contour `border`, fond `bg`, rayon 12, boutons 44 × 44.

import { Pressable, StyleSheet, View } from 'react-native';

import type { StrengthTrend } from '@/domain/strength';

import { AppText } from './AppText';
import { formatDecimal } from './format';
import { colors, fonts, radius, TOUCH } from './theme';

type StepperProps = {
  value: number;
  unit: string;
  step: number;
  min: number;
  max: number;
  /** Nom lu par le lecteur d'écran (« charge », « répétitions »). */
  label: string;
  /** Texte de l'unité dans les aria-labels (« kg », « répétition »). */
  spokenUnit: string;
  decimals?: number;
  onChange: (value: number) => void;
};

export function Stepper({ value, unit, step, min, max, label, spokenUnit, decimals = 0, onChange }: StepperProps) {
  const stepText = formatDecimal(step, step % 1 === 0 ? 0 : 1);
  const change = (delta: number) => {
    const next = Math.round((value + delta) * 100) / 100;
    if (next >= min && next <= max) onChange(next);
  };
  return (
    <View style={styles.stepper}>
      <StepButton text="−" label={`Moins ${stepText} ${spokenUnit}`} onPress={() => change(-step)} disabled={value - step < min} />
      <View style={styles.stepValue} accessible accessibilityLabel={`${label} : ${formatDecimal(value, decimals)} ${spokenUnit}`}>
        <AppText style={styles.stepNumber}>{formatDecimal(value, decimals)}</AppText>
        <AppText style={styles.stepUnit}> {unit}</AppText>
      </View>
      <StepButton text="+" label={`Plus ${stepText} ${spokenUnit}`} onPress={() => change(step)} disabled={value + step > max} />
    </View>
  );
}

function StepButton({ text, label, onPress, disabled }: { text: string; label: string; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.stepButton, (pressed || disabled) && { opacity: 0.4 }]}>
      <AppText style={styles.stepButtonText}>{text}</AppText>
    </Pressable>
  );
}

/** Couleur de la tendance de force (le mot est toujours écrit à côté). */
export const TREND_COLOR: Record<StrengthTrend, string> = {
  rising: colors.good,
  stagnant: colors.mid,
  steady: colors.textMuted,
  falling: colors.textMuted,
  insufficient: colors.textMuted,
};

const styles = StyleSheet.create({
  stepper: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    borderRadius: radius.control,
  },
  stepButton: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  stepButtonText: { fontFamily: fonts.body600, fontSize: 20, color: colors.text },
  stepValue: { flex: 1, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center' },
  stepNumber: { fontFamily: fonts.display600, fontSize: 17, color: colors.text },
  stepUnit: { fontFamily: fonts.body400, fontSize: 12, color: colors.textMuted },

});
