// Changements de fond (données FICTIVES). 11 semaines de nuits finissant le 30 mai 2027 : les 3 dernières commencent le 10.
import { series } from './__fixtures__/nights';
import { backgroundChanges } from './backgroundChanges';
import { BACKGROUND, backgroundLines } from './texts/background';
import { textProblems } from './texts/guard';

const TODAY = '2027-05-30';
/** Les 21 dernières nuits sont les indices 56 à 76. */
const nights = (make: (i: number) => object) => series(TODAY, 77, make);

it('signale un écart net et présent les trois semaines, avec les deux moyennes', () => {
  const result = backgroundChanges(nights((i) => (i >= 56 ? { restingHr: 59, asleepMinutes: 400 } : {})), TODAY);
  expect(result.changes.map((c) => [c.metric, c.direction])).toEqual([['restingHr', 'up'], ['sleep', 'down']]);
  expect(backgroundLines(result)).toEqual([
    'Ta FC au repos est *plus haute* depuis 3 semaines : 59 bpm, contre 55 bpm avant.',
    'Tu dors *moins* depuis 3 semaines : 6 h 40 par nuit, contre 7 h 30 avant.',
  ]);
  backgroundLines(result).forEach((line) => expect(textProblems(line)).toEqual([]));
});

it('un écart faible, ou porté par une seule semaine, n’est pas un changement', () => {
  expect(backgroundChanges(nights((i) => (i >= 56 ? { restingHr: 57 } : {})), TODAY)).toEqual({ ready: true, changes: [] });
  expect(backgroundChanges(nights((i) => (i >= 70 ? { restingHr: 66 } : {})), TODAY).changes).toEqual([]);
});

it('les nuits d’une période (maladie) sont exclues', () => {
  const periods = [{ id: 'p', type: 'ill' as never, start: '2027-05-24', end: '2027-05-30' }];
  const result = backgroundChanges(nights((i) => (i >= 70 ? { restingHr: 70 } : {})), TODAY, periods);
  expect(result.changes).toEqual([]);
});

it('trop peu de nuits : rien n’est calculé, et l’app le dit', () => {
  const result = backgroundChanges(series(TODAY, 40, () => ({ restingHr: 70 })), TODAY);
  expect(result).toEqual({ ready: false, changes: [] });
  expect(backgroundLines(result)).toEqual([BACKGROUND.calibrating]);
});
