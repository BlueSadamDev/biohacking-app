// Module de statistiques (lot 5b, étape 4) : tests sur données inventées dont on connaît la vérité.
// Graines fixes : les résultats sont reproductibles.

import {
  benjaminiHochberg,
  blockBootstrap,
  cusumUp,
  ewma,
  fitBanister,
  impulse,
  interval95,
  linearRegression,
  mean,
  normalSample,
  pearson,
  permutationTest,
  posterior,
  quantile,
  seededRandom,
} from './index';

describe('régression linéaire et ridge', () => {
  it('retrouve exactement des coefficients connus sans bruit', () => {
    const x = Array.from({ length: 20 }, (_, i) => [1, i, (i * 7) % 5]);
    const y = x.map((r) => 3 + 2 * r[1] - 0.5 * r[2]);
    const fit = linearRegression(x, y)!;
    fit.coefficients.forEach((c, i) => expect(c).toBeCloseTo([3, 2, -0.5][i], 8));
  });

  it('la pénalité ridge rapproche les coefficients de zéro (sauf la constante)', () => {
    const random = seededRandom(3);
    const x = Array.from({ length: 30 }, () => [1, normalSample(random)]);
    const y = x.map((r) => 1 + 2 * r[1] + normalSample(random, 0, 0.5));
    expect(Math.abs(linearRegression(x, y, 50)!.coefficients[1])).toBeLessThan(Math.abs(linearRegression(x, y)!.coefficients[1]));
  });

  it('pas assez de jours ou variable constante : pas de résultat', () => {
    expect(linearRegression([[1, 2]], [3])).toBeNull();
    expect(linearRegression(Array.from({ length: 10 }, () => [1, 5]), Array.from({ length: 10 }, (_, i) => i))).toBeNull();
  });
});

/** 90 jours inventés : HRV = 50 + effet × alcool + 0,3 × coucher + bruit (écart-type 6 ms). */
function simulateDays(random: () => number, effect: number) {
  return Array.from({ length: 90 }, () => {
    const alcohol = random() < 0.25 ? 1 : 0;
    const bedtime = normalSample(random, 0, 1);
    return { alcohol, bedtime, hrv: 50 + effect * alcohol + 0.3 * bedtime + normalSample(random, 0, 6) };
  });
}

describe('simulations : un effet connu est retrouvé', () => {
  it('« l’alcool retire 8 ms » : dans l’intervalle à 95 % dans au moins 90 % des simulations', () => {
    const random = seededRandom(42);
    let inside = 0;
    const runs = 200;
    for (let s = 0; s < runs; s++) {
      const days = simulateDays(random, -8);
      const fit = linearRegression(days.map((d) => [1, d.alcohol, d.bedtime]), days.map((d) => d.hrv))!;
      const ci = interval95({ mean: fit.coefficients[1], sd: fit.standardErrors[1]! });
      if (ci.low <= -8 && -8 <= ci.high) inside++;
    }
    expect(inside / runs).toBeGreaterThanOrEqual(0.9);
  });

  it('avec la valeur de départ de L4 (−5 ± 5 ms), l’effet de −8 ms reste dans l’intervalle', () => {
    const random = seededRandom(7);
    let inside = 0;
    const runs = 200;
    for (let s = 0; s < runs; s++) {
      const days = simulateDays(random, -8);
      const fit = linearRegression(days.map((d) => [1, d.alcohol, d.bedtime]), days.map((d) => d.hrv))!;
      const post = posterior({ mean: -5, sd: 5 }, fit.coefficients[1], fit.standardErrors[1]!, fit.residualSd, 10);
      const ci = interval95(post);
      if (ci.low <= -8 && -8 <= ci.high) inside++;
    }
    expect(inside / runs).toBeGreaterThanOrEqual(0.9);
  });
});

describe('simulations : sans effet, pas plus de faux liens que prévu', () => {
  it('20 liens sans aucun effet, corrigés par Benjamini–Hochberg : au plus 8 % des simulations avec un faux lien', () => {
    const random = seededRandom(11);
    const runs = 100;
    let withFalseLink = 0;
    for (let s = 0; s < runs; s++) {
      const pValues = Array.from({ length: 20 }, (_, k) => {
        const days = simulateDays(random, 0);
        return permutationTest(
          days.filter((d) => d.alcohol).map((d) => d.hrv),
          days.filter((d) => !d.alcohol).map((d) => d.hrv),
          { permutations: 200, seed: s * 100 + k },
        );
      });
      if (benjaminiHochberg(pValues).some(Boolean)) withFalseLink++;
    }
    expect(withFalseLink / runs).toBeLessThanOrEqual(0.08);
  });
});

