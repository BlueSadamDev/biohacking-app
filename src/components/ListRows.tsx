// Lignes groupées (refonte des écrans, DESIGN.md) : un titre de section, une carte, une ligne par information
// (icône, libellé et détail à gauche, valeur à droite). Une ligne qui ouvre un écran se termine par un chevron.

import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { HomeRow } from '@/domain/texts/home';

import { AppText } from './AppText';
import { UpdatingNote } from './Card';
import { CheckIcon, ChevronIcon } from './Icons';
import { colors, fonts, radius } from './theme';

/** Section : titre et contenu. `updating` : les chiffres peuvent encore changer. */
export function Section({ title, note, updating, children }: { title: string; note?: string; updating?: boolean; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <AppText variant="label" style={styles.flex} accessibilityRole="header">
          {title}
        </AppText>
        {updating ? <UpdatingNote /> : note ? <AppText variant="small">{note}</AppText> : null}
      </View>
      {children}
    </View>
  );
}

/** Carte de lignes séparées par un trait ; les lignes absentes (null, false) ne laissent pas de trait. */
export function RowGroup({ children }: { children: ReactNode }) {
  const rows = Children.toArray(children);
  if (rows.length === 0) return null;
  return (
    <View style={styles.group}>
      {rows.map((row, i) => (
        <Fragment key={i}>
          {i > 0 && <View style={styles.separator} />}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

type Props = {
  row: HomeRow;
  icon?: ReactNode;
  /** Point de couleur (niveau d'une alerte, toujours écrit aussi dans le détail). */
  dot?: string;
  onPress?: () => void;
};

export function ListRow({ row, icon, dot, onPress }: Props) {
  const content = (
    <>
      {icon}
      {dot && <View style={[styles.dot, { backgroundColor: dot }]} />}
      <View style={styles.text}>
        <AppText style={styles.title}>{row.title}</AppText>
        {row.detail && <AppText variant="small">{row.detail}</AppText>}
      </View>
      {row.done && <CheckIcon size={18} color={colors.good} />}
      {row.value && <AppText style={styles.value}>{row.value}</AppText>}
      {onPress && <ChevronIcon size={18} color={colors.textMuted} />}
    </>
  );
  const label = [row.title, row.value, row.detail].filter(Boolean).join(', ');
  if (!onPress) {
    return (
      <View style={styles.row} accessible accessibilityLabel={label}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  group: { backgroundColor: colors.surface, borderRadius: radius.card, paddingHorizontal: 14 },
  separator: { height: 1, backgroundColor: colors.surfaceAlt },
  row: { minHeight: 52, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 9, height: 9, borderRadius: 4.5 },
  text: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.body500, fontSize: 15, color: colors.text },
  value: { flexShrink: 1, textAlign: 'right', fontFamily: fonts.body600, fontSize: 15, color: colors.text },
});
