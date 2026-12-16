// Onglet Sport : une lecture partagée redonne, pour chaque carte, les mêmes données qu'une lecture
// séparée depuis sa fenêtre (séances finies après le début, FC pendant ces séances). Données fictives.

import { inputsSince, type SportInputs } from './sportData';

jest.mock('expo-sqlite', () => ({}));
jest.mock('./healthData', () => ({}));
jest.mock('./appSettings', () => ({}));
jest.mock('./periods', () => ({}));

const H = 60 * 60 * 1000;
const session = (id: string, start: number, end: number) => ({ id, start, end, exerciseType: 1, origin: 'exemple' });
const sample = (time: number) => ({ time, value: 120, origin: 'exemple' });

describe('lecture partagée de l’onglet Sport', () => {
  const inputs = {
    sinceMs: 0,
    sessions: [session('a', 10 * H, 11 * H), session('b', 50 * H, 51 * H), session('c', 99 * H, 101 * H)],
    samples: [sample(10.5 * H), sample(20 * H), sample(50.5 * H), sample(100 * H)],
    user: {},
  } as unknown as SportInputs;

  it('garde les séances finies après le début de la fenêtre et la FC pendant ces séances seulement', () => {
    const { sessions, samples } = inputsSince(inputs, 40 * H);
    expect(sessions.map((x) => x.id)).toEqual(['b', 'c']);
    expect(samples.map((p) => p.time)).toEqual([50.5 * H, 100 * H]);
  });

  it('une séance commencée avant la fenêtre mais finie dedans compte, avec toute sa FC', () => {
    const { sessions, samples } = inputsSince(inputs, 100 * H);
    expect(sessions.map((x) => x.id)).toEqual(['c']);
    expect(samples.map((p) => p.time)).toEqual([100 * H]);
  });
});
