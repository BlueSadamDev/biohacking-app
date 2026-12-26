// Correction de la nature d'une activité (lot 7, étape 1 ; F14 point 1). Calcul pur.
// Priorité du type : ma correction, puis la règle « Toujours classer ainsi », puis le type d'origine. Appliquée
// après la fusion des activités qui se chevauchent (l'identifiant reste donc stable), avant tout calcul.

import type { ExerciseSession } from './load';
import { SETTINGS, type Settings } from './settings';

/** `type` égal à `fromType` : retour voulu au type d'origine, malgré une règle, ou détails seuls. */
export type ActivityCorrection = {
  sessionId: string;
  fromType: number;
  type: number;
  elevationM: number | null;
  packKg: number | null;
};

/** « Toujours classer ainsi » : les activités `fromType` commencées à partir de `sinceMs` deviennent `toType`. */
export type ActivityRule = { fromType: number; toType: number; sinceMs: number };

export type CorrectedSession = ExerciseSession & { originalType?: number };

function ruleFor(fromType: number, start: number, rules: readonly ActivityRule[]): ActivityRule | undefined {
  return rules.find((r) => r.fromType === fromType && start >= r.sinceMs);
}

/** Type envoyé par le bracelet, jamais perdu. */
export const originalTypeOf = (s: CorrectedSession): number => s.originalType ?? s.exerciseType;

export function correctSessions(
  sessions: readonly ExerciseSession[],
  corrections: ReadonlyMap<string, ActivityCorrection>,
  rules: readonly ActivityRule[],
): CorrectedSession[] {
  return sessions.map((s) => {
    const type = corrections.get(s.id)?.type ?? ruleFor(s.exerciseType, s.start, rules)?.toType ?? s.exerciseType;
    return type === s.exerciseType ? s : { ...s, exerciseType: type, originalType: s.exerciseType };
  });
}

/**
 * Proposer « Toujours classer ainsi » : au moins `rulePromptCount` corrections identiques, celle en cours comprise,
 * et pas déjà la même règle.
 */
export function canOfferRule(
  sessionId: string,
  fromType: number,
  toType: number,
  corrections: Iterable<ActivityCorrection>,
  rules: readonly ActivityRule[],
  settings: Settings = SETTINGS,
): boolean {
  if (fromType === toType || rules.some((r) => r.fromType === fromType && r.toType === toType)) return false;
  let same = 1;
  for (const c of corrections) if (c.sessionId !== sessionId && c.fromType === fromType && c.type === toType) same += 1;
  return same >= settings.activityCorrection.rulePromptCount;
}

/** Ligne à enregistrer, ou null quand il n'y a rien à retenir (type d'origine, sans règle ni détail). */
export function correctionToSave(
  session: CorrectedSession,
  type: number,
  details: { elevationM: number | null; packKg: number | null },
  rules: readonly ActivityRule[],
): ActivityCorrection | null {
  const fromType = originalTypeOf(session);
  const needed = type !== fromType || details.elevationM !== null || details.packKg !== null || !!ruleFor(fromType, session.start, rules);
  return needed ? { sessionId: session.id, fromType, type, ...details } : null;
}

/** Montée et poids du sac : seulement pour les activités où ils ont un sens. */
export function hasClimb(type: number, settings: Settings = SETTINGS): boolean {
  return settings.activityCorrection.climbTypes.includes(type);
}

/** Types proposés d'abord ; le type choisi y est ajouté en tête s'il n'y est pas. */
export function firstChoices(selected: number, settings: Settings = SETTINGS): number[] {
  const list = settings.activityCorrection.frequentTypes;
  return list.includes(selected) ? [...list] : [selected, ...list];
}
