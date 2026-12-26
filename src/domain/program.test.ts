// Programme : rétroplanning, progression, avis, étapes de contrôle. Objectif, dates et séances fictifs.

import type { CorrectedSession } from './activityCorrection';
import { addDays, daysBetween, startOfWeek } from './dates';
import {
  buildPlan,
  completeAnswers,
  feasibility,
  isValidGoalDate,
  milestoneState,
  planMondays,
  prepItems,
  programBaseline,
  programNow,
  suggestedHours,
  weekSessions,
  type Baseline,
  type Milestone,
  type Plan,
  type SummitAnswers,
} from './program';
import { SETTINGS } from './settings';
import { textProblems } from './texts/guard';
import { milestoneText, PROGRAM, reasonText, weekTypeText } from './texts/program';

const P = SETTINGS.program;
const TODAY = '2027-03-24';
const answers = (extra: Partial<SummitAnswers> = {}): SummitAnswers => ({
  name: 'Sommet fictif',
  date: '2027-09-13',
  altitudeM: 4000,
  days: 2,
  climbM: 1000,
  hours: 6,
  weekdays: [2, 3, 4, 6],
  longDay: 6,
  kept: [],
  unavailable: [],
  pain: 'none',
  medicalOk: true,
  guide: 'yes',
  longestMinutes: 240,
  altitudeExperience: 'several',
  gear: true,
  climbPlaces: ['stairs'],
  relief: 'some',
  packKg: 8,
  ...extra,
});
const BASE: Baseline = { weeklyMinutes: 200, longestWalk: 90, types: [] };
const plan = (extra: Partial<SummitAnswers> = {}, base = BASE, today = TODAY) => buildPlan(answers(extra), base, today) as Plan;
const walk = (day: string, minutes: number, elevationM?: number, exerciseType = 37): CorrectedSession => {
  const [y, m, d] = day.split('-').map(Number);
  const start = new Date(y, m - 1, d, 9).getTime();
  return { id: `${day}-${minutes}`, start, end: start + minutes * 60_000, exerciseType, origin: 'test', ...(elevationM !== undefined && { elevationM }) };
};

describe('phases', () => {
  it('l’exemple du cahier des charges : 24 semaines, en 8, 8, 6 et 2', () => {
    expect(plan().phases).toEqual([
      { key: 'foundation', start: '2027-03-29', end: '2027-05-23', weeks: 8 },
      { key: 'development', start: '2027-05-24', end: '2027-07-18', weeks: 8 },
      { key: 'specific', start: '2027-07-19', end: '2027-08-29', weeks: 6 },
      { key: 'taper', start: '2027-08-30', end: '2027-09-12', weeks: 2 },
    ]);
  });

  it('toutes les dates possibles : phases complètes, sans trou, jusqu’à la veille', () => {
    for (let days = 15; days <= 700; days++) {
      const date = addDays(TODAY, days);
      if (!isValidGoalDate(TODAY, date)) continue;
      const { phases, weeks } = plan({ date });
      expect(phases.reduce((n, x) => n + x.weeks, 0)).toBe(weeks.length);
      expect(phases.every((x) => x.weeks > 0)).toBe(true);
      phases.slice(1).forEach((x, i) => expect(phases[i].end).toBe(addDays(x.start, -1)));
      expect(phases.at(-1)?.end).toBe(addDays(date, -1));
      expect(phases.at(-1)?.weeks).toBeLessThanOrEqual(2);
    }
  });

  it('moins de 6 semaines : entretien et allègement seulement, sans étape', () => {
    const short = plan({ date: '2027-04-26' });
    expect(short.phases.map((x) => [x.key, x.weeks])).toEqual([['maintenance', 3], ['taper', 1]]);
    expect(short.milestones).toEqual([]);
  });

  it('commence le lundi suivant, ou aujourd’hui si c’est un lundi ; date trop proche refusée', () => {
    expect(planMondays('2027-03-29', '2027-09-13')[0]).toBe('2027-03-29');
    expect(planMondays('2027-03-30', '2027-09-13')[0]).toBe('2027-04-05');
    expect(buildPlan(answers({ date: '2027-04-01' }), BASE, TODAY)).toBeNull();
    expect(buildPlan(answers({ date: '2027-03-01' }), BASE, TODAY)).toBeNull();
  });
});

