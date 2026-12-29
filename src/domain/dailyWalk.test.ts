// « Marche du quotidien » : quelles activités sont regroupées (données fictives).

import { correctionToSave, correctSessions, type CorrectedSession } from './activityCorrection';
import { isDailyWalk, markDaily, withoutDaily } from './dailyWalk';

const HR_MAX = 190;
const activity = (minutes: number, type = 0): CorrectedSession => ({ id: 'a', start: 0, end: minutes * 60_000, exerciseType: type, origin: 'fictif' });
const heart = (minutes: number, bpm: number) => Array.from({ length: minutes + 1 }, (_, i) => ({ time: i * 60_000, value: bpm, origin: 'fictif' }));
const daily = (s: CorrectedSession, bpm: number | null) => isDailyWalk(s, bpm === null ? [] : heart((s.end - s.start) / 60_000, bpm), HR_MAX);

describe('marche du quotidien', () => {
  it('regroupe « Autre entraînement » et « Marche » courts au cœur calme', () => {
    expect([daily(activity(12), 90), daily(activity(37, 79), 90)]).toEqual([true, true]);
  });

  it('garde ce qui est long, soutenu ou d’un autre type', () => {
    expect([daily(activity(45), 90), daily(activity(30), 150), daily(activity(30, 70), 90)]).toEqual([false, false, false]);
  });

  it('regroupe les moins de 15 minutes même quand le cœur monte', () => {
    expect([daily(activity(10), 150), daily(activity(15), 150)]).toEqual([true, false]);
  });

  it('sans mesure du cœur, ne regroupe que les moins de 20 minutes', () => {
    expect([daily(activity(10), null), daily(activity(25), null)]).toEqual([true, false]);
  });

  it('mon choix l’emporte, même quand je garde le même type, et il est retenu', () => {
    const [marked] = markDaily([activity(10)], heart(10, 90), HR_MAX);
    expect(withoutDaily([marked])).toEqual([]);
    const saved = correctionToSave(marked, 0, { elevationM: null, packKg: null }, [])!;
    expect(saved).toMatchObject({ type: 0, fromType: 0 });
    const [mine] = correctSessions([activity(10)], new Map([['a', saved]]), []);
    expect(daily(mine, 90)).toBe(false);
    // Enregistrer de nouveau sans rien changer ne l'oublie pas.
    expect(correctionToSave(mine, 0, { elevationM: null, packKg: null }, [])).not.toBeNull();
  });
});
