// Intervalles par bootstrap par blocs (calculs purs) : on rééchantillonne des blocs de jours consécutifs
// (7 jours par défaut, blocs circulaires), pour garder la ressemblance entre jours voisins (une semaine chargée, une période
// de mauvais sommeil). La graine fixe rend le résultat reproductible.

import { quantile } from './describe';
import { seededRandom } from './random';

/**
 * Intervalle de `statistic` à `level` (95 % par défaut) : `rows` dans l'ordre des jours, rééchantillonnées
 * par blocs de `blockSize`. Les tirages où la statistique n'est pas calculable sont ignorés.
 * null si moins de la moitié des tirages donne un résultat.
 */
export function blockBootstrap<T>(
  rows: readonly T[],
  statistic: (sample: T[]) => number | null,
  options: { blockSize?: number; resamples?: number; seed?: number; level?: number } = {},
): { low: number; high: number } | null {
  const { blockSize = 7, resamples = 500, seed = 1, level = 0.95 } = options;
  if (rows.length < blockSize) return null;
  const random = seededRandom(seed);
  const n = rows.length;
  const values: number[] = [];
  for (let r = 0; r < resamples; r++) {
    const sample: T[] = [];
    while (sample.length < n) {
      // Blocs « circulaires » : la série est vue comme une boucle, chaque jour a la même chance d'être tiré.
      const s = Math.floor(random() * n);
      for (let i = 0; i < blockSize && sample.length < n; i++) sample.push(rows[(s + i) % n]);
    }
    const v = statistic(sample);
    if (v !== null && Number.isFinite(v)) values.push(v);
  }
  if (values.length < resamples / 2) return null;
  return { low: quantile(values, (1 - level) / 2), high: quantile(values, 1 - (1 - level) / 2) };
}
