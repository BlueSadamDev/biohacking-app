// Modèle forme / fatigue de Banister (docs/PREUVES.md, fiche L1). Calculs purs.
// Chaque jour de charge crée une « forme » qui s'efface lentement (durée `fitnessDays`) et une « fatigue »
// qui s'efface vite (durée `fatigueDays`). Récupération du jour ≈ a + k1 × forme − k2 × fatigue.
// Réglage : recherche sur grille des deux durées sur les premiers jours ; vérification sur les derniers
// jours (`holdoutShare`), qui n'ont pas servi au réglage.

import { linearRegression } from './regression';

/** Forme ou fatigue de chaque jour : somme des charges des jours précédents, effacées avec la durée `tau`. */
export function impulse(loads: readonly number[], tau: number): number[] {
  const decay = Math.exp(-1 / tau);
  const out: number[] = [];
  let level = 0;
  for (let t = 0; t < loads.length; t++) {
    out.push(level);
    level = level * decay + loads[t];
  }
  return out;
}

export type BanisterFit = {
  fatigueDays: number;
  fitnessDays: number;
  /** Coefficients : constante, forme (k1), fatigue (−k2). */
  coefficients: number[];
  /** Erreur moyenne (racine des carrés) sur les jours de vérification, avec le modèle et sans (moyenne). */
  holdoutRmse: number;
  baselineRmse: number;
  /** Durées de fatigue dont l'erreur de réglage reste à moins de 5 % de la meilleure (fourchette). */
  fatigueRange: { low: number; high: number };
};

const rmse = (errors: number[]) => Math.sqrt(errors.reduce((s, e) => s + e * e, 0) / errors.length);

/**
 * `loads` et `outcome` : une valeur par jour, dans l'ordre (outcome null = jour sans mesure, ignoré).
 * null s'il n'y a pas assez de jours pour régler puis vérifier.
 */
export function fitBanister(
  loads: readonly number[],
  outcome: readonly (number | null)[],
  grid: { fatigue: readonly number[]; fitness: readonly number[] },
  holdoutShare = 0.2,
): BanisterFit | null {
  const n = loads.length;
  const split = Math.floor(n * (1 - holdoutShare));
  const trainIdx = outcome.map((y, i) => (y !== null && i < split ? i : -1)).filter((i) => i >= 0);
  const testIdx = outcome.map((y, i) => (y !== null && i >= split ? i : -1)).filter((i) => i >= 0);
  if (trainIdx.length < 10 || testIdx.length < 5) return null;

  type Candidate = { fatigueDays: number; fitnessDays: number; coefficients: number[]; trainRmse: number };
  const candidates: Candidate[] = [];
  for (const fa of grid.fatigue) {
    const fatigue = impulse(loads, fa);
    for (const fi of grid.fitness) {
      if (fi <= fa) continue;
      const fitness = impulse(loads, fi);
      const x = trainIdx.map((i) => [1, fitness[i], -fatigue[i]]);
      const fit = linearRegression(x, trainIdx.map((i) => outcome[i] as number), 1e-6);
      if (!fit) continue;
      const errors = trainIdx.map((i, k) => (outcome[i] as number) - x[k].reduce((s, v, a) => s + v * fit.coefficients[a], 0));
      candidates.push({ fatigueDays: fa, fitnessDays: fi, coefficients: fit.coefficients, trainRmse: rmse(errors) });
    }
  }
  if (candidates.length === 0) return null;
  const best = candidates.reduce((a, b) => (b.trainRmse < a.trainRmse ? b : a));
  const near = candidates.filter((c) => c.trainRmse <= best.trainRmse * 1.05).map((c) => c.fatigueDays);

  const fatigue = impulse(loads, best.fatigueDays);
  const fitness = impulse(loads, best.fitnessDays);
  const trainMean = trainIdx.reduce((s, i) => s + (outcome[i] as number), 0) / trainIdx.length;
  const predicted = (i: number) => best.coefficients[0] + best.coefficients[1] * fitness[i] - best.coefficients[2] * fatigue[i];
  return {
    fatigueDays: best.fatigueDays,
    fitnessDays: best.fitnessDays,
    coefficients: best.coefficients,
    holdoutRmse: rmse(testIdx.map((i) => (outcome[i] as number) - predicted(i))),
    baselineRmse: rmse(testIdx.map((i) => (outcome[i] as number) - trainMean)),
    fatigueRange: { low: Math.min(...near), high: Math.max(...near) },
  };
}
