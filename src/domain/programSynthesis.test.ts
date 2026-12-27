// Synthèse de la semaine finie dans l'onglet Programme (données FICTIVES).
import { activity, plan, reviewData, weekly } from './__fixtures__/reviews';
import { set } from './__fixtures__/strength';
import { addDays } from './dates';
import { buildProgramSynthesis } from './programSynthesis';
import { buildSportWeek } from './sportWeek';
import type { TrackedAction } from './sportReview';
import { textProblems } from './texts/guard';
import { synthesisHeadline } from './texts/sportReview';

const WEEK = { from: '2027-05-24', to: '2027-05-30' };
const facts = { planned: 4, done: 3, longMissed: true };
const sessions = weekly('2027-03-01', 13, [1, 3], (d) => activity(d));
/** Mardi et jeudi toujours faits, samedi un sur deux, dimanche (sortie longue) sauté deux fois. */
const planned = [0, 1, 2, 3].flatMap((w) => {
  const monday = addDays('2027-05-03', 7 * w);
  return [plan(addDays(monday, 1), true), plan(addDays(monday, 3), true), plan(addDays(monday, 6), w < 2, { long: true })];
});
const data = reviewData({ sessions, planned, strength: sessions.map((s, i) => set(s.date, 'squat', 100 + i, 5)) });

it('en bref : séances faites, progrès, sortie longue sautée', () => {
  const up = buildProgramSynthesis(data, WEEK, facts, []);
  expect(up.headline).toBe('*3 séances sur 4*. Ton squat progresse, mais ta sortie longue a sauté.');
  expect(synthesisHeadline(4, 4, [], false)).toBe('*4 séances sur 4*. Ta semaine est complète.');
  expect(synthesisHeadline(2, 4, [], false)).toBe('*2 séances sur 4*.');
  expect(synthesisHeadline(2, 4, [], true)).toBe('*2 séances sur 4*. Ta sortie longue a sauté.');
  expect(textProblems(up.headline)).toEqual([]);
});

it('ce qui marche : les jours toujours faits ; deux points à améliorer au plus, la première action comme chez le coach', () => {
  const s = buildProgramSynthesis(data, WEEK, facts, []);
  expect(s.worked[0]).toBe('Tes séances du *mardi* et du *jeudi* sont toutes faites.');
  expect(s.improve.length).toBeGreaterThan(0);
  expect(s.improve.length).toBeLessThanOrEqual(2);
  expect(s.todo).toBe(buildSportWeek(data, WEEK, []).action);
  expect(s.progress.map((p) => p.title)).toContain('Squat');
});

it('action du mois en cours : reprise, sans deuxième piste, et montrée « En cours »', () => {
  const running: TrackedAction = {
    id: 'a', reviewId: 'month-2027-04-01', topic: 'regularity', rule: { rule: 'fixed-days', days: [2, 4] }, check: { check: 'days', days: [2, 4] },
    start: '2027-05-10', end: '2027-06-06', attempt: 1, outcome: null, checkedBy: null,
  };
  const s = buildProgramSynthesis(data, WEEK, facts, [running]);
  expect(s.improve).toHaveLength(1);
  expect(s.previousActions).toEqual([expect.objectContaining({ label: 'En cours' })]);
});

it('semaine avec trois jours de période : des comptes seulement', () => {
  const periods = [{ id: 'p', type: 'ill' as never, start: '2027-05-25', end: '2027-05-28' }];
  const s = buildProgramSynthesis(reviewData({ sessions, planned, periods }), WEEK, facts, []);
  expect(s).toMatchObject({ headline: '*3 séances sur 4*.', todo: null, improve: [], worked: [], progress: [] });
});
