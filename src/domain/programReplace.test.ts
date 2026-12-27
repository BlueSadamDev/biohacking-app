import { canReplace, missesGoal, needsZone, replaceVerdict, tooMuchIntense, type Replacement } from './programReplace';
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

describe('alerte du quart et but manqué', () => {
  const week = [
    { id: 'e', kind: 'endurance' as const, minutes: 60, fixed: null },
    { id: 'l', kind: 'long' as const, minutes: 200, fixed: null },
    { id: 's', kind: 'legs' as const, minutes: 45, fixed: null },
  ];
  const intense = { type: 8, intense: true };

  it('signale seulement quand le remplacement intense dépasse un quart du temps d’endurance', () => {
    expect(tooMuchIntense(week, 'e', intense)).toBe(false);
    expect(tooMuchIntense([week[0], { ...week[1], minutes: 90 }], 'e', intense)).toBe(true);
    expect(tooMuchIntense(week, 'e', { type: 8, intense: false })).toBe(false);
  });

  it('une endurance faite en intense sert le but : pas de rééquilibrage', () => {
    expect(missesGoal(replaceVerdict(week[0], intense))).toBe(false);
    expect(missesGoal(replaceVerdict(week[2], intense))).toBe(true);
  });
});
