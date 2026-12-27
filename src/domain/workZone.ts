// Zone travaillée d'une séance de musculation ou de cross training (lot 9, étape 1 ; F16). Calcul pur.
// Ma réponse est facultative ; l'app propose d'après les séries notées, sinon d'après le même jour de la semaine.

import { SETTINGS, type Settings } from './settings';
import type { Exercise } from './strength';

export type WorkZone = 'upper' | 'lower' | 'full';

export const WORK_ZONES: readonly WorkZone[] = ['upper', 'lower', 'full'];

/** Réponse gardée pour une séance ; `zone` nulle : enregistrée sans répondre. */
export type ZoneAnswer = { sessionId: string; day: string; zone: WorkZone | null };

export type ZoneProposal = { zone: WorkZone; from: 'sets' | 'weekday' };

export const hasWorkZone = (exerciseType: number, settings: Settings = SETTINGS): boolean => settings.workZone.types.includes(exerciseType);

const weekdayOf = (day: string): number => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
};

/**
 * Proposition pour une séance. Séries : jambes (squat, soulevé de terre) « bas », développé couché « haut »,
 * les deux « complet ». Sinon ma dernière réponse pour le même jour de la semaine. Sinon rien.
 */
export function proposeZone(
  session: { id: string; day: string },
  exercises: readonly Exercise[] | null,
  answers: readonly ZoneAnswer[],
): ZoneProposal | null {
  const legs = !!exercises?.some((e) => e === 'squat' || e === 'deadlift');
  const upper = !!exercises?.includes('bench');
  if (legs || upper) return { zone: legs && upper ? 'full' : legs ? 'lower' : 'upper', from: 'sets' };
  const last = answers
    .filter((a) => a.zone !== null && a.sessionId !== session.id && a.day < session.day && weekdayOf(a.day) === weekdayOf(session.day))
    .sort((a, b) => b.day.localeCompare(a.day))[0];
  return last ? { zone: last.zone!, from: 'weekday' } : null;
}

/** Réponses par séance, sans les séances restées sans réponse. */
export const zoneMap = (answers: readonly ZoneAnswer[]): Map<string, WorkZone> =>
  new Map(answers.flatMap((a) => (a.zone === null ? [] : [[a.sessionId, a.zone] as const])));
