// Bilan du dimanche écrit par l'app (lot 8) : données fictives.

import { addDays } from './dates';
import type { Period } from './periods';
import type { ReviewData, ReviewSession } from './reviewData';
import { SETTINGS } from './settings';
import { textProblems } from './texts/guard';
import { HEADLINES, PROOF, REMARK, SECOND_ACTION } from './texts/weekStory';
import { buildWeekStory } from './weekStory';

/** Lundi 21 juin 2027 ; huit semaines d'historique avant. */
const WEEK = { from: '2027-06-21', to: '2027-06-27' };
const START = addDays(WEEK.from, -56);
const days = Array.from({ length: 63 }, (_, i) => addDays(START, i));
const stamp = (date: string, hour: number) => new Date(`${date}T00:00:00`).getTime() + hour * 3600_000;

const session = (date: string, minutes: number, zone2 = minutes) =>
  ({
    id: date,
    date,
    start: stamp(date, 10),
    end: stamp(date, 10) + minutes * 60_000,
    exerciseType: 56,
    minutes,
    avgHr: null,
    zones: [0, zone2, 0, 0, 0],
  }) as unknown as ReviewSession;

/** Une séance mardi (50 min) et une sortie samedi (70 min) chaque semaine ; nuits de `asleep(date)` minutes, couché à 23 h. */
function data(options: { asleep?: (date: string) => number; sessions?: ReviewSession[]; periods?: Period[] } = {}): ReviewData {
  const asleep = options.asleep ?? (() => 480);
  const usual = days.flatMap((d) => (new Date(`${d}T12:00:00`).getDay() === 2 ? [session(d, 50)] : new Date(`${d}T12:00:00`).getDay() === 6 ? [session(d, 70)] : []));
  return {
    historyStart: START,
    nights: days.map((date) => ({
      date,
      asleepMinutes: asleep(date),
      hrvMs: 50,
      restingHr: 55,
      sleep: { start: stamp(addDays(date, -1), 23), end: stamp(date, 7), origin: 'fictif' },
    })) as unknown as ReviewData['nights'],
    sessions: options.sessions ?? usual,
    loads: null,
    nutrition: new Map(),
    meals: new Map(),
    proteinTarget: () => 120,
    strength: [],
    recovery: [],
    periods: options.periods ?? [],
    hrMax: 190,
    user: { sessionsPerWeek: 2, zone2TargetMinutes: 60, sleepNeedMinutes: 480 },
    planned: null,
    experiment: null,
  };
}

const inWeek = (date: string) => date >= WEEK.from;

describe('bilan du dimanche', () => {
  it('semaine tenue : le titre, la sortie qui atteint la cible, le coucher à garder', () => {
    const story = buildWeekStory(data(), WEEK, null);
    expect(story.headline).toBe(HEADLINES['held-ok'][0]);
    expect(story.sentences[0]).toBe(PROOF.longEnough(6, 70));
    expect(story.action).toBe(SECOND_ACTION.keepSleep(660));
  });

  it('nuits du mardi et du mercredi courtes trois semaines de suite', () => {
    const short = [addDays(WEEK.from, 2), addDays(WEEK.from, 3)];
    const asleep = (d: string) => (short.some((s) => [0, 7, 14].map((n) => addDays(s, -n)).includes(d)) ? 340 : 470);
    const story = buildWeekStory(data({ asleep: (d) => asleep(d) - (inWeek(d) ? 20 : 0) }), WEEK, null);
    expect(story.headline).toBe(HEADLINES['held-short'][0]);
    expect(story.sentences[1]).toBe(REMARK.sameEvenings(3, [2, 3]));
    expect(story.action).toBe(SECOND_ACTION.sameEvenings([2, 3]));
  });

  it('une tournure et une remarque ne reviennent pas le dimanche suivant', () => {
    const asleep = (d: string) => (['2027-06-23', '2027-06-24', '2027-06-16', '2027-06-17', '2027-06-09', '2027-06-10'].includes(d) ? 340 : 470);
    const first = buildWeekStory(data({ asleep }), WEEK, null);
    const next = buildWeekStory(data({ asleep }), WEEK, null, [first]);
    expect(next.headline).not.toBe(first.headline);
    expect(next.sentences).not.toContain(first.sentences[1]);
  });

  it('moins de séances que d’habitude', () => {
    const d = data();
    const story = buildWeekStory({ ...d, sessions: d.sessions.filter((s) => !inWeek(s.date)) }, WEEK, null);
    expect(story.sentences[0]).toBe(PROOF.fewer(0, 2));
  });

  it('semaine de voyage : ni remarque ni action', () => {
    const story = buildWeekStory(data({ periods: [{ id: 1, type: 'travel', start: '2027-06-22', end: '2027-06-26' } as unknown as Period] }), WEEK, null);
    expect(story.headline).toBe(HEADLINES.period[0]);
    expect(story.sentences).toEqual([PROOF.period(SETTINGS.periods.labels.travel, 22, 26)]);
    expect(story.action).toBeNull();
  });

  it('l’action du sport couvre déjà le sommeil : la deuxième ne le redit pas', () => {
    const story = buildWeekStory(data(), WEEK, { covers: 'sleep' } as never);
    expect(story.action).toBeNull();
  });

  it('les textes suivent la charte', () => {
    const texts = [
      ...Object.values(HEADLINES).flat(),
      PROOF.period('Voyage', 11, 15),
      PROOF.thin(2),
      PROOF.load(35),
      PROOF.recoveryEnd(48, 63, 1),
      PROOF.sessionsWithLong(3, 70, 6),
      REMARK.shortNights(15),
      REMARK.sameEvenings(3, [2, 3]),
      REMARK.sameEvenings(4, [2]),
      REMARK.weekend(75),
      REMARK.notRecovered(4, false, 12),
      REMARK.lightMeal('first'),
      REMARK.sleepUp(25),
      REMARK.keptEndurance,
      REMARK.proteinRestDays,
      REMARK.bestZone2,
      SECOND_ACTION.sameEvenings([2, 3]),
      SECOND_ACTION.weekend(720),
      SECOND_ACTION.earlier(645),
      SECOND_ACTION.mealProtein('first'),
    ];
    for (const text of texts as string[]) expect([text, textProblems(text)]).toEqual([text, []]);
    expect(REMARK.sameEvenings(3, [2, 3])).toBe('C’est la troisième semaine que tes nuits du mardi et du mercredi sont les plus courtes.');
    expect(SECOND_ACTION.weekend(720)).toBe('Samedi, couche-toi *au plus tard à minuit*.');
  });
});
