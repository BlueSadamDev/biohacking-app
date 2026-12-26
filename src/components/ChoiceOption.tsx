// Choix de 56 px (DESIGN.md, « Écrans du lot 7 ») : une réponse par ligne, contour et coche `info` si choisie.

import { Pressable, StyleSheet } from 'react-native';

import { AppText } from './AppText';
import { CheckIcon } from './Icons';
import { colors, fonts, radius, tint } from './theme';

type Props = {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Plusieurs réponses possibles : case à cocher au lieu d'un choix unique. */
  multiple?: boolean;
};

export function ChoiceOption({ label, selected, onPress, multiple }: Props) {
  return (
    <Pressable
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityState={multiple ? { checked: selected } : { selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.option, selected && styles.on, pressed && { opacity: 0.7 }]}>
      <AppText style={styles.text}>{label}</AppText>
      {selected && <CheckIcon size={20} color={colors.infoText} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  option: {
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  on: { borderColor: colors.info, backgroundColor: tint(colors.info) },
  text: { flex: 1, fontFamily: fonts.body500, fontSize: 15 },
});
