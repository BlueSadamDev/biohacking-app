// Carte « Zone travaillée » (lot 9, étape 1 ; DESIGN.md, « Écrans du lot 9 ») : trois choix égaux, facultatifs.

import { Pressable, StyleSheet, View } from 'react-native';

import { ZONE_CARD } from '@/domain/texts/sport';
import { WORK_ZONES, type WorkZone, type ZoneProposal } from '@/domain/workZone';

import { AppText } from './AppText';
import { Card } from './Card';
import { colors, fonts, radius } from './theme';

type Props = {
  value: WorkZone | null;
  /** D'où vient la réponse affichée ; absente : choisie par moi, déjà gardée, ou aucune. */
  from?: ZoneProposal['from'] | null;
  day?: Date;
  /** Remplace la phrase d'aide. */
  help?: string;
  onChange: (zone: WorkZone | null) => void;
};

export function WorkZoneCard({ value, from = null, day = new Date(), help, onChange }: Props) {
  return (
    <Card style={styles.card}>
      <AppText variant="strong">{ZONE_CARD.title}</AppText>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={ZONE_CARD.title}>
        {WORK_ZONES.map((zone) => {
          const selected = zone === value;
          return (
            <Pressable
              key={zone}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => onChange(selected ? null : zone)}
              style={[styles.choice, selected && styles.selected]}>
              <AppText style={[styles.label, selected && { color: colors.bg }]}>{ZONE_CARD.zones[zone]}</AppText>
            </Pressable>
          );
        })}
      </View>
      <AppText variant="small">{help ?? ZONE_CARD.help(from, day)}</AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  row: { flexDirection: 'row', gap: 8 },
  choice: {
    flex: 1,
    minHeight: 56,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: colors.text, borderColor: colors.text },
  label: { fontFamily: fonts.body600, fontSize: 15, color: colors.text },
});