describe('bootstrap par blocs de 7 jours', () => {
  it('l’intervalle de la moyenne contient la vraie moyenne dans au moins 90 % des simulations', () => {
    // 400 simulations : avec 100, le hasard des tirages fait varier le résultat de ± 3 points
    // (couverture mesurée sur 1 000 simulations : 92 %).
    const random = seededRandom(5);
    let inside = 0;
    const runs = 400;
    for (let s = 0; s < runs; s++) {
      const values = Array.from({ length: 84 }, () => normalSample(random, 60, 8));
      const ci = blockBootstrap(values, (sample) => mean(sample), { seed: s, resamples: 200 })!;
      if (ci.low <= 60 && 60 <= ci.high) inside++;
    }
    expect(inside / runs).toBeGreaterThanOrEqual(0.9);
  });

  it('même graine, même résultat ; trop peu de jours : pas d’intervalle', () => {
    const values = Array.from({ length: 30 }, (_, i) => i);
    expect(blockBootstrap(values, mean, { seed: 9 })).toEqual(blockBootstrap(values, mean, { seed: 9 }));
    expect(blockBootstrap([1, 2, 3], mean)).toBeNull();
  });
});

describe('mise à jour bayésienne', () => {
  it('combine la valeur de départ et les données selon leur précision', () => {
    const post = posterior({ mean: 0, sd: 1 }, 10, 1, 1, 0);
    expect(post.mean).toBeCloseTo(5, 8);
    expect(post.sd).toBeCloseTo(Math.SQRT1_2, 8);
  });
  it('la valeur de départ ne pèse jamais plus que N jours de données', () => {
    // Écart-type de départ très petit (0,1) mais plafonné à 6 / √10 ≈ 1,9 : les données dominent.
    const post = posterior({ mean: 0, sd: 0.1 }, -8, 0.5, 6, 10);
    expect(post.mean).toBeLessThan(-7);
  });
  it('sans données (erreur type nulle), on garde la valeur de départ', () => {
    expect(posterior({ mean: -5, sd: 5 }, 0, 0, 6, 10)).toEqual({ mean: -5, sd: 5 });
  });
});

describe('modèle forme / fatigue', () => {
  it('retrouve une fatigue de 5 jours sur des données simulées, et prévoit mieux que la moyenne', () => {
    const random = seededRandom(21);
    const loads = Array.from({ length: 120 }, (_, i) => (i % 7 === 6 ? 0 : 50 + 80 * random()));
    const fitness = impulse(loads, 40);
    const fatigue = impulse(loads, 5);
    const outcome = loads.map((_, i) => 4 + 0.002 * fitness[i] - 0.006 * fatigue[i] + normalSample(random, 0, 0.05));
    const fit = fitBanister(loads, outcome, { fatigue: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], fitness: [20, 30, 40, 50, 60] })!;
    expect(fit.fatigueRange.low).toBeLessThanOrEqual(5);
    expect(fit.fatigueRange.high).toBeGreaterThanOrEqual(5);
    expect(Math.abs(fit.fatigueDays - 5)).toBeLessThanOrEqual(1);
    expect(fit.holdoutRmse).toBeLessThan(fit.baselineRmse);
  });
  it('trop peu de jours : pas de réglage', () => {
    expect(fitBanister([1, 2, 3], [1, 2, 3], { fatigue: [7], fitness: [42] })).toBeNull();
  });
});

describe('outils de base', () => {
  it('Benjamini–Hochberg sur un exemple connu', () => {
    expect(benjaminiHochberg([0.001, 0.008, 0.039, 0.041, 0.042, 0.06, 0.074, 0.205], 0.05)).toEqual([
      true, true, false, false, false, false, false, false,
    ]);
  });
  it('test de permutation : écart net → p petite ; mêmes valeurs → p grande', () => {
    expect(permutationTest([10, 11, 12, 13, 14], [1, 2, 3, 4, 5])).toBeLessThan(0.02);
    expect(permutationTest([1, 2, 3, 4], [1, 2, 3, 4])).toBeGreaterThan(0.5);
  });
  it('CUSUM : une hausse qui s’installe déclenche l’alerte, un écart isolé non', () => {
    expect(cusumUp([0, 3, 0, 0, 0]).alarm.some(Boolean)).toBe(false);
    expect(cusumUp([1.5, 1.5, 1.5, 1.5, 1.5]).alarm.at(-1)).toBe(true);
  });
  it('moyenne exponentielle, quantile, corrélation', () => {
    expect(ewma([0, 3], 2)).toEqual([0, 2]);
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(pearson([1, 2, 3], [2, 4, 6])).toBeCloseTo(1, 10);
    expect(pearson([1, 1, 1], [2, 4, 6])).toBeNull();
  });
});
