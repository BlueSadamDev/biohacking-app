// Moyennes exponentielles et détection de dérive (CUSUM). Calculs purs.

/** Moyenne exponentielle sur N jours (coefficient 2 / (N + 1)), en partant de la première valeur. */
export function ewma(values: readonly number[], days: number): number[] {
  const k = 2 / (days + 1);
  const out: number[] = [];
  values.forEach((v, i) => out.push(i === 0 ? v : out[i - 1] + k * (v - out[i - 1])));
  return out;
}

/**
 * CUSUM d'une série d'écarts standardisés (écart à la norme / écart-type) : cumule les dépassements de
 * `slack` (tolérance) vers le haut ; `alarm` vrai dès que le cumul dépasse `threshold`. Le cumul repart
 * de zéro quand la série revient dans la norme. Sert à repérer une hausse qui s'installe (FC au repos…).
 */
export function cusumUp(z: readonly number[], slack = 0.5, threshold = 4): { sums: number[]; alarm: boolean[] } {
  const sums: number[] = [];
  const alarm: boolean[] = [];
  let s = 0;
  for (const v of z) {
    s = Math.max(0, s + v - slack);
    sums.push(s);
    alarm.push(s > threshold);
  }
  return { sums, alarm };
}