describe('progression', () => {
  const many = [
    plan(),
    plan({ relief: 'many', hours: 10 }),
    plan({ relief: 'none', climbM: 2500, pain: 'knee' }),
    plan({ unavailable: ['2027-05-03', '2027-05-10', '2027-05-17', '2027-05-24', '2027-05-31', '2027-07-05'] }),
    plan({}, { weeklyMinutes: null, longestWalk: null, types: [] }),
  ];

  it('volume : jamais plus de 10 % de hausse ni plus que les heures disponibles', () => {
    for (const [i, x] of many.entries()) {
      let last = 0;
      for (const week of x.weeks.filter((v) => !v.light && !v.unavailable && !v.relief && v.phase !== 'taper')) {
        // Arrondis à 5 minutes ; les week-ends en relief, à part, laissent passer une semaine.
        if (last) expect(week.minutes).toBeLessThanOrEqual(last * 1.1 ** 3 + 5);
        expect(week.minutes).toBeLessThanOrEqual([6, 10, 6, 6, 6][i] * 60);
        last = week.minutes;
      }
    }
    const [a, b] = plan().weeks;
    expect([a.minutes, b.minutes]).toEqual([200, 220]);
  });

  it('une semaine sur quatre plus légère, puis allègement de 40 % et 60 %', () => {
    const { weeks } = plan({ relief: 'none' });
    expect(weeks.map((x, i) => (x.light ? i + 1 : 0)).filter(Boolean)).toEqual([4, 8, 12, 16, 20]);
    expect(weeks[3].minutes).toBeLessThan(weeks[2].minutes * 0.66);
    const top = weeks[21].minutes;
    expect(weeks[22].minutes / top).toBeCloseTo(0.6, 1);
    expect(weeks[23].minutes / top).toBeCloseTo(0.4, 1);
  });

  it('sortie longue : au plus 20 % de plus que la plus longue des 30 jours d’avant', () => {
    for (const x of many) {
      x.weeks.forEach((week, i) => {
        const before = x.weeks.slice(0, i).filter((b) => daysBetween(addDays(b.monday, 6), week.monday) <= 30).map((b) => b.longMinutes);
        const limit = Math.max(i <= 4 ? 120 : 60, ...before) + 15;
        expect(week.longMinutes).toBeLessThanOrEqual(limit * 1.2);
        expect(week.longMinutes).toBeLessThanOrEqual(P.longTargetMaxMinutes);
      });
    }
  });

  it('semaine indisponible : rien de prévu, et pas de semaine légère juste après', () => {
    const { weeks } = plan({ unavailable: ['2027-04-12'] });
    expect(weeks[2]).toMatchObject({ unavailable: true, minutes: 0, longMinutes: 0 });
    expect(weeks[3].light).toBe(false);
  });

  it('douleur actuelle : départ plus doux', () => {
    expect(plan({ pain: 'knee' }).weeks[0].minutes).toBe(160);
  });
});

describe('étapes de contrôle', () => {
  it('une ou deux par phase, dans l’ordre, chacune prévue par le plan', () => {
    const x = plan();
    expect(x.milestones.map((m) => m.id)).toEqual(['foundation-walk', 'development-relief', 'development-walk', 'specific-two-days']);
    for (const m of x.milestones) {
      const week = x.weeks.find((v) => addDays(v.monday, 6) === m.by);
      expect(week && !week.light && !week.unavailable && week.phase === m.phase).toBe(true);
      expect(m.minutes).toBeLessThanOrEqual(week?.longMinutes ?? 0);
      expect(m.minutes).toBeGreaterThan(0);
    }
  });

  it('sans relief ni endroit où monter : aucune montée demandée', () => {
    expect(plan({ relief: 'none', climbPlaces: [] }).milestones.every((m) => m.climbM === null)).toBe(true);
    expect(plan({ days: 1 }).milestones.some((m) => m.kind === 'two-days')).toBe(false);
  });

  const m: Milestone = { id: 'x', phase: 'development', kind: 'walk', minutes: 240, climbM: 800, by: '2027-07-18' };
  const state = (list: CorrectedSession[], today = '2027-07-10', x = m) => milestoneState(x, '2027-05-24', list, today);

  it('atteinte, à venir, pas atteinte, ou montée manquante', () => {
    expect(state([walk('2027-06-05', 250, 850)])).toBe('done');
    expect(state([walk('2027-06-05', 250, 300)])).toBe('todo');
    expect(state([walk('2027-06-05', 250)])).toBe('no-climb');
    expect(state([walk('2027-05-20', 250, 850)])).toBe('todo');
    expect(state([walk('2027-06-05', 250, 850, 8)])).toBe('todo');
    expect(state([], '2027-07-18')).toBe('todo');
    expect(state([], '2027-07-19')).toBe('missed');
  });

  it('deux jours d’affilée : il faut les deux', () => {
    const two = { ...m, kind: 'two-days' as const };
    expect(state([walk('2027-06-05', 250, 850), walk('2027-06-07', 250, 850)], undefined, two)).toBe('todo');
    expect(state([walk('2027-06-05', 250, 850), walk('2027-06-06', 250, 850)], undefined, two)).toBe('done');
  });
});

