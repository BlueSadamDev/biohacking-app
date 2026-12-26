// Lecture des données utiles au programme (lot 7, étape 3) : point de départ, marches qui valident les étapes.

import type { CorrectedSession } from '@/domain/activityCorrection';
import { dayKey } from '@/domain/dates';
import { programBaseline, type Baseline, type Plan } from '@/domain/program';
import { SETTINGS } from '@/domain/settings';

import { loadExercises } from './healthData';
import { loadPeriods } from './periods';

const DAY_MS = 86_400_000;

export async function loadBaseline(now = new Date()): Promise<Baseline> {
  const days = Math.max(SETTINGS.program.longSessionWindowDays, SETTINGS.program.baselineDays) + 1;
  const [sessions, periods] = await Promise.all([loadExercises(now.getTime() - days * DAY_MS), loadPeriods()]);
  return programBaseline(sessions, periods, dayKey(now));
}

export async function loadPlanSessions(plan: Plan): Promise<CorrectedSession[]> {
  const [y, m, d] = plan.start.split('-').map(Number);
  return loadExercises(new Date(y, m - 1, d).getTime());
}
