// Mise à jour bayésienne en loi normale (calculs purs) : valeur de départ (docs/PREUVES.md) combinée à
// l'estimation tirée des données, chacune pesée par sa précision (1 / variance).
// La valeur de départ ne pèse jamais plus que `priorWeightDays` jours de données : si son écart-type la
// rendait plus « sûre » que ça, il est élargi (réglable, settings.evidence.priorWeightDays).

export type Normal = { mean: number; sd: number };

/**
 * `prior` : valeur de départ ; `estimate` / `standardError` : tirées des données ; `noiseSd` : écart-type
 * d'une observation (variabilité d'un jour), pour plafonner le poids de la valeur de départ.
 */
export function posterior(prior: Normal, estimate: number, standardError: number, noiseSd: number, priorWeightDays: number): Normal {
  const capSd = priorWeightDays > 0 ? noiseSd / Math.sqrt(priorWeightDays) : 0;
  const priorSd = Math.max(prior.sd, capSd, 1e-9);
  const priorPrecision = 1 / priorSd ** 2;
  const dataPrecision = standardError > 0 ? 1 / standardError ** 2 : 0;
  const precision = priorPrecision + dataPrecision;
  return {
    mean: (prior.mean * priorPrecision + estimate * dataPrecision) / precision,
    sd: Math.sqrt(1 / precision),
  };
}

/** Intervalle à 95 % d'une loi normale. */
export function interval95(n: Normal): { low: number; high: number } {
  return { low: n.mean - 1.96 * n.sd, high: n.mean + 1.96 * n.sd };
}
