// « Marche du quotidien » (décision du 27 décembre 2026) : les courtes activités calmes que le bracelet enregistre
// seul (déplacements dans la maison…). Elles restent dans la charge et les zones, mais ne comptent ni comme activité
// du programme, des progrès ou des bilans. Rien n'est effacé ; ma correction l'emporte. Calcul pur.

import type { CorrectedSession } from './activityCorrection';
import type { Sample } from './nightly';
import { SETTINGS, type Settings } from './settings';
import { sessionZones } from './zones';

export function isDailyWalk(s: CorrectedSession, samples: Sample[], hrMax: number | null, settings: Settings = SETTINGS): boolean {
  const d = settings.dailyWalk;
  // Type changé (par moi ou une règle), confirmé par moi, ou séance de la montre : jamais regroupée.
  if (!d.types.includes(s.exerciseType) || s.originalType !== undefined || s.confirmed || s.watch) return false;
  const minutes = (s.end - s.start) / 60_000;
  if (minutes >= settings.load.sessionMinMinutes) return false;
  if (minutes < d.alwaysMinutes) return true;
  const zones = hrMax === null ? null : sessionZones(s, samples, hrMax, settings);
  const total = zones?.reduce((a, b) => a + b, 0) ?? 0;
  // Sans mesure du cœur, seules les plus courtes sont regroupées.
  return zones && total > 0 ? zones[0] / total > d.calmShare : minutes < d.maxMinutesWithoutHr;
}

export const markDaily = (sessions: readonly CorrectedSession[], samples: Sample[], hrMax: number | null, settings: Settings = SETTINGS): CorrectedSession[] =>
  sessions.map((s) => (isDailyWalk(s, samples, hrMax, settings) ? { ...s, daily: true } : s));

export const withoutDaily = <T extends { daily?: boolean }>(sessions: readonly T[]): T[] => sessions.filter((s) => !s.daily);
