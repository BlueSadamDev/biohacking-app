// Séances de la montre Suunto (lot 7, étape 2 ; F14 point 2). Calcul pur.
// Une séance de la montre qui recouvre celle du bracelet la complète au lieu de créer un doublon : la montre donne le
// type, la distance et la montée ; le bracelet garde l'identifiant, la fréquence cardiaque et la charge.

import type { FitSession } from './fit';
import type { ExerciseSession, WatchTotals } from './load';
import { SETTINGS, type Settings } from './settings';

export const SUUNTO_ORIGIN = 'com.stt.android.suunto';

export type WatchSession = {
  id: string;
  start: number;
  end: number;
  /** Type Health Connect ; null : la montre ne le précise pas. */
  type: number | null;
  distanceM: number | null;
  elevationM: number | null;
  avgHr: number | null;
  packKg: number | null;
  /** « Séparer les deux » : jamais réunie avec le bracelet. */
  separate: boolean;
};

const RUN = 56;
const TREADMILL = 57;
const HIKE = 37;
const WALK = 79;
/** Sport FIT → type Health Connect ; null : sport non précisé. Les autres sports ne sont pas importés. */
const SPORT_TYPE: Record<number, number | null> = { 0: null, 1: RUN, 11: WALK, 16: HIKE, 17: HIKE };
/** Précisions FIT de la course en salle : tapis, course en intérieur. */
const INDOOR_RUN = [1, 45];

/** Séance à garder, ou null si le sport n'est ni la course, ni la marche, ni la randonnée. */
export function toWatchSession(s: FitSession): WatchSession | null {
  const sportType = SPORT_TYPE[s.sport];
  if (sportType === undefined) return null;
  const type = sportType === RUN && s.subSport !== null && INDOOR_RUN.includes(s.subSport) ? TREADMILL : sportType;
  return {
    // Le début identifie la sortie : le même fichier importé deux fois est reconnu.
    id: `suunto-${s.start}`,
    start: s.start,
    end: s.end,
    type,
    distanceM: s.distanceM,
    elevationM: s.elevationM,
    avgHr: s.avgHr,
    packKg: null,
    separate: false,
  };
}

/** Les deux enregistrements décrivent la même sortie : recouvrement de plus de la moitié du plus court. */
function sameOuting(a: { start: number; end: number }, b: { start: number; end: number }, settings: Settings): boolean {
  const overlap = Math.min(a.end, b.end) - Math.max(a.start, b.start);
  const shortest = Math.min(a.end - a.start, b.end - b.start);
  return shortest > 0 && overlap / shortest > settings.watch.joinMinOverlap;
}

const longest = <T extends { start: number; end: number }>(list: readonly T[]): T =>
  list.reduce((x, y) => (y.end - y.start > x.end - x.start ? y : x));

/** Total de plusieurs fichiers ; null si l'un d'eux manque (un total partiel serait faux). */
function total(values: readonly (number | null)[]): number | null {
  return values.reduce<number | null>((sum, v) => (sum === null || v === null ? null : sum + v), 0);
}

function totalsOf(list: readonly WatchSession[]): WatchTotals {
  const minutes = list.reduce((sum, w) => sum + (w.end - w.start), 0);
  const beats = total(list.map((w) => (w.avgHr === null ? null : w.avgHr * (w.end - w.start))));
  const packs = list.map((w) => w.packKg).filter((p): p is number => p !== null);
  return {
    ids: list.map((w) => w.id),
    type: longest(list).type,
    distanceM: total(list.map((w) => w.distanceM)),
    elevationM: total(list.map((w) => w.elevationM)),
    avgHr: beats === null || minutes === 0 ? null : beats / minutes,
    packKg: packs.length ? Math.max(...packs) : null,
  };
}

/**
 * Réunit les séances de la montre avec celles du bracelet (déjà fusionnées entre elles). Une sortie en plusieurs
 * morceaux, d'un côté ou de l'autre, reste une seule séance, du premier début à la dernière fin.
 */
export function joinWatchSessions(
  bracelet: readonly ExerciseSession[],
  watch: readonly WatchSession[],
  settings: Settings = SETTINGS,
): ExerciseSession[] {
  type Group = { bracelet: ExerciseSession[]; watch: WatchSession[] };
  let groups: Group[] = bracelet.map((b) => ({ bracelet: [b], watch: [] }));
  const alone: WatchSession[] = [];
  for (const w of watch) {
    const matches = w.separate ? [] : groups.filter((g) => g.bracelet.some((b) => sameOuting(b, w, settings)));
    if (matches.length === 0) {
      alone.push(w);
      continue;
    }
    const joined: Group = { bracelet: matches.flatMap((g) => g.bracelet), watch: [...matches.flatMap((g) => g.watch), w] };
    groups = [...groups.filter((g) => !matches.includes(g)), joined];
  }
  const joined = groups.map((g): ExerciseSession => {
    if (g.watch.length === 0) return g.bracelet[0];
    const main = longest(g.bracelet);
    const all = [...g.bracelet, ...g.watch];
    const watchTotals = totalsOf(g.watch);
    return {
      ...main,
      start: Math.min(...all.map((x) => x.start)),
      end: Math.max(...all.map((x) => x.end)),
      exerciseType: watchTotals.type ?? main.exerciseType,
      watch: watchTotals,
    };
  });
  const single = alone.map(
    (w): ExerciseSession => ({ id: w.id, start: w.start, end: w.end, exerciseType: w.type ?? 0, origin: SUUNTO_ORIGIN, watch: totalsOf([w]) }),
  );
  return [...joined, ...single].sort((a, b) => a.start - b.start);
}

/** Allure (secondes par km), pauses comprises. */
export function paceSecondsPerKm(w: Pick<WatchSession, 'start' | 'end' | 'distanceM'>): number | null {
  return w.distanceM ? (w.end - w.start) / 1000 / (w.distanceM / 1000) : null;
}

/** Vitesse de montée (mètres par heure), pauses comprises. */
export function climbPerHour(w: Pick<WatchSession, 'start' | 'end' | 'elevationM'>): number | null {
  return w.elevationM && w.end > w.start ? w.elevationM / ((w.end - w.start) / 3_600_000) : null;
}

export const isRun = (type: number | null): boolean => type === RUN || type === TREADMILL;
