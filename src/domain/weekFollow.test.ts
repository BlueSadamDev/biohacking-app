// Suivi des actions du dimanche (données FICTIVES). Semaine suivie : 31 mai au 6 juin 2027.
import { activity, reviewData, weekly } from './__fixtures__/reviews';
import { series } from './__fixtures__/nights';
import { textProblems } from './texts/guard';
import { followUpRows, type WeekFollow } from './weekFollow';

const WEEK = { from: '2027-05-31', to: '2027-06-06' };
const sessions = weekly('2027-05-03', 5, [1, 3], (d) => activity(d));
const nights = (last: number) => series('2027-06-06', 42, (i) => ({ asleepMinutes: i >= 35 ? last : 390 }));
const follow: WeekFollow = { sport: { rule: null, check: { check: 'sessions', target: 2 } }, rest: 'sleep' };

it('une action tenue : séances comptées, sommeil comparé à la semaine d’avant', () => {
  const rows = followUpRows(reviewData({ sessions, nights: nights(420) }), follow, WEEK);
  expect(rows).toEqual([
    { title: 'Garder ton rythme', detail: '2 séances, pour 2 visées', label: 'Réussie', tone: 'good' },
    { title: 'Sommeil', detail: '7 h par nuit, contre 6 h 30 la semaine d’avant', label: 'Réussie', tone: 'good' },
  ]);
  rows.forEach((r) => expect(textProblems(`${r.title} ${r.detail}`)).toEqual([]));
});

it('pas tenue : dit « Pas encore », sans reproche', () => {
  const rows = followUpRows(reviewData({ sessions, nights: nights(392) }), { ...follow, sport: { rule: null, check: { check: 'sessions', target: 4 } } }, WEEK);
  expect(rows.map((r) => r.label)).toEqual(['Pas encore', 'Pas encore']);
});

it('une semaine de maladie n’est jamais un échec', () => {
  const periods = [{ id: 'p', type: 'ill' as never, start: '2027-06-01', end: '2027-06-05' }];
  const rows = followUpRows(reviewData({ sessions, nights: nights(300), periods }), follow, WEEK);
  expect(rows.map((r) => r.label)).toEqual(['Impossible à vérifier', 'Impossible à vérifier']);
});

it('protéines : sans assez de repas, rien n’est jugé', () => {
  const [row] = followUpRows(reviewData({ sessions, nights: nights(420) }), { sport: null, rest: 'nutrition' }, WEEK);
  expect(row).toMatchObject({ title: 'Protéines', label: 'Impossible à vérifier' });
});
