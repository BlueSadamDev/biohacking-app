import { activity, dailyLoad, reviewData, weekly } from './__fixtures__/reviews';
import { set, weeklySets } from './__fixtures__/strength';
import type { ActionRule, Check } from './sportActions';
import { buildReview, lastPeriods, periodAt, sportReviewId, type BuiltReview, type TrackedAction } from './sportReview';
import { textProblems } from './texts/guard';
import { headlineText, improvementText, outcomeText, periodTitle, REVIEW } from './texts/sportReview';

const MAY = periodAt('month', '2027-05-10');
const JUNE = periodAt('month', '2027-06-10');
const lifting = (monday: string, weeks: number) => weekly(monday, weeks, [0, 2, 4], (d) => activity(d));

describe('périodes', () => {
  it('mois, trimestre et année finis, passage d’année compris', () => {
    expect(lastPeriods('2027-01-01')).toEqual([
      { kind: 'month', period: { from: '2026-12-01', to: '2026-12-31' } },
      { kind: 'quarter', period: { from: '2026-10-01', to: '2026-12-31' } },
      { kind: 'year', period: { from: '2026-01-01', to: '2026-12-31' } },
    ]);
    expect(periodAt('month', '2027-03-31', -1)).toEqual({ from: '2027-02-01', to: '2027-02-28' });
    expect(periodAt('quarter', '2027-05-10', -1)).toEqual({ from: '2027-01-01', to: '2027-03-31' });
  });
  it('titres', () => {
    expect(periodTitle('month', MAY)).toBe('Mai 2027');
    expect(periodTitle('quarter', periodAt('quarter', '2027-05-10'))).toBe('Avril à juin 2027');
    expect(REVIEW.cardTitle('month', periodAt('month', '2027-04-10'))).toBe('Ton mois d’avril');
  });
});

describe('bilan du mois', () => {
  it('compare au mois d’avant et sépare niveau et pratique', () => {
    const strength = [set('2027-04-05', 'squat', 100, 1), set('2027-04-12', 'squat', 100, 1), set('2027-05-03', 'squat', 104, 1), set('2027-05-10', 'squat', 105, 1)];
    const data = reviewData({ strength, sessions: lifting('2027-04-05', 8), loads: dailyLoad('2027-01-01', '2027-05-31', 50) });
    const { content } = buildReview(data, 'month', MAY, '2027-06-01', []);
    expect(content.headline).toBe('Un mois régulier, avec un progrès au squat.');
    expect(content.comparedTo).toBe('Comparé à avril');
    expect(content.progress).toEqual([{ title: 'Squat', label: 'En progrès', tone: 'good', detail: '100 kg → 105 kg de 1RM estimé' }]);
    expect(content.worked[0]).toBe('Ta cible de 3 séances par semaine est tenue *4 semaines sur 4*.');
  });

  it('trop peu de jours : bilan partiel, sans jugement', () => {
    const data = reviewData({ nights: reviewData().nights.filter((n) => n.date >= '2027-05-25' && n.date <= '2027-05-31'), historyStart: '2027-05-25', sessions: [activity('2027-05-26')] });
    const { content, actions } = buildReview(data, 'month', MAY, '2027-06-01', []);
    expect(content).toMatchObject({ partial: true, improve: [], progress: [], worked: [], totals: '1 séance, 1 h.' });
    expect(content.notes[0]).toContain('7 jours');
    expect(actions).toEqual([]);
  });

  it('mois d’avant trop peu suivi : dit pourquoi il n’y a pas de comparaison', () => {
    const data = reviewData({ nights: reviewData().nights.filter((n) => n.date >= '2027-04-25'), historyStart: '2027-04-25', sessions: lifting('2027-05-03', 4) });
    const { content } = buildReview(data, 'month', MAY, '2027-06-01', []);
    expect(content.comparedTo).toBeNull();
    expect(content.notes[0]).toBe('Pas de comparaison : Aube n’a suivi que 6 jours le mois d’avant, il en faut 14.');
  });
});

