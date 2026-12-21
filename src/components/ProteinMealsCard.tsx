// Carte « Repas protéinés » du détail Nutrition (lot 6, étape 2 ; DESIGN.md, « Écrans du lot 6 »).
// Constat, seuil et repère, une barre par repas d'hier (seuil en pointillés), action. Un repère, pas un
// verdict : aucune couleur d'état (barre `info` à partir du seuil, `bar` en dessous).

import { StyleSheet, View } from 'react-native';

import type { ProteinMeals } from '@/domain/proteinMeals';
import {
  PROTEIN_MEALS,
  proteinMealsAction,
  proteinMealsConstat,
  proteinMealsDetail,
  proteinMealsLegend,
} from '@/domain/texts/proteinMeals';

import { AppText } from './AppText';
import { Card } from './Card';
import { RichText } from './RichText';
import { colors, fonts } from './theme';

const BAR_WIDTH_SHARE = 1;
/** Échelle des barres : au moins 50 g. */
const MIN_SCALE_G = 50;

export function ProteinMealsCard({ view }: { view: ProteinMeals | null }) {
  if (!view) return null;
  let body: React.ReactNode;
  if (view.state === 'no-meals') {
    body = <AppText variant="bodySmall" style={styles.soft}>{PROTEIN_MEALS.noMeals}</AppText>;
  } else if (view.state === 'no-weight') {
    body = (
      <>
        <RichText variant="constat" text={PROTEIN_MEALS.noWeight} />
        <AppText variant="bodySmall" style={styles.soft}>
          {PROTEIN_MEALS.noWeightHelp}
        </AppText>
      </>
    );
  } else {
    const scale = Math.max(MIN_SCALE_G, view.thresholdG, ...view.meals.map((m) => m.proteinG ?? 0));
    const thresholdLeft = `${(view.thresholdG / scale) * 100 * BAR_WIDTH_SHARE}%` as const;
    body = (
      <>
        <RichText variant="constat" text={proteinMealsConstat(view)} />
        <AppText variant="bodySmall" style={styles.soft}>
          {proteinMealsDetail(view)}
        </AppText>
        <View style={styles.rows}>
          {view.meals.map((m) => {
            const d = new Date(m.start);
            const minutes = d.getHours() * 60 + d.getMinutes();
            const grams = m.proteinG;
            return (
              <View key={m.start} style={styles.row} accessible accessibilityLabel={PROTEIN_MEALS.barLabel(minutes, grams)}>
                <AppText style={styles.time}>{d.getHours()} h {String(d.getMinutes()).padStart(2, '0')}</AppText>
                <View style={styles.track}>
                  <View
                    style={[
                      styles.fill,
                      { width: `${((grams ?? 0) / scale) * 100}%`, backgroundColor: m.protein ? colors.info : colors.bar },
                    ]}
                  />
                  <View pointerEvents="none" style={[styles.threshold, { left: thresholdLeft }]} />
                </View>
                <AppText style={styles.grams}>{grams === null ? PROTEIN_MEALS.noValue : `${Math.round(grams)} g`}</AppText>
              </View>
            );
          })}
        </View>
        <AppText style={styles.legend}>{proteinMealsLegend(view)}</AppText>
        <RichText variant="constat" text={proteinMealsAction(view)} />
      </>
    );
  }
  return (
    <Card style={styles.card}>
      <AppText variant="label">{PROTEIN_MEALS.title}</AppText>
      {body}
      <AppText style={styles.verdict}>{PROTEIN_MEALS.verdict}</AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  soft: { color: colors.textSoft },
  rows: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  time: { width: 56, fontSize: 13, color: colors.textSoft },
  track: { flex: 1, height: 10, borderRadius: 5, backgroundColor: colors.track, position: 'relative' },
  fill: { height: 10, borderRadius: 5 },
  threshold: { position: 'absolute', top: -3, bottom: -3, borderLeftWidth: 1.5, borderStyle: 'dashed', borderColor: colors.infoText },
  grams: { width: 48, textAlign: 'right', fontFamily: fonts.display600, fontSize: 14, color: colors.text },
  legend: { fontSize: 11, color: colors.textMuted },
  verdict: { fontSize: 12, color: colors.textMuted },
});
