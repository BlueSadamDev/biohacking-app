// Jauge, sélecteur 1 à 5, échelle d'effort 0 à 10 et onglets de période.

import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from './AppText';
import { colors, fonts, radius, TOUCH } from './theme';

/** Jauge : 8 px, piste `track`, remplissage `info`, bornes en 11 px. */
export function Gauge({
  value,
  max,
  minLabel,
  maxLabel,
  accessibilityLabel,
  range,
  midLabel,
}: {
  value: number;
  max: number;
  minLabel: string;
  maxLabel: string;
  /** Texte lu par le lecteur d'écran (par défaut « valeur sur maximum »). */
  accessibilityLabel?: string;
  /** Lot 5e : fourchette en cadre pointillé `infoText` de 14 px sur la piste (cible d'effort). */
  range?: { from: number; to: number };
  /** Libellé au milieu, entre les bornes (« Déjà fait : n »). */
  midLabel?: string;
}) {
  const part = (v: number) => (max > 0 ? Math.max(0, Math.min(1, v / max)) : 0);
  const fraction = part(value);
  const track = (
    <View style={styles.gaugeTrack}>
      <View style={[styles.gaugeFill, { width: `${fraction * 100}%` }]} />
    </View>
  );
  return (
    <View accessible accessibilityLabel={accessibilityLabel ?? `${value} sur ${max}`}>
      {range ? (
        <View style={styles.gaugeRangeBox}>
          {track}
          <View
            style={[
              styles.gaugeRange,
              { left: `${part(range.from) * 100}%`, width: `${Math.max(0, part(range.to) - part(range.from)) * 100}%` },
            ]}
          />
        </View>
      ) : (
        track
      )}
      <View style={styles.gaugeLabels}>
        <AppText variant="small" style={styles.gaugeLabel}>
          {minLabel}
        </AppText>
        {midLabel !== undefined && (
          <AppText variant="small" style={styles.gaugeLabel}>
            {midLabel}
          </AppText>
        )}
        <AppText variant="small" style={styles.gaugeLabel}>
          {maxLabel}
        </AppText>
      </View>
    </View>
  );
}

/** Sélecteur 1 à 5 : 5 boutons égaux de 44 px. Toucher la note choisie l'efface. */
export function RatingSelector({
  value,
  onChange,
  label,
  ends,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  label: string;
  /** Sens de l'échelle écrit sous les boutons : ce que veulent dire 1 et 5. */
  ends?: { low: string; high: string };
}) {
  const row = (
    <View style={styles.ratingRow} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {[1, 2, 3, 4, 5].map((n) => {
        const selected = value === n;
        return (
          <Pressable
            key={n}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`${label} ${n}`}
            onPress={() => onChange(selected ? null : n)}
            style={[styles.rating, selected ? styles.ratingSelected : styles.ratingIdle]}>
            <AppText style={[styles.ratingText, { color: selected ? colors.bg : colors.text }]}>{n}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
  if (!ends) return row;
  return (
    <View style={styles.ratingBlock}>
      {row}
      <View style={styles.ratingEnds}>
        <AppText style={styles.ratingEnd}>{`1 · ${ends.low}`}</AppText>
        <AppText style={[styles.ratingEnd, styles.ratingEndHigh]}>{`${ends.high} · 5`}</AppText>
      </View>
    </View>
  );
}

/**
 * Échelle d'effort 0 à 10 (lot 5d, échelle de Foster) : deux rangées de boutons égaux de 44 px
 * (0 à 5, puis 6 à 10), le libellé de la note choisie en dessous.
 */
export function EffortScale({
  value,
  onChange,
  label,
  describe,
}: {
  value: number | null;
  onChange: (v: number) => void;
  label: string;
  describe: (v: number) => string;
}) {
  const rows = [
    [0, 1, 2, 3, 4, 5],
    [6, 7, 8, 9, 10],
  ];
  return (
    <View style={styles.effort} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {rows.map((row) => (
        <View key={row[0]} style={styles.ratingRow}>
          {row.map((n) => {
            const selected = value === n;
            return (
              <Pressable
                key={n}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={`${label} : ${describe(n)}`}
                onPress={() => onChange(n)}
                style={[styles.rating, selected ? styles.ratingSelected : styles.ratingIdle]}>
                <AppText style={[styles.ratingText, { color: selected ? colors.bg : colors.text }]}>{n}</AppText>
              </Pressable>
            );
          })}
        </View>
      ))}
      <AppText variant="bodySmall" style={styles.effortLabel}>
        {value === null ? ' ' : describe(value)}
      </AppText>
    </View>
  );
}

/** Onglets de période (7 j / 30 j / 90 j). */
export function PeriodTabs<T extends number>({
  options,
  value,
  onChange,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.tabs} accessibilityRole="tablist">
      {options.map((o) => {
        const active = o === value;
        return (
          <Pressable
            key={o}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o)}
            style={[styles.tab, active && { backgroundColor: colors.track }]}>
            <AppText style={[styles.tabText, { color: active ? colors.text : colors.textMuted }]}>{o} j</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  gaugeTrack: { height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden' },
  gaugeFill: { height: 8, borderRadius: 4, backgroundColor: colors.info },
  gaugeLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  gaugeLabel: { fontSize: 11 },
  gaugeRangeBox: { height: 14, justifyContent: 'center' },
  gaugeRange: {
    position: 'absolute',
    top: 0,
    height: 14,
    minWidth: 2,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.infoText,
    borderRadius: 4,
  },
  ratingRow: { flexDirection: 'row', gap: 8 },
  ratingBlock: { gap: 6 },
  ratingEnds: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  ratingEnd: { flex: 1, fontFamily: fonts.body500, fontSize: 12, color: colors.textMuted },
  ratingEndHigh: { textAlign: 'right' },
  effort: { gap: 8 },
  effortLabel: { color: colors.textSoft },
  rating: { flex: 1, height: TOUCH, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  ratingSelected: { backgroundColor: colors.text },
  ratingIdle: { borderWidth: 1, borderColor: colors.border },
  ratingText: { fontFamily: fonts.body600, fontSize: 15 },
  tabs: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.control, padding: 4 },
  tab: { flex: 1, height: TOUCH, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tabText: { fontFamily: fonts.body600, fontSize: 14 },
});