describe('suivi des actions', () => {
  const base = reviewData({ sessions: weekly('2027-03-01', 16, [0, 3], (d) => activity(d)) });
  const may = buildReview(base, 'month', MAY, '2027-06-01', []);
  const track = (b: BuiltReview, checked: BuiltReview['checked'] = [], by = ''): TrackedAction[] =>
    b.actions.map((a) => ({ ...a, outcome: checked.find((c) => c.id === a.id)?.outcome ?? null, checkedBy: checked.some((c) => c.id === a.id) ? by : null }));

  it('deux actions au plus, une par sujet', () => {
    expect(may.actions.length).toBeGreaterThan(0);
    expect(may.actions.length).toBeLessThanOrEqual(2);
    expect(may.actions.find((a) => a.topic === 'regularity')).toMatchObject({ rule: { rule: 'fewer-sessions' }, start: '2027-06-01', end: '2027-06-28', attempt: 1 });
  });

  it('vérifie l’action au bilan suivant', () => {
    const june = buildReview(base, 'month', JUNE, '2027-07-01', track(may));
    const i = may.actions.findIndex((a) => a.topic === 'regularity');
    expect(june.checked.find((c) => c.id === may.actions[i].id)?.outcome).toMatchObject({ result: 'partly' });
    expect(june.content.previousActions[i]).toMatchObject({ title: 'Viser une séance de moins', label: 'En partie' });
  });

  it('pas encore finie : « En cours », sans nouvelle action sur ce sujet, et deux au plus en tout', () => {
    const late = buildReview(base, 'month', MAY, '2027-06-20', [], '2027-06-20');
    const june = buildReview(base, 'month', JUNE, '2027-07-01', track(late));
    expect(june.content.previousActions.every((r) => r.label === REVIEW.running)).toBe(true);
    expect(june.actions.some((a) => late.actions.some((l) => l.topic === a.topic))).toBe(false);
    expect(june.actions.length + late.actions.length).toBeLessThanOrEqual(2);
  });

  it('manquée une fois : reproposée ; deux fois : remplacée', () => {
    const idle = reviewData({ sessions: weekly('2027-03-01', 16, [0], (d) => activity(d)) });
    const [i1] = [buildReview(idle, 'month', MAY, '2027-06-01', [])];
    const action = i1.actions.find((a) => a.topic === 'regularity')!;
    const failed = (attempt: number): TrackedAction => ({ ...action, attempt, outcome: { result: 'not-yet', value: 0, outOf: 4 }, checkedBy: 'month-2027-05-01x' });
    const again = buildReview(idle, 'month', JUNE, '2027-07-01', [failed(1)]);
    expect(again.actions.find((a) => a.topic === 'regularity')).toMatchObject({ attempt: 2 });
    const replaced = buildReview(idle, 'month', JUNE, '2027-07-01', [failed(2)]);
    expect(replaced.actions.find((a) => a.topic === 'regularity')).toBeUndefined();
  });

  it('« Mettre à jour » donne le même bilan avec les mêmes données', () => {
    const again = buildReview(base, 'month', MAY, '2027-06-10', track(may), '2027-06-01');
    expect(again.actions).toEqual(may.actions);
    expect(again.content).toEqual(may.content);
  });
});

describe('trimestre et année', () => {
  const data = reviewData({
    sessions: [...lifting('2027-01-04', 25), activity('2027-06-05', 110, { type: 56 }), activity('2027-02-07', 180, { type: 37, climbM: 900 })],
    strength: weeklySets('2027-06-28', 'squat', 25, (i) => 80 + i, 1),
  });
  it('temps forts, équilibre, priorités qui reviennent ; aucune action à suivre', () => {
    const quarter = periodAt('quarter', '2027-05-10');
    const { content, actions } = buildReview(data, 'quarter', quarter, '2027-07-01', []);
    expect(content.highlights).toEqual(expect.arrayContaining([
      { title: 'Squat', detail: 'Juin, 1RM estimé', value: '104 kg' },
      { title: 'Course la plus longue', detail: 'Juin', value: '1 h 50' },
    ]));
    expect(content.balance).toContain('musculation');
    expect(content.comparedTo).toBe('Comparé au trimestre d’avant');
    expect(actions).toEqual([]);
  });
  it('première année : partielle, sans conclusion', () => {
    const { content } = buildReview(data, 'year', periodAt('year', '2027-05-10'), '2028-01-01', []);
    expect(content).toMatchObject({ partial: false });
    const short = buildReview(reviewData({ ...data, nights: data.nights.slice(-60), historyStart: '2027-05-02', sessions: data.sessions.filter((s) => s.date >= '2027-05-02') }), 'year', periodAt('year', '2027-05-10'), '2028-01-01', []);
    expect(short.content).toMatchObject({ partial: true, improve: [] });
  });
});

