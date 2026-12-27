import { canReplace, needsZone, replaceVerdict, type Replacement } from './programReplace';
import type { SessionKind } from './program';

// Données fictives. Codes : 8 vélo, 56 course, 68 escaliers, 70 musculation, 74 natation, 81 haltérophilie.
const session = (kind: SessionKind, extra: { fixed?: 'relief' | 'walk'; run?: boolean } = {}) => ({ kind, fixed: null, ...extra });
const verdict = (kind: SessionKind, type: number, intense = false, zone?: Replacement['zone'], run?: boolean) =>
  replaceVerdict(session(kind, { run }), { type, intense, zone }).verdict;

describe('remplacer une séance', () => {
  it('refuse les sorties en relief, les étapes de contrôle et la musculation du programme Force', () => {
    expect(canReplace(session('long', { fixed: 'relief' }))).toBe(false);
    expect(canReplace(session('long', { fixed: 'walk' }))).toBe(false);
    expect(canReplace(session('strength'))).toBe(false);
    expect(canReplace(session('endurance'))).toBe(true);
  });

  it('suit le tableau de F16 pour l’intensité', () => {
    expect([verdict('endurance', 8), verdict('endurance', 8, true)]).toEqual(['equivalent', 'partial']);
    expect([verdict('intensity', 56), verdict('intensity', 56, true), verdict('intensity', 8, true)]).toEqual(['other', 'equivalent', 'partial']);
    expect([verdict('long', 79), verdict('long', 79, true)]).toEqual(['equivalent', 'other']);
    expect([verdict('legs', 56), verdict('legs', 68, true)]).toEqual(['other', 'other']);
  });

  it('ne compte un autre sport qu’en partie pour un objectif course', () => {
    expect(verdict('long', 8, false, undefined, true)).toBe('partial');
    expect(verdict('long', 56, false, undefined, true)).toBe('equivalent');
  });

  it('tient compte de la zone en salle', () => {
    expect(needsZone(session('legs'), 70)).toBe(true);
    expect(needsZone(session('endurance'), 70)).toBe(false);
    expect([verdict('legs', 70, false, 'lower'), verdict('legs', 70, false, 'upper'), verdict('legs', 81, false, 'full')]).toEqual(['partial', 'other', 'equivalent']);
    expect([verdict('climb', 68), verdict('climb', 74), verdict('climb', 70, false, 'lower'), verdict('climb', 70, false, 'upper')]).toEqual(['equivalent', 'partial', 'partial', 'other']);
  });
});
