// Partie « Sport » du bilan du dimanche (données FICTIVES).
import { series } from './__fixtures__/nights';
import { activity, dailyLoad, reviewData, weekly } from './__fixtures__/reviews';
import { set, weeklySets } from './__fixtures__/strength';
import { addDays } from './dates';
import type { TrackedAction } from './sportReview';
import { buildSportWeek } from './sportWeek';
import { textProblems } from './texts/guard';
import { REVIEW, weekTotalsText } from './texts/sportReview';

// Lundi 24 → dimanche 30 mai 2027.
const WEEK = { from: '2027-05-24', to: '2027-05-30' };
const lifting = weekly('2027-03-01', 13, [0, 2, 4], (d) => activity(d));
const twice = weekly('2027-03-01', 13, [0, 3], (d) => activity(d));
const running = (o: Partial<TrackedAction> = {}): TrackedAction => ({
  id: 'a', reviewId: 'month-2027-04-01', topic: 'regularity', rule: { rule: 'fewer-sessions', missed: 4, weeks: 4, target: 2 }, check: { check: 'sessions', target: 2 },
  start: '2027-05-10', end: '2027-06-06', attempt: 1, outcome: null, checkedBy: null, ...o,
});

describe('volume de la semaine', () => {
  it('compare aux 4 semaines d’avant, à 20 % près', () => {
    expect(buildSportWeek(reviewData({ sessions: lifting }), WEEK, []).totals).toBe('*3 séances, 3 h*, proche de tes 4 semaines d’avant (3 h par semaine).');
    expect(weekTotalsText({ sessions: 4, minutes: 250 }, 200)).toContain('plus que');
    expect(weekTotalsText({ sessions: 1, minutes: 60 }, 200)).toContain('moins que');
    expect(weekTotalsText({ sessions: 0, minutes: 0 }, 200)).toBe('*Aucune séance* cette semaine. Tes 4 semaines d’avant : 3 h 20 par semaine.');
    expect(weekTotalsText({ sessions: 2, minutes: 90 }, null)).toBe('*2 séances, 1 h 30*.');
  });
});

describe('activités dont l’état a changé', () => {
  // 100 kg jusqu'au 23 mai, puis 104 kg la dernière semaine : « stable » devient « en progrès ».
  const strength = [...Array(12)].flatMap((_, w) => [set(addDays('2027-03-01', 7 * w), 'squat', 100, 1), set(addDays('2027-03-01', 7 * w), 'bench', 80, 1)]);
  it('montre seulement le changement de la semaine', () => {
    const data = reviewData({ sessions: lifting, strength: [...strength, set('2027-05-24', 'squat', 104, 1)] });
    expect(buildSportWeek(data, WEEK, [])).toMatchObject({ progress: [{ title: 'Squat', label: 'En progrès' }], unchanged: null });
  });
  it('rien n’a changé : une phrase, pas de lignes', () => {
    expect(buildSportWeek(reviewData({ sessions: lifting, strength }), WEEK, [])).toMatchObject({ progress: [], unchanged: REVIEW.weekUnchanged });
  });
  it('trop peu de jours suivis : ni ligne, ni phrase', () => {
    const data = reviewData({ sessions: lifting.filter((s) => s.date >= '2027-05-17'), nights: series('2027-05-30', 14), historyStart: '2027-05-17' });
    expect(buildSportWeek(data, WEEK, [])).toMatchObject({ progress: [], unchanged: null, action: null });
  });
});

describe('une seule action', () => {
  it('la première du classement, ou garder le rythme', () => {
    // Squat noté à chaque séance et en hausse : la force n'a rien à corriger.
    const rising = (list: typeof lifting) => list.map((s, i) => set(s.date, 'squat', 100 + i, 5));
    expect(buildSportWeek(reviewData({ sessions: twice, strength: rising(twice) }), WEEK, []).action).toBe('Vise *2 séances par semaine*, le temps de retrouver un rythme.');
    expect(buildSportWeek(reviewData({ sessions: lifting, strength: rising(lifting), planned: [] }), WEEK, [])).toMatchObject({ finding: null, action: REVIEW.weekKeepProgram });
  });
  it('reprend l’action du mois encore en cours, sans répéter un constat qui n’est plus vrai', () => {
    const still = buildSportWeek(reviewData({ sessions: twice }), WEEK, [running()]);
    expect(still.finding).toContain('Ta cible de séances est manquée');
    const over = buildSportWeek(reviewData({ sessions: lifting }), WEEK, [running()]);
    expect(over).toMatchObject({ finding: null, action: 'Vise *2 séances par semaine*, le temps de retrouver un rythme.' });
    // Terminée : elle ne compte plus.
    expect(buildSportWeek(reviewData({ sessions: lifting }), WEEK, [running({ end: '2027-05-29' })]).action).not.toContain('Vise');
  });
  it('trop de charge passe avant l’action du mois', () => {
    const data = reviewData({ sessions: twice, loads: dailyLoad('2027-01-01', WEEK.to, 50, 130) });
    expect(buildSportWeek(data, WEEK, [running()]).action).toContain('Retire *une séance*');
  });
  it('dit quelle rubrique elle couvre déjà', () => {
    const strength = [...weeklySets('2027-05-26', 'squat', 14, () => 100, 5), ...weeklySets('2027-05-28', 'squat', 4, () => 90, 5)];
    const nights = series(WEEK.to, 90, () => ({ asleepMinutes: 420 }));
    const data = reviewData({ sessions: lifting, strength, nights, planned: [] });
    expect(buildSportWeek(data, WEEK, []).covers).toBe('sleep');
  });
  it('semaine de période : des comptes, sans jugement ni conseil', () => {
    const periods = [{ id: 'p', type: 'ill' as never, start: '2027-05-25', end: '2027-05-28' }];
    expect(buildSportWeek(reviewData({ sessions: lifting, periods }), WEEK, [running()])).toEqual({ totals: '*1 séance, 1 h*.', progress: [], unchanged: null, finding: null, action: null, covers: null });
  });
});

it('textes conformes à la charte', () => {
  for (const t of [REVIEW.weekUnchanged, REVIEW.weekKeep, REVIEW.weekKeepProgram, weekTotalsText({ sessions: 3, minutes: 200 }, 190), weekTotalsText({ sessions: 0, minutes: 0 }, 190)]) expect(textProblems(t)).toEqual([]);
});
