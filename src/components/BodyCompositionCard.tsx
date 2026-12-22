// Composition corporelle, une carte par écran de détail (refonte, étape 3) : courbe du poids lissé (écran Poids),
// masse grasse estimée, tour de taille. L'onglet Sport n'en montre qu'une ligne chacune.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { scheduleMorningNotifications } from '@/background/morningNotification';
import { saveMeasure } from '@/db/bodyMeasures';
import type { BodyExtras } from '@/db/sportData';
import type { BodyComposition } from '@/domain/bodyComposition';
import { dayKey } from '@/domain/dates';
import {
  BODY_MEASURES,
  fatNotEnough,
  fatValue,
  shortMonth,
  waistValue,
  weightLegend,
} from '@/domain/texts/bodyMeasures';
import { BODY } from '@/domain/texts/sport';
import { SPORT_ROWS } from '@/domain/texts/sportRows';

import { AppText } from './AppText';
import { SecondaryButton } from './Buttons';
import { Card } from './Card';
import { formatDecimal } from './format';
import { colors, fonts } from './theme';
import { WaistSheet } from './WaistSheet';

const CURVE_HEIGHT = 72;
const WAIST_HEIGHT = 56;

export function formatTrend(kgPerWeek: number): string {
  const r = Math.round(kgPerWeek * 100) / 100;
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${formatDecimal(Math.abs(r), 2)} kg / semaine`;
}

export function targetText(c: BodyComposition): string | null {
  if (c.targetKg === null) return BODY.noTarget;
  if (c.gapToTarget === null) return null;
  const cible = `${formatDecimal(c.targetKg, 1)} kg`;
  if (c.targetReached) return `Cible de ${cible} atteinte`;
  return c.gapToTarget < 0
    ? `${formatDecimal(-c.gapToTarget, 1)} kg sous ta cible (${cible})`
    : `${formatDecimal(c.gapToTarget, 1)} kg au-dessus de ta cible (${cible})`;
}

export const TONE_COLOR = { good: colors.good, mid: colors.mid, neutral: colors.textSoft } as const;

/** Courbe du poids lissé, avec la cible en pointillé si elle est dans l'échelle utile. */
export function WeightCurve({
  points,
  target,
  color = colors.text,
  dashed = false,
}: {
  points: { value: number | null }[];
  target: number | null;
  color?: string;
  dashed?: boolean;
}) {
  const [width, setWidth] = useState(0);
  const values = points.map((p) => p.value).filter((v): v is number => v !== null);
  const refs = target !== null ? [...values, target] : values;
  const min = Math.min(...refs) - 0.3;
  const max = Math.max(...refs) + 0.3;
  const x = (i: number) => (points.length > 1 ? (i / (points.length - 1)) * width : 0);
  const y = (v: number) => CURVE_HEIGHT - ((v - min) / (max - min || 1)) * CURVE_HEIGHT;

  let d = '';
  let drawing = false;
  points.forEach((p, i) => {
    if (p.value === null) {
      drawing = false;
      return;
    }
    d += `${drawing ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)} `;
    drawing = true;
  });

  return (
    <View style={{ height: CURVE_HEIGHT }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && values.length > 0 && (
        <Svg width={width} height={CURVE_HEIGHT}>
          {target !== null && (
            <Line x1={0} x2={width} y1={y(target)} y2={y(target)} stroke={colors.textMuted} strokeDasharray="4 4" />
          )}
          <Path d={d} stroke={color} strokeWidth={2} strokeDasharray={dashed ? '5 4' : undefined} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      )}
    </View>
  );
}

/** Courbe des mois du tour de taille : un point par mois relié par un trait, mois en dessous. */
function WaistMonths({ months }: { months: { month: string; value: number }[] }) {
  const [width, setWidth] = useState(0);
  const values = months.map((m) => m.value);
  const min = Math.min(...values) - 1;
  const max = Math.max(...values) + 1;
  const x = (i: number) => (months.length > 1 ? 8 + (i / (months.length - 1)) * (width - 16) : width / 2);
  const y = (v: number) => WAIST_HEIGHT - 8 - ((v - min) / (max - min || 1)) * (WAIST_HEIGHT - 16);
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <Svg width={width} height={WAIST_HEIGHT}>
          {months.slice(1).map((m, i) => (
            <Line key={m.month} x1={x(i)} y1={y(months[i].value)} x2={x(i + 1)} y2={y(m.value)} stroke={colors.border} strokeWidth={2} />
          ))}
          {months.map((m, i) => (
            <Circle key={m.month} cx={x(i)} cy={y(m.value)} r={4} fill={colors.info} />
          ))}
        </Svg>
      )}
      <View style={styles.monthRow}>
        {months.map((m) => (
          <AppText key={m.month} variant="small" style={styles.legendText}>
            {shortMonth(m.month)}
          </AppText>
        ))}
      </View>
    </View>
  );
}

/** Courbe du poids lissé sur 8 semaines, avec la cible, et les pesées retenues (écran Poids). */
export function WeightCurveCard({ data, weighings }: { data: BodyComposition; weighings: BodyExtras['weighings'] | null }) {
  return (
    <Card style={styles.card}>
      <AppText variant="label">{SPORT_ROWS.curve}</AppText>
      {data.curve.some((p) => p.value !== null) && <WeightCurve points={data.curve} target={data.targetKg} color={colors.info} />}
      {data.targetKg !== null && (
        <AppText variant="small" style={styles.legendText}>
          {SPORT_ROWS.curveTarget}
        </AppText>
      )}
      <AppText variant="small">{weightLegend(weighings)}</AppText>
    </Card>
  );
}

/** Masse grasse : toujours une estimation, jamais une mesure exacte. */
export function FatCard({ fat }: { fat: BodyExtras['fat'] }) {
  return (
    <Card style={styles.card}>
      <AppText variant="label">{BODY_MEASURES.fatEstimate}</AppText>
      {fat.state === 'ok' ? (
        <>
          <AppText style={styles.value}>{fatValue(fat)}</AppText>
          {fat.curve.some((p) => p.value !== null) && <WeightCurve points={fat.curve} target={null} color={colors.bar} dashed />}
          <AppText variant="small">{BODY_MEASURES.fatLegend}</AppText>
        </>
      ) : (
        <AppText variant="bodySmall" style={styles.soft}>
          {fatNotEnough(fat.count, fat.required)}
        </AppText>
      )}
    </Card>
  );
}

/** Tour de taille : dernière mesure, un point par mois et le bouton de mesure. */
export function WaistCard({ waist, onSaved }: { waist: BodyExtras['waist']; onSaved: () => void }) {
  const [sheet, setSheet] = useState(false);

  async function saveWaist(cm: number): Promise<boolean> {
    try {
      await saveMeasure('waist', dayKey(new Date()), cm);
      setSheet(false);
      onSaved();
      scheduleMorningNotifications().catch(() => undefined);
      return true;
    } catch {
      return false;
    }
  }

  return (
    <>
      <Card style={styles.card}>
        {waist.last ? (
          <>
            <AppText style={styles.value}>{waistValue(waist)}</AppText>
            {waist.months.length > 0 && <WaistMonths months={waist.months} />}
          </>
        ) : (
          <AppText variant="bodySmall" style={styles.soft}>
            {BODY_MEASURES.waistNone}
          </AppText>
        )}
        <AppText variant="small">{BODY_MEASURES.sheetFrequency}</AppText>
      </Card>
      <SecondaryButton title={BODY_MEASURES.waistButton} onPress={() => setSheet(true)} />
      <WaistSheet visible={sheet} onSave={saveWaist} onClose={() => setSheet(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  monthRow: { flexDirection: 'row', justifyContent: 'space-between' },
  soft: { color: colors.textSoft },
  value: { fontFamily: fonts.display600, fontSize: 28, color: colors.text },
  legendText: { fontSize: 11 },
});
