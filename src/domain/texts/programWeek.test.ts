// Textes de la semaine du programme : analyse d'une séance et ligne de l'accueil. Données fictives.

import type { CorrectedSession } from '../activityCorrection';
import type { EffortTarget } from '../effortTarget';
import { buildPlan, type Plan, type SummitAnswers } from '../program';
import { plannedSessions, programWeekView, type MatchReason, type ProgramWeekInputs } from '../programWeek';
import { textProblems } from './guard';
import { countsText, keepText, matchFacts, matchText, targetRows, todayRow, weekCount, weekText } from './programWeek';

const ANSWERS: SummitAnswers = {
  name: 'Sommet fictif', date: '2027-09-13', altitudeM: 4000, days: 2, climbM: 1000, hours: 6, weekdays: [2, 3, 4, 6], longDay: 6,
  kept: [], unavailable: [], pain: 'none', medicalOk: true, guide: 'yes', longestMinutes: 240, altitudeExperience: 'several',
  gear: true, climbPlaces: ['stairs'], relief: 'some', packKg: 8,
};
const PLAN = buildPlan(ANSWERS, { weeklyMinutes: 240, longestWalk: 120, types: [] }, '2027-03-24') as Plan;
const start = new Date(2027, 2, 31, 18).getTime();
const cross: CorrectedSession = { id: 'c', start, end: start + 55 * 60_000, exerciseType: 1001, origin: 'test' };
const inputs: ProgramWeekInputs = { activities: [cross], periods: [], links: new Map(), moves: new Map(), strength: [], zones: new Map([['c', [2, 10, 20, 15, 3]]]), efforts: new Map([['c', 7]]) };
const view = (day: string, extra: Partial<ProgramWeekInputs> = {}) => programWeekView(PLAN, ANSWERS, { ...inputs, ...extra }, day, day)!;

it('semaine : comptes, constat et ce qu’il faut garder', () => {
  const v = view('2027-04-01');
  expect(weekCount(v.current)).toBe('1 en partie');
  expect(weekText(v)).toBe('Garde ta *sortie longue de samedi* : c’est la séance qui compte le plus.');
  expect(keepText(v.current)).toBe('Garde *ta sortie longue de samedi* : pas besoin d’ajouter une séance.');
  expect(targetRows(v.targets).length).toBeLessThanOrEqual(4);
});

it('chaque raison donne une phrase conforme à la charte, sans pourcentage', () => {
  const reasons: MatchReason[] = ['served', 'short', 'too-short', 'intense', 'near-type', 'other-type', 'relief-only', 'low-climb', 'no-climb', 'no-effort', 'no-sets'];
  for (const reason of reasons) {
    const text = matchText(cross, { kind: 'endurance' }, { verdict: 'partial', reason });
    expect(textProblems(text)).toEqual([]);
    expect(text).not.toContain('%');
  }
  expect(matchText(cross, null, null)).toBe('Bon pour ton cœur et ta force. Elle ne remplace *aucune séance prévue*.');
  const planned = plannedSessions(PLAN, ANSWERS, PLAN.weeks[0]).find((s) => s.kind === 'endurance')!;
  expect(matchFacts(cross, planned, view('2027-04-01').factsOf(cross))).toEqual([
    { label: 'Durée', value: '55 min sur 40 min' },
    { label: 'En allure douce', value: '12 min' },
  ]);
  expect(countsText({ kind: 'long', fixed: 'relief' })).toBe('randonnée et marche');
});

it('accueil : séance du jour ; la cible d’effort passe d’abord ; rien pendant une période', () => {
  const low = { state: 'ok', band: 'low', progress: 'none' } as EffortTarget;
  expect(todayRow(view('2027-04-03'), '2027-04-03', null)).toMatchObject({ title: 'Sortie longue', done: false, detail: 'Prévue par ton programme' });
  expect(todayRow(view('2027-04-03'), '2027-04-03', low)?.detail).toContain('Ta cible d’effort du jour passe d’abord');
  expect(todayRow(view('2027-04-02'), '2027-04-02', null)).toBeNull();
  const periods = [{ id: 'p', type: 'sick' as const, start: '2027-04-01', end: null }];
  expect(todayRow(view('2027-04-03', { periods }), '2027-04-03', null)).toBeNull();
});
