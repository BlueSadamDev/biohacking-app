// Tests multiples : correction de Benjamini–Hochberg, et test de permutation. Calculs purs.

import { mean } from './describe';
import { seededRandom } from './random';

/**
 * Benjamini–Hochberg : parmi des p-values, lesquelles restent significatives au taux de fausses
 * découvertes `q` (5 % par défaut). Renvoie un booléen par p-value, dans l'ordre d'origine.
 */
export function benjaminiHochberg(pValues: readonly number[], q = 0.05): boolean[] {
  const m = pValues.length;
  const order = pValues.map((p, i) => ({ p, i })).sort((a, b) => a.p - b.p);
  let cut = -1;
  order.forEach((o, rank) => {
    if (o.p <= ((rank + 1) / m) * q) cut = rank;
  });
  const keep = new Array<boolean>(m).fill(false);
  for (let r = 0; r <= cut; r++) keep[order[r].i] = true;
  return keep;
}

/**
 * Test de permutation de la différence de moyennes entre deux groupes : p-value bilatérale (part des
 * redistributions au hasard des étiquettes qui donnent un écart au moins aussi grand). Graine fixe.
 */
export function permutationTest(
  study: readonly number[],
  reference: readonly number[],
  options: { permutations?: number; seed?: number } = {},
): number {
  const { permutations = 1000, seed = 1 } = options;
  if (study.length === 0 || reference.length === 0) return 1;
  const observed = Math.abs(mean(study) - mean(reference));
  const all = [...study, ...reference];
  const random = seededRandom(seed);
  let extreme = 0;
  for (let k = 0; k < permutations; k++) {
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    const diff = Math.abs(mean(all.slice(0, study.length)) - mean(all.slice(study.length)));
    if (diff >= observed - 1e-12) extreme++;
  }
  return (extreme + 1) / (permutations + 1);
}

/**
 * Test de permutation par groupes (lot 5e, expériences) : les étiquettes « étudié / référence » ne sont
 * redistribuées qu'à l'intérieur de chaque groupe (par exemple jours de semaine et veilles de jour libre),
 * puis on compare l'écart des moyennes de l'ensemble. p-value bilatérale, graine fixe. Avec un seul groupe,
 * même résultat que `permutationTest`.
 */
export function stratifiedPermutationTest(
  strata: readonly { study: readonly number[]; reference: readonly number[] }[],
  options: { permutations?: number; seed?: number } = {},
): number {
  const { permutations = 1000, seed = 1 } = options;
  const used = strata.filter((s) => s.study.length + s.reference.length > 0);
  const study = used.flatMap((s) => s.study);
  const reference = used.flatMap((s) => s.reference);
  if (study.length === 0 || reference.length === 0) return 1;
  const observed = Math.abs(mean(study) - mean(reference));
  const pools = used.map((s) => ({ all: [...s.study, ...s.reference], size: s.study.length }));
  const random = seededRandom(seed);
  let extreme = 0;
  for (let k = 0; k < permutations; k++) {
    const a: number[] = [];
    const b: number[] = [];
    for (const pool of pools) {
      const all = pool.all;
      for (let i = all.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [all[i], all[j]] = [all[j], all[i]];
      }
      for (let i = 0; i < all.length; i++) (i < pool.size ? a : b).push(all[i]);
    }
    const diff = Math.abs(mean(a) - mean(b));
    if (diff >= observed - 1e-12) extreme++;
  }
  return (extreme + 1) / (permutations + 1);
}