describe('avis', () => {
  it('le critère le plus faible l’emporte', () => {
    expect(feasibility(answers(), 24)).toEqual({ verdict: 'realistic', limits: [] });
    expect(feasibility(answers({ hours: 5 }), 24)).toEqual({ verdict: 'tight', limits: ['hours'] });
    expect(feasibility(answers({ hours: 5, relief: 'none' }), 24)).toEqual({ verdict: 'unlikely', limits: ['relief'] });
    expect(feasibility(answers(), 11)).toEqual({ verdict: 'unlikely', limits: ['weeks'] });
  });
});

describe('départ d’après mes données', () => {
  const sessions = [walk('2027-03-20', 120), walk('2027-03-10', 60, undefined, 70), walk('2027-02-10', 300)];

  it('moyenne par semaine, plus longue marche des 30 jours, types', () => {
    expect(programBaseline(sessions, [], TODAY)).toMatchObject({ weeklyMinutes: 45, longestWalk: 120, types: [37, 70] });
  });

  it('jours de période exclus ; trop peu de jours : inconnu', () => {
    const sick = (start: string) => [{ id: 'p', type: 'sick' as const, start, end: null }];
    expect(programBaseline(sessions, sick('2027-03-17'), TODAY).weeklyMinutes).toBe(20);
    expect(programBaseline(sessions, sick('2027-03-05'), TODAY).weeklyMinutes).toBeNull();
    expect(suggestedHours({ weeklyMinutes: null, longestWalk: null, types: [] })).toBe(P.hoursUnknown);
    expect(suggestedHours({ weeklyMinutes: 30, longestWalk: null, types: [] })).toBe(P.hoursMin);
  });
});

describe('réponses', () => {
  it('incomplètes : pas de plan ; sommet peu élevé : questions de haute montagne sautées', () => {
    const { altitudeExperience, gear, ...rest } = answers();
    expect([altitudeExperience, gear]).toEqual(['several', true]);
    expect(completeAnswers(rest)).toBeNull();
    expect(completeAnswers({ ...rest, altitudeM: 2000 })).not.toBeNull();
    expect(completeAnswers({ ...answers(), name: '  ' })).toBeNull();
  });

  it('sans réponse à la question de santé, l’accord n’est jamais supposé', () => {
    expect(completeAnswers({ ...answers(), medicalOk: undefined })?.medicalOk).toBe(false);
  });

  it('semaine type selon les jours, les lieux et une douleur', () => {
    expect(weekSessions(answers())).toEqual(['endurance', 'climb', 'legs', 'long']);
    expect(weekSessions(answers({ weekdays: [0, 1, 2, 3, 4, 5, 6] }))).toHaveLength(5);
    expect(weekSessions(answers({ weekdays: [6, 0] }))).toEqual(['endurance', 'long']);
    expect(weekSessions(answers({ pain: 'knee' }))).toEqual(['endurance', 'endurance', 'endurance', 'long']);
    expect(weekSessions(answers({ pain: 'shoulder', climbPlaces: [] }))).toEqual(['endurance', 'endurance', 'legs', 'long']);
  });

  it('à préparer : selon le guide, l’altitude et le matériel', () => {
    expect(prepItems(answers())).toEqual(['guide', 'hut', 'acclimatization', 'doctor']);
    expect(prepItems(answers({ guide: 'undecided', gear: false, altitudeExperience: 'never', days: 1 }))).toEqual([
      'choose-guide', 'gear', 'altitude-night', 'acclimatization', 'doctor',
    ]);
    expect(prepItems(answers({ altitudeM: 2000, guide: 'no', days: 1 }))).toEqual(['doctor']);
  });
});

describe('où j’en suis', () => {
  it('avant le départ, pendant, le jour même, après', () => {
    const x = plan();
    expect(programNow(x, TODAY).state).toBe('before');
    expect(programNow(x, '2027-03-29')).toMatchObject({ state: 'running', index: 0, days: 168 });
    expect(programNow(x, '2027-09-12')).toMatchObject({ state: 'running', index: 23, days: 1 });
    expect(programNow(x, '2027-09-13').state).toBe('goal-day');
    expect(programNow(x, '2027-09-14').state).toBe('over');
    const midweek = plan({ date: '2027-09-16' });
    expect(programNow(midweek, '2027-09-15')).toMatchObject({ state: 'running', week: { monday: startOfWeek('2027-09-15') } });
  });
});

describe('textes', () => {
  it('étapes, semaine type et raisons respectent la charte', () => {
    const x = plan();
    expect(x.milestones.map((m) => milestoneText(m)).every((t) => textProblems(t).length === 0)).toBe(true);
    expect(milestoneText({ ...x.milestones[0], kind: 'walk', minutes: 240, climbM: 800 })).toBe('Marche de 4 h, 800 m de montée');
    expect(weekTypeText(['endurance', 'endurance', 'legs', 'long'])).toBe('2 endurances douces, 1 force des jambes et 1 sortie longue');
    expect(reasonText(answers({ hours: 5 }), 24, ['hours'])).toContain('5 h par semaine');
    expect(PROGRAM.verdict.unlikely).toBe('Peu réaliste');
  });
});
