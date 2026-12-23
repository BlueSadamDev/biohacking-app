// Lecture et calcul de la récupération par sport (lot 6b, étape 4) : rien n'est enregistré.

import { dayKey } from '@/domain/dates';
import { SETTINGS } from '@/domain/settings';
import { sportRecovery, type SportRecovery } from '@/domain/sportRecovery';

import { loadExercises, loadNights } from './healthData';
import { loadPeriods } from './periods';

const DAY_MS = 86_400_000;

export async function loadSportRecovery(now = new Date()): Promise<SportRecovery[]> {
  const { windowDays, maxDays } = SETTINGS.analyses.sportRecovery;
  const [nights, sessions, periods] = await Promise.all([
    // La norme d'une séance ancienne demande les nuits d'avant.
    loadNights(windowDays + SETTINGS.norms.hrvBaselineDays + maxDays),
    loadExercises(now.getTime() - (windowDays + 1) * DAY_MS),
    loadPeriods(),
  ]);
  return sportRecovery(nights, sessions, periods, dayKey(now));
}
