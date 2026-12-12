// Carte (fond surface, rayon 16) et pastille d'état.

import { StyleSheet, View, type ViewProps } from 'react-native';

import { AppText } from './AppText';
import { colors, fonts, radius, tint } from './theme';
import { SYNC } from '@/domain/texts/common';

export function Card({ style, ...props }: ViewProps) {
  return <View {...props} style={[styles.card, style]} />;
}

/** Pastille : fond teinté, texte coloré. Sans couleur → contour neutre. */
export function Pill({ text, color }: { text: string; color?: string }) {
  return (
    <View
      style={[
        styles.pill,
        color ? { backgroundColor: tint(color) } : { borderWidth: 1, borderColor: colors.border },
      ]}>
      <AppText style={[styles.pillText, { color: color ?? colors.textMuted }]}>{text}</AppText>
    </View>
  );
}

/** Chiffres pas encore à jour (synchro en cours) : petite mention à côté du titre d'une carte. */
export function UpdatingNote() {
  return <AppText style={styles.updating}>{SYNC.cardUpdating}</AppText>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16 },
  pill: {
    alignSelf: 'center',
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  pillText: { fontFamily: fonts.body600, fontSize: 14 },
  updating: { fontFamily: fonts.body500, fontSize: 12, color: colors.textMuted },
});
