// Tirages au hasard reproductibles (graine fixe) : bootstrap, tests de permutation, simulations des tests.
// Générateur « mulberry32 » : rapide, suffisant pour des statistiques (pas pour de la cryptographie).

/** Renvoie une fonction qui donne un nombre au hasard entre 0 (compris) et 1 (exclu), toujours la même suite pour une graine. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tirage selon une loi normale (méthode de Box-Muller). */
export function normalSample(random: () => number, mean = 0, sd = 1): number {
  const u = Math.max(random(), Number.EPSILON);
  const v = random();
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