describe('textes', () => {
  const RULES: ActionRule[] = [
    { rule: 'load-high' },
    { rule: 'recovery-low' },
    { rule: 'hard-gap', sport: 'type-1001', days: 2 },
    { rule: 'load-low', minutes: 45 },
    { rule: 'move-day', long: true, from: 0, to: 6, missed: 2, weeks: 4 },
    { rule: 'move-day', long: false, from: 2, to: 4, missed: 2, weeks: 4 },
    { rule: 'short-nights', missed: 3, short: 2 },
    { rule: 'fixed-days', days: [2, 4] },
    { rule: 'fewer-sessions', missed: 3, weeks: 4, target: 1 },
    { rule: 'heart-rate', without: 3, total: 8 },
    { rule: 'slow-down', hardPercent: 46, bpm: 133 },
    { rule: 'add-outing', minutes: 40, day: 6, missed: 3, weeks: 4 },
    { rule: 'add-intense' },
    { rule: 'long-shorter', minutes: 75, times: 2 },
    { rule: 'climb-unknown', times: 2 },
    { rule: 'long-missing', minutes: 55 },
    { rule: 'log-sets', logged: 1, sessions: 6 },
    { rule: 'lift-often', exercise: 'bench', times: 3, weeks: 4 },
    { rule: 'light-week', exercise: 'squat' },
    { rule: 'protein', exercise: 'bench', below: 5, meal: 'first' },
    { rule: 'protein', exercise: 'bench', below: 5, meal: null },
    { rule: 'sleep', exercise: 'deadlift', missing: 40 },
    { rule: 'change-sets', exercise: 'squat', sets: 3, reps: 8, kg: 87.5, goalKg: 119.6, ruledOut: true },
    { rule: 'no-strength' },
    { rule: 'no-endurance' },
    { rule: 'one-sport', sport: 'ride', percent: 94 },
  ];
  const CHECKS: Check[] = [
    { check: 'load-max', ratio: 1.3 }, { check: 'load-min', ratio: 0.8 }, { check: 'hrv' }, { check: 'gap', sport: 'run', days: 2 }, { check: 'days', days: [2, 4] },
    { check: 'long-done' }, { check: 'served' }, { check: 'sleep-before', minutes: 450 }, { check: 'sessions', target: 2 }, { check: 'heart-rate' }, { check: 'hard-share', max: 0.4 },
    { check: 'zone2' }, { check: 'intense' }, { check: 'long', minutes: 75, times: 2 }, { check: 'climb-known' }, { check: 'logged' }, { check: 'lift-often', exercise: 'squat' },
    { check: 'protein' }, { check: 'one-rm', exercise: 'squat', fromKg: 100, goalKg: 102.5 }, { check: 'group', group: 'two-sports' },
  ];
  it('respectent la charte, un seul passage en relief par phrase, jamais « à cause de »', () => {
    for (const rule of RULES) {
      const t = improvementText(rule, CHECKS[0]);
      for (const text of [t.title, t.finding, t.action]) {
        expect(textProblems(text)).toEqual([]);
        expect((text.match(/\*/g) ?? []).length).toBeLessThanOrEqual(2);
        expect(text).not.toMatch(/cause|undefined|NaN/);
      }
    }
    for (const check of CHECKS) {
      expect(textProblems(improvementText(RULES[0], check).success)).toEqual([]);
      for (const result of ['done', 'partly', 'not-yet', 'unknown'] as const) {
        const row = outcomeText(RULES[0], check, { result, value: 1, outOf: 4 }, '2027-06-28');
        expect(row.detail).not.toMatch(/undefined|null|NaN/);
      }
    }
  });
  it('titre en bref', () => {
    const p = (key: string, verdict: 'up' | 'down') => ({ key, verdict, minutes: 1, measure: 'oneRm' as const, before: 1, after: 1, missing: { now: 0, before: 0 }, toConfirm: false });
    const text = (o: object) => headlineText('month', { partial: false, sessions: 10, minutes: 600, change: 0, regular: true, progress: [], ...o });
    expect(text({ progress: [p('run', 'up'), p('bench', 'down')] })).toBe('Un mois régulier : du progrès en course, un recul au développé couché.');
    expect(text({ change: -0.3 })).toBe('Un mois plus calme.');
    expect(text({ sessions: 0 })).toBe('Un mois sans séance enregistrée.');
  });
});

it('identifiant stable d’un bilan', () => {
  expect(sportReviewId('month', MAY)).toBe('month-2027-05-01');
});
