// Préparation de la nuit (lot 6, étape 1 ; F12 point 2, fiches L6, L7, L8 et L19). Calculs purs.
//
// 1. Dette de sommeil : sur les 7 dernières nuits, somme de (besoin − durée dormie). Une nuit plus longue que le
//    besoin rembourse d'autant ; la dette ne descend jamais sous 0 ; les nuits sans données ne comptent pas ;
//    « non calculable » sous 5 nuits mesurées. Les nuits des jours étiquetés comptent (la dette est réelle).
// 2. Heure de réveil prévue : médiane des 14 dernières nuits du même type de jour que demain (jour travaillé
//    du lundi au vendredi, jour libre le week-end), hors jours étiquetés ; au moins 5 nuits.
// 3. Heure de coucher conseillée = réveil prévu − besoin − temps pour s'endormir − rattrapage (un quart de la
//    dette, au plus 30 min), jamais plus d'une heure avant le coucher habituel, arrondie à 5 min.
// Tout est recalculé à chaque affichage, jamais enregistré. Aucune alerte : un repère, pas un verdict.

import { addDays } from './dates';
import type { NightValue } from './nightly';
import { isTaggedDay, type Period } from './periods';
import { SETTINGS, type Settings } from './settings';
import { chosenWake, NO_WAKE_PLAN, type WakePlan } from './wakePlan';

export type DayType = 'work' | 'free';

/** Une des 7 nuits de la dette (la plus ancienne d'abord). */
export type DebtNight = {
  /** Date du réveil. */
  date: string;
  /** Minutes dormies ; null = nuit sans données. */
  asleepMinutes: number | null;
  /** besoin − dormi (négatif : la nuit rembourse) ; null = nuit sans données. */
  deltaMinutes: number | null;
  /** Le jour est étiqueté (période) : la nuit compte quand même. */
  tagged: boolean;
};

export type SleepDebt =
  | { state: 'ok'; minutes: number; measured: number; nights: DebtNight[] }
  | { state: 'insufficient'; measured: number; nights: DebtNight[] };

/** Heure habituelle d'un type de jour : médiane des dernières nuits de ce type. */
export type Typical =
  | { state: 'ok'; dayType: DayType; nights: number; wakeMinutes: number; bedMinutes: number }
  | { state: 'insufficient'; dayType: DayType; nights: number };

export type BedtimeAdvice =
  | { state: 'none' }
  | {
      state: 'ok';
      /** Minutes depuis minuit (0 à 1439). */
      bedMinutes: number;
      wakeMinutes: number;
      needMinutes: number;
      /** Rattrapage compris dans l'heure conseillée (0 sans dette ou dette non calculable). */
      catchUpMinutes: number;
      /** Coucher avancé de plus d'une heure : l'heure conseillée a été limitée. */
      limited: boolean;
      /** Lever choisi très tard : l'heure conseillée reste à une heure du coucher habituel au plus. */
      limitedLate: boolean;
      /** Le lever vient du semainier ou de l'exception, pas des habitudes. */
      chosen: boolean;
      /** Coucher habituel (minutes depuis minuit) ; null tant qu'il n'est pas connu (lever choisi). */
      usualBedMinutes: number | null;
    };

export type SleepPrep = {
  today: string;
  needMinutes: number;
  /** Aujourd'hui est un jour étiqueté (période) : l'anneau est gris, aucun rappel. */
  period: boolean;
  debt: SleepDebt;
  typical: Typical;
  advice: BedtimeAdvice;
};

const MINUTE_MS = 60_000;

/** Jour de la semaine d'une clé de jour (0 = dimanche). */
function weekdayOf(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

export function dayTypeOf(key: string, settings: Settings = SETTINGS): DayType {
  return settings.sleepPrep.freeWeekdays.includes(weekdayOf(key)) ? 'free' : 'work';
}

/** Minutes depuis minuit, en heure locale. */
function minuteOfDay(ms: number): number {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
}

/** Minutes depuis midi : un coucher à 23 h 30 et un autre à 0 h 30 restent proches l'un de l'autre. */
const sinceNoon = (minuteOfDay: number) => (((minuteOfDay - 720) % 1440) + 1440) % 1440;
const fromNoon = (v: number) => (v + 720) % 1440;

/** Médiane arrondie à la minute (null si la liste est vide). */
function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return Math.round(sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2);
}

/** Les 7 dernières nuits (jusqu'à celle du jour comprise) et la dette qui en découle. */
export function sleepDebt(
  nights: readonly NightValue[],
  today: string,
  periods: readonly Period[],
  needMinutes: number,
  settings: Settings = SETTINGS,
): SleepDebt {
  const p = settings.sleepPrep;
  const byDate = new Map<string, NightValue>();
  for (const n of nights) if (!byDate.has(n.date)) byDate.set(n.date, n);
  const list: DebtNight[] = [];
  for (let i = p.debtNights - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    const night = byDate.get(date);
    list.push({
      date,
      asleepMinutes: night ? night.asleepMinutes : null,
      deltaMinutes: night ? needMinutes - night.asleepMinutes : null,
      tagged: isTaggedDay(date, periods),
    });
  }
  const measured = list.filter((n) => n.deltaMinutes !== null);
  if (measured.length < p.debtMinNights) return { state: 'insufficient', measured: measured.length, nights: list };
  const sum = measured.reduce((total, n) => total + (n.deltaMinutes as number), 0);
  return { state: 'ok', minutes: Math.max(0, Math.round(sum)), measured: measured.length, nights: list };
}

