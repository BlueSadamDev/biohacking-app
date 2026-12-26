// Correction des activités : priorité du type, règle « Toujours classer ainsi », retour à l'origine. Données fictives.

import {
  canOfferRule,
  correctionToSave,
  correctSessions,
  firstChoices,
  hasClimb,
  type ActivityCorrection,
  type ActivityRule,
} from './activityCorrection';
import { exerciseTypeLabel, EXERCISE_TYPE_LABEL } from './exerciseTypes';
import { isSession, mergeOverlappingSessions, type ExerciseSession } from './load';
import { SETTINGS } from './settings';

const MIN = 60_000;
const T0 = new Date(2026, 2, 2, 12).getTime();
const session = (id: string, exerciseType: number, start = T0, minutes = 60): ExerciseSession => ({
  id,
  start,
  end: start + minutes * MIN,
  exerciseType,
  origin: 'test',
});
const fix = (sessionId: string, fromType: number, type: number): ActivityCorrection => ({ sessionId, fromType, type, elevationM: null, packKg: null });
const map = (...c: ActivityCorrection[]) => new Map(c.map((x) => [x.sessionId, x]));
const none = { elevationM: null, packKg: null };
const RULE: ActivityRule = { fromType: 0, toType: 1001, sinceMs: T0 };

describe('type retenu', () => {
  it('ma correction passe avant la règle, la règle avant le type d’origine, qui est conservé', () => {
    const [a, b, c] = correctSessions([session('a', 0), session('b', 0), session('c', 56)], map(fix('a', 0, 68)), [RULE]);
    expect([a.exerciseType, a.originalType]).toEqual([68, 0]);
    expect([b.exerciseType, b.originalType]).toEqual([1001, 0]);
    expect(c).toEqual(session('c', 56));
  });

  it('la règle ne touche pas les activités d’avant, et un retour à l’origine l’emporte sur elle', () => {
    const [old, back] = correctSessions([session('old', 0, T0 - MIN), session('back', 0)], map(fix('back', 0, 0)), [RULE]);
    expect(old.exerciseType).toBe(0);
    expect(back.exerciseType).toBe(0);
    expect(back.originalType).toBeUndefined();
  });

  it('une activité courte corrigée en musculation devient une séance', () => {
    const short = session('a', 0, T0, 30);
    expect(isSession(short)).toBe(false);
    expect(isSession(correctSessions([short], map(fix('a', 0, 70)), [])[0])).toBe(true);
  });

  it('une fusion corrigée garde la correction', () => {
    const merged = mergeOverlappingSessions([session('walk', 79, T0, 90), session('gym', 70, T0 + 10 * MIN, 40)]).sessions;
    expect(merged.map((m) => m.id)).toEqual(['gym']);
    const [out] = correctSessions(merged, map(fix('gym', 70, 1001)), []);
    expect([out.exerciseType, (out.end - out.start) / MIN]).toEqual([1001, 90]);
  });
});

describe('« Toujours classer ainsi »', () => {
  it('proposé à la deuxième correction identique seulement', () => {
    expect(canOfferRule('b', 0, 1001, [], [])).toBe(false);
    expect(canOfferRule('b', 0, 1001, [fix('a', 0, 1001)], [])).toBe(true);
    expect(canOfferRule('b', 0, 1001, [fix('a', 0, 70), fix('c', 56, 1001)], [])).toBe(false);
  });

  it('la même séance corrigée deux fois ne compte qu’une fois ; rien si la règle existe ou sans changement', () => {
    expect(canOfferRule('a', 0, 1001, [fix('a', 0, 1001)], [])).toBe(false);
    expect(canOfferRule('b', 0, 1001, [fix('a', 0, 1001)], [RULE])).toBe(false);
    expect(canOfferRule('b', 0, 0, [fix('a', 0, 0)], [])).toBe(false);
  });
});

describe('enregistrement', () => {
  it('rien à retenir pour le type d’origine, sauf une règle à contredire ou un détail saisi', () => {
    expect(correctionToSave(session('a', 0), 0, none, [])).toBeNull();
    expect(correctionToSave(session('a', 0), 0, none, [RULE])).toEqual(fix('a', 0, 0));
    expect(correctionToSave(session('a', 37), 37, { elevationM: 300, packKg: null }, [])?.elevationM).toBe(300);
  });

  it('garde le vrai type d’origine quand on corrige une séance déjà corrigée', () => {
    const corrected = { ...session('a', 68), originalType: 0 };
    expect(correctionToSave(corrected, 1002, none, [])).toEqual(fix('a', 0, 1002));
  });
});

describe('choix proposés', () => {
  it('tous les types des réglages ont un nom ; le type choisi est toujours visible', () => {
    const c = SETTINGS.activityCorrection;
    for (const t of [...c.frequentTypes, ...c.climbTypes]) expect(EXERCISE_TYPE_LABEL[t]).toBeDefined();
    expect(firstChoices(83)[0]).toBe(83);
    expect(firstChoices(56)).toEqual(c.frequentTypes);
    expect(exerciseTypeLabel(1002)).toBe('Tapis incliné');
  });

  it('montée et sac : randonnée oui, natation non', () => {
    expect([hasClimb(37), hasClimb(74)]).toEqual([true, false]);
  });
});
