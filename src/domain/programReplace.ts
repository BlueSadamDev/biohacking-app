// Remplacer une séance du programme par une autre activité (lot 9, étape 2 ; F16 et fiche L21). Calcul pur.
// Le verdict annoncé est le plus faible entre ce que permet le type d'activité et l'intensité choisie ; après la
// séance, le verdict habituel de la semaine s'applique.

import { isEasyKind, type SessionKind } from './program';
import { SETTINGS, type Settings } from './settings';
import { hasWorkZone, type WorkZone } from './workZone';

/** Rééquilibrage choisi : le but manqué ajouté à un jour libre, ou mis à la place d'une endurance douce. */
export type Rebalance = { day: string } | { target: string };

export type Replacement = { type: number; intense: boolean; zone?: WorkZone; rebalance?: Rebalance };

/** Mes remplacements : identifiant de la séance prévue, activité choisie. */
export type ProgramReplacements = ReadonlyMap<string, Replacement>;

type Replaced = { kind: SessionKind; fixed: 'relief' | 'walk' | null; run?: boolean };

export type ReplaceVerdict = 'equivalent' | 'partial' | 'other';
export type ReplaceReason =
  | 'served'
  | 'hard-instead'
  | 'near-type'
  | 'other-type'
  | 'too-easy'
  | 'too-intense'
  | 'upper-only'
  | 'legs-worked';

/** Ni les sorties en relief, ni les étapes de contrôle d'un sommet, ni la musculation du programme Force. */
export const canReplace = (s: Replaced): boolean => !s.fixed && s.kind !== 'strength';

/** La zone travaillée change la réponse : force des jambes et montée faites en salle. */
export const needsZone = (s: Replaced, type: number, settings: Settings = SETTINGS): boolean =>
  (s.kind === 'legs' || s.kind === 'climb') && hasWorkZone(type, settings);

export function replaceVerdict(s: Replaced, r: Replacement, settings: Settings = SETTINGS): { verdict: ReplaceVerdict; reason: ReplaceReason } {
  const { full, partial } = settings.programWeek.goals[s.run ? 'longRun' : s.kind];
  if (needsZone(s, r.type, settings)) {
    if (r.zone === 'upper') return { verdict: 'other', reason: 'upper-only' };
    // Haltérophilie : elle sert déjà la force des jambes. Sinon, en partie tant que les séries ne sont pas notées.
    if (s.kind === 'legs' && full.includes(r.type) && r.type !== 70) return { verdict: 'equivalent', reason: 'served' };
    return { verdict: 'partial', reason: s.kind === 'legs' ? 'legs-worked' : 'near-type' };
  }
  const byType: ReplaceVerdict = full.includes(r.type) ? 'equivalent' : partial.includes(r.type) ? 'partial' : 'other';
  // La force des jambes ne se remplace pas par de l'endurance, douce ou intense.
  if (byType === 'other' || s.kind === 'legs') return { verdict: 'other', reason: 'other-type' };
  if (s.kind === 'intensity' && !r.intense) return { verdict: 'other', reason: 'too-easy' };
  if (s.kind === 'long' && r.intense) return { verdict: 'other', reason: 'too-intense' };
  if (isEasyKind(s.kind) && r.intense) return { verdict: 'partial', reason: 'hard-instead' };
  return byType === 'partial' ? { verdict: 'partial', reason: 'near-type' } : { verdict: 'equivalent', reason: 'served' };
}

/** Le but est manqué : une endurance faite en intense le sert, seule l'alerte du quart s'affiche. */
export const missesGoal = (result: { verdict: ReplaceVerdict; reason: ReplaceReason }): boolean =>
  result.verdict !== 'equivalent' && result.reason !== 'hard-instead';

/**
 * Au plus un quart du temps d'endurance en intense : vrai si ce remplacement intense le fait dépasser. Compte les
 * minutes d'endurance et d'intensité de la semaine, faites ou prévues.
 */
export function tooMuchIntense(
  sessions: readonly (Replaced & { id: string; minutes: number; replacement?: Replacement })[],
  id: string,
  replacement: Replacement,
  settings: Settings = SETTINGS,
): boolean {
  const changed = sessions.find((s) => s.id === id);
  if (!changed || !replacement.intense || changed.kind === 'intensity') return false;
  const { full, partial } = settings.programWeek.goals.endurance;
  let total = 0;
  let hard = 0;
  for (const s of sessions) {
    const chosen = s.id === id ? replacement : s.replacement;
    const counted = chosen ? full.includes(chosen.type) || partial.includes(chosen.type) : ENDURANCE_KINDS.includes(s.kind);
    if (!counted) continue;
    total += s.minutes;
    if (chosen ? chosen.intense : s.kind === 'intensity') hard += s.minutes;
  }
  return total > 0 && hard / total > settings.programReplace.maxHardShare;
}

const ENDURANCE_KINDS: readonly SessionKind[] = ['endurance', 'run', 'long', 'intensity'];
