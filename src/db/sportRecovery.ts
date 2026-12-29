// Lecture et calcul de la récupération par sport (lot 6b, étape 4) : rien n'est enregistré.

import { dayKey } from '@/domain/dates';
import { SETTINGS } from '@/domain/settings';
import { sportRecovery, type SportRecovery } from '@/domain/sportRecovery';
import { zoneMap } from '@/domain/workZone';

import { loadExercises, loadNights } from './healthData';
import { loadPeriods } from './periods';
import { loadZoneAnswers } from './workZones';

const DAY_MS = 86_400_000;

/** `byZone` faux (programme, bilans) : la musculation reste un seul sport. */
export async function loadSportRecovery(now = new Date(), { byZone = true } = {}): Promise<SportRecovery[]> {
  const { windowDays, maxDays } = SETTINGS.analyses.sportRecovery;
  const [nights, sessions, periods, answers] = await Promise.all([
    // La norme d'une séance ancienne demande les nuits d'avant.
    loadNights(windowDays + SETTINGS.norms.hrvBaselineDays + maxDays),
    loadExercises(now.getTime() - (windowDays + 1) * DAY_MS),
    loadPeriods(),
    byZone ? loadZoneAnswers() : [],
  ]);
  return sportRecovery(nights, sessions, periods, dayKey(now), SETTINGS, zoneMap(answers));
}