/**
 * Heure de réveil et de coucher habituels des nuits du même type que la nuit qui finit le jour `wakeDate`.
 * Nuits écartées : jours étiquetés et nuits décalées (sommeil de l'après-midi, ni réveil ni coucher habituel).
 */
export function typicalNights(
  nights: readonly NightValue[],
  today: string,
  wakeDate: string,
  periods: readonly Period[],
  settings: Settings = SETTINGS,
): Typical {
  const p = settings.sleepPrep;
  const dayType = dayTypeOf(wakeDate, settings);
  const oldest = addDays(today, -p.lookbackDays);
  const same = nights
    .filter((n) => n.date <= today && n.date >= oldest && !n.late && dayTypeOf(n.date, settings) === dayType && !isTaggedDay(n.date, periods))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, p.typicalNights);
  if (same.length < p.typicalMinNights) return { state: 'insufficient', dayType, nights: same.length };
  const wake = median(same.map((n) => minuteOfDay(n.sleep.end))) as number;
  const bed = fromNoon(median(same.map((n) => sinceNoon(minuteOfDay(n.sleep.start)))) as number);
  return { state: 'ok', dayType, nights: same.length, wakeMinutes: wake, bedMinutes: bed };
}

/** Heure de coucher conseillée pour ce soir ; `none` sans heure de réveil connue. */
export function bedtimeAdvice(
  typical: Typical,
  debt: SleepDebt,
  needMinutes: number,
  settings: Settings = SETTINGS,
  chosen: number | null = null,
): BedtimeAdvice {
  const wake = chosen ?? (typical.state === 'ok' ? typical.wakeMinutes : null);
  if (wake === null) return { state: 'none' };
  const p = settings.sleepPrep;
  const catchUp = debt.state === 'ok' ? Math.round(Math.min(debt.minutes * p.catchUpShare, p.catchUpMaxMinutes)) : 0;
  // Tout est compté depuis midi, pour que le minuit ne casse pas les comparaisons.
  const wanted = sinceNoon(wake - needMinutes - p.fallAsleepMinutes - catchUp);
  const usual = typical.state === 'ok' ? sinceNoon(typical.bedMinutes) : null;
  const floor = usual === null ? -Infinity : usual - p.maxEarlierThanUsualMinutes;
  const ceiling = usual === null || chosen === null ? Infinity : usual + p.maxLaterThanUsualMinutes;
  const limited = wanted < floor;
  const limitedLate = wanted > ceiling;
  let value = Math.round(Math.min(Math.max(wanted, floor), ceiling) / p.roundMinutes) * p.roundMinutes;
  // L'arrondi ne doit pas repasser les limites.
  if (limited && value < floor) value += p.roundMinutes;
  if (limitedLate && value > ceiling) value -= p.roundMinutes;
  return {
    state: 'ok',
    bedMinutes: fromNoon(value),
    wakeMinutes: wake,
    needMinutes,
    // Limitée : une partie du rattrapage est reportée aux soirs suivants.
    catchUpMinutes: limited ? Math.max(0, catchUp - Math.round(floor - wanted)) : limitedLate ? 0 : catchUp,
    limited,
    limitedLate,
    chosen: chosen !== null,
    usualBedMinutes: typical.state === 'ok' ? typical.bedMinutes : null,
  };
}

/** Tout le calcul de la nuit pour le jour `today` (le réveil prévu est celui de demain). */
export function buildSleepPrep(
  nights: readonly NightValue[],
  today: string,
  periods: readonly Period[],
  needMinutes: number = SETTINGS.sleepPrep.needDefaultMinutes,
  settings: Settings = SETTINGS,
  plan: WakePlan = NO_WAKE_PLAN,
): SleepPrep {
  const debt = sleepDebt(nights, today, periods, needMinutes, settings);
  const typical = typicalNights(nights, today, addDays(today, 1), periods, settings);
  return {
    today,
    needMinutes,
    period: isTaggedDay(today, periods),
    debt,
    typical,
    advice: bedtimeAdvice(typical, debt, needMinutes, settings, chosenWake(plan, addDays(today, 1))),
  };
}

/**
 * Moment du rappel du coucher (millisecondes depuis 1970) : 30 min avant l'heure conseillée de ce soir.
 * null : pas d'heure conseillée, période en cours, ou rappel déjà passé.
 */
export function bedtimeReminderAt(prep: SleepPrep, now: number, settings: Settings = SETTINGS): number | null {
  if (prep.period || prep.advice.state !== 'ok') return null;
  const [y, m, d] = prep.today.split('-').map(Number);
  const bed = new Date(y, m - 1, d, 12, sinceNoon(prep.advice.bedMinutes)).getTime();
  const at = bed - settings.sleepPrep.reminderLeadMinutes * MINUTE_MS;
  return at > now ? at : null;
}

/** Heure du rappel en minutes depuis minuit (pour le texte des Réglages et de l'accueil). */
export function reminderMinuteOfDay(at: number): number {
  return minuteOfDay(at);
}
