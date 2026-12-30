// Données fictives.
import { liftSets, plannedLifts, todayPlan } from './programToday';

const squat = { day: '2027-03-10', kind: 'strength' as const, minutes: 60, exercise: 'squat' as const, sets: { sets: 4, reps: 5, kg: 80 }, activity: null };

describe('programme du jour', () => {
  it('propose les séries prévues du jour, et celles de la séance déjà rattachée', () => {
    expect(plannedLifts([squat], '2027-03-10', null)).toEqual({ squat: { sets: 4, reps: 5, kg: 80 } });
    expect(plannedLifts([squat], '2027-03-11', null)).toEqual({});
    expect(plannedLifts([{ ...squat, activity: { id: 'a' } }], '2027-03-11', 'a')).toHaveProperty('squat');
    expect(plannedLifts([{ ...squat, replacement: { type: 8 } }], '2027-03-10', null)).toEqual({});
  });

  it('remplit autant de séries que prévu, avec la dernière charge connue s’il n’y en a pas', () => {
    expect(liftSets({ sets: 2, reps: 5, kg: null }, 60)).toEqual([{ loadKg: 60, reps: 5 }, { loadKg: 60, reps: 5 }]);
    expect(liftSets({ sets: 1, reps: 3, kg: 82.5 }, 60)).toEqual([{ loadKg: 82.5, reps: 3 }]);
  });

  it('liste ce qui reste à faire ce jour-là, séances ajoutées comprises', () => {
    const added = [{ day: '2027-03-10', type: 8, minutes: 45, activity: null }, { day: '2027-03-10', type: 74, minutes: 30, activity: {} }];
    expect(todayPlan([squat, { ...squat, activity: { id: 'x' } }], added, '2027-03-10')).toEqual([
      { kind: 'strength', minutes: 60 },
      { type: 8, minutes: 45 },
    ]);
  });
});
