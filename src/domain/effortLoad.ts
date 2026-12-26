// Charge combinant fréquence cardiaque et note d'effort (lot 5d, étape 4 ; cahier des charges F10,
// point 4 ; fiche L2). Calculs purs.
// 1. Vérification : sur les séances d'endurance qui ont une charge cardiaque mesurée (TRIMP) et une charge
//    perçue (note × minutes), lien entre les deux (corrélation de Pearson) et facteur personnel (médiane de
//    TRIMP ÷ charge perçue), pour mettre les deux charges à la même échelle.
// 2. Règle, active seulement avec au moins `minSessions` séances et un lien d'au moins `minCorrelation` :
//    - musculation et escalade notées : charge perçue × facteur (la charge cardiaque les sous-estime) ;
//    - autres activités notées sans fréquence cardiaque : charge perçue × facteur, avant l'estimation
//      d'après les activités du même type (lot 5b) ;
//    - activité sans note, ou endurance mesurée : rien ne change.

import type { SessionLoad } from './load';
import { pearson } from './stats';
import { SETTINGS, type Settings } from './settings';

/** Règle active : charges perçues par activité et facteur personnel. */
export type EffortCombination = { perceived: ReadonlyMap<string, number>; factor: number };

export type EffortCheck = {
  /** Séances d'endurance avec les deux charges. */
  sessions: number;
  required: number;
  /** Lien entre les deux charges (−1 à 1) ; null avec moins de 3 séances ou des charges toutes égales. */
  correlation: number | null;
  /** Facteur personnel (TRIMP par point de charge perçue) ; null sans séance. */
  factor: number | null;
  active: boolean;
};

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/** Vérification sur les séances d'endurance (charges cardiaques calculées sans les notes). */
export function effortCheck(
  hrLoads: readonly SessionLoad[],
  perceived: ReadonlyMap<string, number>,
  settings: Settings = SETTINGS,
): EffortCheck {
  const e = settings.evidence.effortLoad;
  const pairs = hrLoads
    .filter((l) => e.enduranceTypes.includes(l.exerciseType) && l.trimp !== null && !l.estimated && !l.fromEffort && !l.fromWatch)
    .map((l) => ({ trimp: l.trimp as number, perceived: perceived.get(l.id) ?? 0 }))
    .filter((p) => p.perceived > 0);
  const correlation = pairs.length >= 3 ? pearson(pairs.map((p) => p.trimp), pairs.map((p) => p.perceived)) : null;
  const factor = pairs.length ? median(pairs.map((p) => p.trimp / p.perceived)) : null;
  const active = pairs.length >= e.minSessions && correlation !== null && correlation >= e.minCorrelation && factor !== null;
  return { sessions: pairs.length, required: e.minSessions, correlation, factor, active };
}

/** Combinaison à appliquer, ou null si la règle n'est pas active. */
export function effortCombination(check: EffortCheck, perceived: ReadonlyMap<string, number>): EffortCombination | null {
  return check.active && check.factor !== null ? { perceived, factor: check.factor } : null;
}

/** Applique la règle aux charges cardiaques (avant l'estimation des activités sans fréquence cardiaque). */
export function withEffortLoads(
  loads: readonly SessionLoad[],
  effort: EffortCombination | null | undefined,
  settings: Settings = SETTINGS,
): SessionLoad[] {
  if (!effort) return [...loads];
  const e = settings.evidence.effortLoad;
  return loads.map((l) => {
    const p = effort.perceived.get(l.id);
    if (p === undefined) return l;
    const perceivedFirst = settings.strength.sessionTypes.includes(l.exerciseType) || e.climbingTypes.includes(l.exerciseType);
    if (!perceivedFirst && !(l.trimp === null && l.reason === 'no-heart-rate')) return l;
    return {
      id: l.id,
      date: l.date,
      durationMinutes: l.durationMinutes,
      exerciseType: l.exerciseType,
      isSession: l.isSession,
      trimp: p * effort.factor,
      fromEffort: true,
    };
  });
}
