// Régression linéaire (moindres carrés) et variante ridge : `y ≈ X · β`. Calculs purs.
// Les modèles d'Aube ont peu de variables (≤ 6) : résolution directe des équations normales.

export type RegressionResult = {
  /** Coefficients, dans l'ordre des colonnes de X (la constante doit être une colonne de 1). */
  coefficients: number[];
  /** Erreurs types des coefficients (null si non calculables, par exemple avec la pénalité ridge). */
  standardErrors: (number | null)[];
  /** Écart-type des résidus. */
  residualSd: number;
  n: number;
};

/** Résout A · x = b (élimination de Gauss avec pivot) ; null si A est singulière. */
export function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    if (Math.abs(m[pivot][col]) < 1e-12) return null;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = m[r][col] / m[col][col];
      for (let c = col; c <= n; c++) m[r][c] -= f * m[col][c];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

/** Inverse d'une petite matrice ; null si singulière. */
function invert(a: number[][]): number[][] | null {
  const n = a.length;
  const columns: number[][] = [];
  for (let j = 0; j < n; j++) {
    const e = Array.from({ length: n }, (_, i) => (i === j ? 1 : 0));
    const col = solve(a, e);
    if (!col) return null;
    columns.push(col);
  }
  return Array.from({ length: n }, (_, i) => columns.map((c) => c[i]));
}

/**
 * Moindres carrés, avec une pénalité ridge `lambda` sur les coefficients (sauf la constante, colonne 0) :
 * elle stabilise l'estimation quand les variables se ressemblent ou que les jours sont peu nombreux.
 * null si le système ne peut pas être résolu (pas assez de jours, variable constante…).
 */
export function linearRegression(x: readonly number[][], y: readonly number[], lambda = 0): RegressionResult | null {
  const n = y.length;
  const p = x[0]?.length ?? 0;
  if (n === 0 || p === 0 || n <= p) return null;
  const xtx = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  const xty = new Array<number>(p).fill(0);
  for (let i = 0; i < n; i++) {
    for (let a = 0; a < p; a++) {
      xty[a] += x[i][a] * y[i];
      for (let b = 0; b < p; b++) xtx[a][b] += x[i][a] * x[i][b];
    }
  }
  for (let a = 1; a < p; a++) xtx[a][a] += lambda;
  const beta = solve(xtx, xty);
  if (!beta) return null;
  let rss = 0;
  for (let i = 0; i < n; i++) {
    const fit = x[i].reduce((s, v, a) => s + v * beta[a], 0);
    rss += (y[i] - fit) ** 2;
  }
  const residualVar = rss / (n - p);
  const inv = lambda === 0 ? invert(xtx) : null;
  return {
    coefficients: beta,
    standardErrors: beta.map((_, a) => (inv ? Math.sqrt(Math.max(0, residualVar * inv[a][a])) : null)),
    residualSd: Math.sqrt(residualVar),
    n,
  };
}
