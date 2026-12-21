// Masse grasse et tour de taille (lot 6, étape 3 ; F12 point 4, fiches M3 et M4). Calculs purs.
// - Masse grasse : saisie à la main (journal du matin), estimation d'une balance ; moyenne sur 14 jours,
//   au moins 4 saisies, une variation de moins d'1 point n'est jamais présentée comme un changement.
// - Tour de taille : une mesure par mois ; un changement de moins d'1 cm n'est jamais présenté comme un
//   changement ; rappel quand la dernière mesure a plus de 30 jours.
// Jamais « muscle » ou « gras » conclu d'une seule mesure ; aucun seuil de risque (tout est comparé à mes
// propres mesures) ; aucun lien observé. Recalculé à chaque affichage.

import { parseNumber } from './profile';
import { addDays, daysBetween } from './dates';
import { SETTINGS, type Settings } from './settings';

export type MeasureKind = 'body_fat' | 'waist';

/** Une mesure rangée en base : une par jour et par type. */
export type BodyMeasure = { kind: MeasureKind; date: string; value: number };

/** Masse grasse tapée dans le journal : null si vide, 'invalid' hors de 3 à 60 %. */
export function parseBodyFat(text: string, settings: Settings = SETTINGS): number | null | 'invalid' {
  return parseNumber(text, settings.bodyMeasures.fatMinPct, settings.bodyMeasures.fatMaxPct, 1);
}

/** Tour de taille tapé dans la feuille : null si vide, 'invalid' hors de 40 à 200 cm. */
export function parseWaist(text: string, settings: Settings = SETTINGS): number | null | 'invalid' {
  return parseNumber(text, settings.bodyMeasures.waistMin, settings.bodyMeasures.waistMax, 1);
}

export type Direction = 'down' | 'up' | 'stable';

const direction = (change: number, threshold: number): Direction =>
  Math.abs(change) < threshold ? 'stable' : change < 0 ? 'down' : 'up';

const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;

function between(measures: readonly BodyMeasure[], kind: MeasureKind, from: string, to: string): number[] {
  return measures.filter((m) => m.kind === kind && m.date >= from && m.date <= to).map((m) => m.value);
}

export type FatTrend =
  | { state: 'not-enough'; count: number; required: number }
  | {
      state: 'ok';
      /** Moyenne des saisies des 14 derniers jours (estimation). */
      average: number;
      count: number;
      /** Variation sur 4 semaines (points) ; null sans assez de saisies sur les 14 jours d'avant. */
      change: number | null;
      /** Sens du changement ; null quand la variation n'est pas calculable. « stable » sous 1 point. */
      direction: Direction | null;
      curve: { date: string; value: number | null }[];
    };

/** Tendance de la masse grasse au jour `today`. */
export function fatTrend(measures: readonly BodyMeasure[], today: string, settings: Settings = SETTINGS): FatTrend {
  const b = settings.bodyMeasures;
  const smooth = b.fatSmoothDays;
  const window = (day: string) => between(measures, 'body_fat', addDays(day, -(smooth - 1)), day);
  const current = window(today);
  if (current.length < b.fatMinEntries) return { state: 'not-enough', count: current.length, required: b.fatMinEntries };
  const average = mean(current);
  const before = window(addDays(today, -b.fatChangeDays + smooth));
  // Moyenne d'il y a 4 semaines : les `smooth` jours qui finissent 28 - 14 jours avant aujourd'hui.
  const change = before.length >= b.fatMinEntries ? average - mean(before) : null;
  const curve = Array.from({ length: b.fatChartDays }, (_, i) => {
    const date = addDays(today, -(b.fatChartDays - 1 - i));
    const values = window(date);
    return { date, value: values.length >= b.fatCurveMinEntries ? mean(values) : null };
  });
  return {
    state: 'ok',
    average,
    count: current.length,
    change,
    direction: change === null ? null : direction(change, b.fatChangePoints),
    curve,
  };
}

export type WaistTrend = {
  /** Dernière mesure ; null sans mesure. */
  last: { date: string; value: number } | null;
  /** Jours depuis la dernière mesure ; null sans mesure. */
  ageDays: number | null;
  /** Le récap du matin rappelle la mesure (jamais mesuré, ou plus de 30 jours). */
  reminderDue: boolean;
  /** Variation sur environ 4 semaines (cm) ; null sans mesure de comparaison. */
  change: number | null;
  direction: Direction | null;
  /** Un point par mois (la dernière mesure du mois), du plus ancien au plus récent. */
  months: { month: string; value: number }[];
};

/** Tendance du tour de taille au jour `today`. */
export function waistTrend(measures: readonly BodyMeasure[], today: string, settings: Settings = SETTINGS): WaistTrend {
  const b = settings.bodyMeasures;
  const waists = measures
    .filter((m) => m.kind === 'waist' && m.date <= today)
    .sort((a, c) => (a.date < c.date ? -1 : 1));
  const last = waists.length > 0 ? waists[waists.length - 1] : null;
  const ageDays = last ? daysBetween(last.date, today) : null;

  let change: number | null = null;
  if (last) {
    const wanted = addDays(last.date, -b.waistChangeDays);
    let best: BodyMeasure | null = null;
    for (const m of waists) {
      if (m === last) continue;
      const gap = Math.abs(daysBetween(m.date, wanted));
      if (gap <= b.waistChangeToleranceDays && (best === null || gap < Math.abs(daysBetween(best.date, wanted)))) best = m;
    }
    if (best) change = last.value - best.value;
  }

  const byMonth = new Map<string, number>();
  for (const m of waists) byMonth.set(m.date.slice(0, 7), m.value);
  const months = [...byMonth].map(([month, value]) => ({ month, value })).slice(-b.waistChartMonths);

  return {
    last: last ? { date: last.date, value: last.value } : null,
    ageDays,
    reminderDue: last === null || (ageDays as number) > b.waistReminderDays,
    change,
    direction: change === null ? null : direction(change, b.waistChangeCm),
    months,
  };
}
