// Barres des 7 dernières nuits de l'écran « Ta nuit » (DESIGN.md, « Refonte des écrans ») : durée dormie, sommeil
// visé en pointillés. Pas de couleur d'état : la dette n'est pas un verdict.

import { StyleSheet, View } from 'react-native';

import type { SleepPrep } from '@/domain/sleepPrep';
import { hoursMinutes } from '@/domain/texts/common';
import { DAY_INITIALS, SLEEP_PREP } from '@/domain/texts/sleepPrep';

import { AppText } from './AppText';
import { colors } from './theme';

const BAR_HEIGHT = 96;
/** Hauteur de la ligne des initiales, sous les barres (écart de 4 compris). */
const LABEL_SPACE = 20;

/** Jour de la semaine d'une clé « AAAA-MM-JJ » (0 = dimanche). */
function weekday(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

/** Texte lu par le lecteur d'écran : la durée de chaque nuit. */
function describe(prep: SleepPrep): string {
  const nights = prep.debt.nights.map((n) => (n.asleepMinutes === null ? '—' : hoursMinutes(n.asleepMinutes)));
  return `${SLEEP_PREP.window} : ${nights.join(', ')}`;
}

export function NightBars({ prep }: { prep: SleepPrep }) {
  const nights = prep.debt.nights;
  const longest = Math.max(prep.needMinutes * 1.25, ...nights.map((n) => n.asleepMinutes ?? 0));
  const targetBottom = (prep.needMinutes / longest) * BAR_HEIGHT;
  return (
    <View style={styles.chart} accessible accessibilityLabel={describe(prep)}>
      <View style={styles.bars}>
        {nights.map((n) => {
          const height = n.asleepMinutes === null ? 0 : Math.max(2, (n.asleepMinutes / longest) * BAR_HEIGHT);
          const reached = n.asleepMinutes !== null && n.asleepMinutes >= prep.needMinutes;
          return (
            <View key={n.date} style={styles.column}>
              <View style={styles.barArea}>
                <View style={[styles.bar, { height, backgroundColor: reached ? colors.info : colors.bar }]} />
              </View>
              <AppText style={styles.initial}>{DAY_INITIALS[weekday(n.date)]}</AppText>
            </View>
          );
        })}
        <View pointerEvents="none" style={[styles.target, { bottom: LABEL_SPACE + targetBottom }]} />
      </View>
      <AppText style={styles.legend}>{SLEEP_PREP.legend(prep.needMinutes)}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { gap: 6 },
  bars: { flexDirection: 'row', gap: 8, position: 'relative' },
  column: { flex: 1, alignItems: 'center', gap: 4 },
  barArea: { height: BAR_HEIGHT, width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '70%', borderRadius: 4 },
  initial: { fontSize: 11, lineHeight: 16, color: colors.textMuted },
  target: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: colors.infoText },
  legend: { fontSize: 12, color: colors.textMuted },
});
