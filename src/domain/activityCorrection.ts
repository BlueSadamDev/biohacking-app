// Correction de la nature d'une activité (lot 7, étape 1 ; F14 point 1). Calcul pur.
// Priorité du type : ma correction, puis la montre, puis la règle « Toujours classer ainsi », puis le bracelet.
// Appliquée après la fusion des activités qui se chevauchent et la réunion avec la montre (l'identifiant reste donc stable), avant tout calcul.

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

export type CorrectedSession = ExerciseSession & {
  originalType?: number;
  /** Ma saisie, sinon la montre ; absent si inconnu. */
  elevationM?: number;
  packKg?: number;
  /** J'ai enregistré mon choix pour cette activité, même sans changer son type. */
  confirmed?: boolean;
  /** Courte activité calme, regroupée en « Marche du quotidien » (dailyWalk.ts). */
  daily?: boolean;
};

const settingsTypes = SETTINGS.dailyWalk.types;

/** La règle vise le type envoyé par le bracelet : elle ne s'applique pas quand la montre a donné le type. */
const typedByWatch = (s: ExerciseSession): boolean => s.watch != null && s.watch.type !== null;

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
    const mine = corrections.get(s.id);
    const rule = typedByWatch(s) ? undefined : ruleFor(s.exerciseType, s.start, rules);
    const type = mine?.type ?? rule?.toType ?? s.exerciseType;
    const elevationM = mine?.elevationM ?? s.watch?.elevationM ?? null;
    const packKg = mine?.packKg ?? s.watch?.packKg ?? null;
    return {
      ...s,
      ...(type !== s.exerciseType && { exerciseType: type, originalType: s.exerciseType }),
      ...(elevationM !== null && { elevationM }),
      ...(packKg !== null && { packKg }),
      ...(mine && settingsTypes.includes(mine.fromType) && { confirmed: true }),
    };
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
  // Ce que dit déjà la montre n'est pas recopié : la correction ne garde que ce que j'ai changé.
  const elevationM = details.elevationM === (session.watch?.elevationM ?? null) ? null : details.elevationM;
  const packKg = details.packKg === (session.watch?.packKg ?? null) ? null : details.packKg;
  const rule = typedByWatch(session) ? undefined : ruleFor(fromType, session.start, rules);
  // Une « marche du quotidien » enregistrée sans changement reste une ligne : c'est ainsi que je la fais compter.
  const needed = type !== fromType || elevationM !== null || packKg !== null || !!rule || !!session.daily || !!session.confirmed;
  return needed ? { sessionId: session.id, fromType, type, elevationM, packKg } : null;
}

/** « Montée manquante » : une randonnée sans montée, ni de la montre ni saisie. */
export function missesElevation(s: CorrectedSession, settings: Settings = SETTINGS): boolean {
  return s.elevationM === undefined && settings.watch.elevationExpectedTypes.includes(s.exerciseType);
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
