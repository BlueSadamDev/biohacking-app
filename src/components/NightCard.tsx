// Carte « Ta nuit » de l'accueil (lot 6, étape 1 ; DESIGN.md, « Écrans du lot 6 ») : heure de coucher
// conseillée, dette de sommeil et sa raison, barres des 7 dernières nuits avec le sommeil visé en pointillés.
// Pas de couleur d'état : la dette n'est pas un verdict. Recalculée à chaque affichage, jamais enregistrée.

import { StyleSheet, View } from 'react-native';

import type { SleepPrep } from '@/domain/sleepPrep';
import { DAY_INITIALS, SLEEP_PREP, nightCardText } from '@/domain/texts/sleepPrep';

import { AppText } from './AppText';
import { Card, UpdatingNote } from './Card';
import { RichText } from './RichText';
import { colors } from './theme';

const BAR_HEIGHT = 64;

/** Jour de la semaine d'une clé « AAAA-MM-JJ » (0 = dimanche). */
function weekday(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

/** `reminderMinutes` : heure du rappel de ce soir en minutes depuis minuit (null : pas de rappel ce soir). */
export function NightCard({
  prep,
  reminderMinutes,
  updating,
}: {
  prep: SleepPrep | null;
  reminderMinutes: number | null;
  updating?: boolean;
}) {
  if (!prep) return null;
  const text = nightCardText(prep);
  const nights = prep.debt.nights;
  const longest = Math.max(prep.needMinutes * 1.25, ...nights.map((n) => n.asleepMinutes ?? 0));
  const targetBottom = (prep.needMinutes / longest) * BAR_HEIGHT;

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <AppText variant="label" style={styles.flex}>
          {SLEEP_PREP.title}
        </AppText>
        {updating ? <UpdatingNote /> : <AppText style={styles.window}>{SLEEP_PREP.window}</AppText>}
      </View>
      <RichText variant="constat" text={text.constat} />
      {text.detail !== '' && (
        <AppText variant="bodySmall" style={styles.soft}>
          {text.detail}
        </AppText>
      )}
      {text.bars && (
        <View style={styles.chart}>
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
            <View pointerEvents="none" style={[styles.target, { bottom: 16 + targetBottom }]} />
          </View>
          <AppText style={styles.legend}>{SLEEP_PREP.legend(prep.needMinutes)}</AppText>
        </View>
      )}
      {reminderMinutes !== null && <AppText style={styles.legend}>{SLEEP_PREP.reminder(reminderMinutes)}</AppText>}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  window: { fontSize: 12, color: colors.textSoft },
  soft: { color: colors.textSoft },
  chart: { gap: 6 },
  bars: { flexDirection: 'row', gap: 8, position: 'relative' },
  column: { flex: 1, alignItems: 'center', gap: 4 },
  barArea: { height: BAR_HEIGHT, width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '70%', borderRadius: 4 },
  initial: { fontSize: 11, color: colors.textMuted },
  target: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: colors.infoText },
  legend: { fontSize: 12, color: colors.textMuted },
});
