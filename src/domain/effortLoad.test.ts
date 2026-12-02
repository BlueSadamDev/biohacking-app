// Charge combinant fréquence cardiaque et note d'effort (lot 5d, étape 4) : données fictives.

import { effortCheck, effortCombination, withEffortLoads } from './effortLoad';
import { withEstimatedLoads, type SessionLoad } from './load';

const RUN = 56;
const STRENGTH = 70;
const CLIMB = 51;
const load = (id: string, exerciseType: number, trimp: number | null, extra: Partial<SessionLoad> = {}): SessionLoad => ({
  id,
  date: '2026-12-01',
  durationMinutes: 60,
  exerciseType,
  isSession: true,
  trimp,
  ...(trimp === null ? { reason: 'no-heart-rate' as const } : {}),
  ...extra,
});

/** n courses : TRIMP = 0,25 × charge perçue (+ un petit écart), donc un lien fort et un facteur de 0,25. */
function runs(n: number) {
  const loads: SessionLoad[] = [];
  const perceived = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const p = 200 + 40 * i;
    loads.push(load(`r${i}`, RUN, 0.25 * p + (i % 2 ? 3 : -3)));
    perceived.set(`r${i}`, p);
  }
  return { loads, perceived };
}

describe('vérification sur les séances d’endurance', () => {
  it('moins de 10 séances avec les deux charges : en attente', () => {
    const { loads, perceived } = runs(9);
    expect(effortCheck(loads, perceived)).toMatchObject({ sessions: 9, required: 10, active: false });
  });

  it('10 séances et un lien fort : active, facteur ≈ 0,25', () => {
    const { loads, perceived } = runs(10);
    const check = effortCheck(loads, perceived);
    expect(check.active).toBe(true);
    expect(check.correlation).toBeGreaterThan(0.9);
    expect(check.factor).toBeCloseTo(0.25, 1);
  });

  it('lien faible (moins de 0,5) : pas active', () => {
    const loads: SessionLoad[] = [];
    const perceived = new Map<string, number>();
    [300, 120, 280, 90, 310, 100, 260, 140, 290, 110].forEach((trimp, i) => {
      loads.push(load(`r${i}`, RUN, trimp));
      perceived.set(`r${i}`, 400);
    });
    perceived.set('r0', 401); // charges perçues presque toutes égales : pas de lien
    expect(effortCheck(loads, perceived).active).toBe(false);
  });

  it('seules comptent les séances d’endurance mesurées et notées (ni musculation, ni estimées, ni sans note)', () => {
    const { loads, perceived } = runs(10);
    const extra = [load('m', STRENGTH, 20), load('e', RUN, 80, { estimated: true }), load('n', RUN, 90)];
    perceived.set('m', 500).set('e', 300);
    expect(effortCheck([...loads, ...extra], perceived).sessions).toBe(10);
  });
});

describe('règle de combinaison', () => {
  const effort = { perceived: new Map([['m', 420], ['c', 360], ['r', 400], ['x', 300]]), factor: 0.25 };

  it('règle inactive : aucune charge ne change', () => {
    const loads = [load('m', STRENGTH, 20), load('x', RUN, null)];
    expect(withEffortLoads(loads, null)).toEqual(loads);
  });

  it('musculation et escalade notées : charge perçue × facteur, même avec une charge cardiaque', () => {
    const [m, c] = withEffortLoads([load('m', STRENGTH, 20), load('c', CLIMB, 30)], effort);
    expect(m).toMatchObject({ trimp: 105, fromEffort: true });
    expect(c).toMatchObject({ trimp: 90, fromEffort: true });
  });

  it('endurance : la charge cardiaque reste la référence ; sans fréquence cardiaque, la note la remplace', () => {
    const [r, x] = withEffortLoads([load('r', RUN, 70), load('x', RUN, null)], effort);
    expect(r).toMatchObject({ trimp: 70 });
    expect(r.fromEffort).toBeUndefined();
    expect(x).toMatchObject({ trimp: 75, fromEffort: true });
  });

  it('activité sans note : règles du lot 5b (estimation d’après le même type), la note ne sert pas de référence', () => {
    const refs = [1, 2, 3].map((i) => load(`ref${i}`, RUN, 60));
    const loads = withEstimatedLoads(withEffortLoads([...refs, load('x', RUN, null), load('y', RUN, null)], effort));
    expect(loads.find((l) => l.id === 'x')).toMatchObject({ trimp: 75, fromEffort: true });
    expect(loads.find((l) => l.id === 'y')).toMatchObject({ trimp: 60, estimated: true });
  });

  it('combinaison seulement quand la vérification est active', () => {
    const { loads, perceived } = runs(10);
    expect(effortCombination(effortCheck(loads, perceived), perceived)?.factor).toBeCloseTo(0.25, 1);
    expect(effortCombination(effortCheck(loads.slice(0, 5), perceived), perceived)).toBeNull();
  });
});
