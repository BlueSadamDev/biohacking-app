// Chaîne complète des bilans sportifs (lot 8) sur une vraie base SQLite en mémoire (données FICTIVES) : lecture,
// rédaction, enregistrement, relecture, mise à jour et vérification des actions le mois suivant.

import { loadSportReview, loadSportReviews, loadTrackedActions, loadUnreadSportReviews, markSportReviewRead } from './sportReview';
import { loadProgramSynthesis, loadSportWeek, updateSportReview, writeDueSportReviews } from './sportReviewData';
import { loadLatestWeekReview, saveWeeklyReview } from './coachWeekly';
import { getDb } from './database';
import { startProgram } from './program';
import { buildPlan } from '@/domain/program';

jest.mock('expo-sqlite', () => {
  let sqlite: any = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    sqlite = require('node:sqlite');
  } catch {
    // Version de Node sans SQLite : tests sautés.
  }
  const base = sqlite ? new sqlite.DatabaseSync(':memory:') : null;
  const db = {
    execAsync: async (sql: string) => base.exec(sql),
    runAsync: async (sql: string, ...p: unknown[]) => base.prepare(sql).run(...p.flat()),
    getAllAsync: async (sql: string, ...p: unknown[]) => base.prepare(sql).all(...p.flat()),
    getFirstAsync: async (sql: string, ...p: unknown[]) => base.prepare(sql).get(...p.flat()) ?? null,
    withExclusiveTransactionAsync: async (task: (tx: unknown) => Promise<void>) => task(db),
  };
  return { openDatabaseAsync: async () => db, available: !!sqlite };
});

const available = (jest.requireMock('expo-sqlite') as { available: boolean }).available;
const maybe = available ? describe : describe.skip;
const HOUR = 3_600_000;
const at = (m: number, d: number, h: number) => new Date(2027, m - 1, d, h).getTime();

async function fill(): Promise<void> {
  const db = await getDb();
  const insert = async (table: string, row: Record<string, string | number | null>) => {
    const keys = Object.keys(row);
    await db.runAsync(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, ...Object.values(row));
  };
  // Nuits de 8 h du 1er avril au 30 juin, musculation le lundi et le jeudi.
  for (let i = 0; i < 91; i++) {
    const end = new Date(2027, 3, 1 + i, 7);
    await insert('hc_sleep', { id: `n${i}`, start_ms: end.getTime() - 8 * HOUR, end_ms: end.getTime(), stages_json: '[]', origin: 'fictif' });
    const day = end.getDay();
    if (day === 1 || day === 4) {
      const start = end.getTime() + 11 * HOUR;
      await insert('hc_exercise', { id: `s${i}`, start_ms: start, end_ms: start + HOUR, exercise_type: 70, origin: 'fictif' });
    }
  }
}

maybe('bilans sportifs, de la base à l’écran', () => {
  /** Horloge fixée : le test ne dépend pas du jour où il est lancé. */
  const setNow = (now: Date) => {
    jest.useFakeTimers({ now, doNotFake: ['setTimeout', 'setImmediate', 'setInterval', 'clearTimeout', 'clearInterval', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance', 'hrtime'] });
    return now;
  };
  beforeAll(async () => {
    setNow(new Date(at(6, 1, 9)));
    await fill();
  });
  afterAll(() => jest.useRealTimers());

  it('rédige une seule fois ce qui est dû, et rien avant les premières données', async () => {
    let started = 0;
    const now = setNow(new Date(at(6, 1, 9)));
    await writeDueSportReviews(now, () => started++);
    await writeDueSportReviews(now, () => started++);
    expect(started).toBe(1);
    const reviews = await loadSportReviews();
    // Le trimestre de janvier à mars est avant les premières données.
    expect(reviews.map((r) => r.id)).toEqual(['month-2027-05-01']);
    expect(reviews[0].content.totals).toMatch(/^9 séances, 9 h\. En avril : 9 séances, 9 h\.$/);
  });

  it('un bilan lu quitte la carte, et sa mise à jour garde ses actions et leurs dates', async () => {
    const review = (await loadSportReview('month-2027-05-01'))!;
    const before = await loadTrackedActions();
    expect(before.length).toBeGreaterThan(0);
    expect(before.every((a) => a.start === '2027-06-01')).toBe(true);
    await markSportReviewRead(review.id);
    expect(await loadUnreadSportReviews()).toEqual([]);
    const updated = await updateSportReview(review, setNow(new Date(at(6, 5, 9))));
    expect(updated?.readMs).not.toBeNull();
    expect(await loadTrackedActions()).toEqual(before);
  });

  it('le mois suivant vérifie les actions, et le trimestre passe avant le mois', async () => {
    await writeDueSportReviews(setNow(new Date(at(7, 1, 9))), () => undefined);
    expect((await loadUnreadSportReviews()).map((r) => r.id)).toEqual(['quarter-2027-04-01', 'month-2027-06-01']);
    const checked = (await loadTrackedActions()).filter((a) => a.reviewId === 'month-2027-05-01');
    expect(checked.every((a) => a.outcome !== null && a.checkedBy === 'month-2027-06-01')).toBe(true);
    const june = (await loadSportReview('month-2027-06-01'))!;
    expect(june.content.previousActions).toHaveLength(checked.length);
  });

  it('partie « Sport » du dimanche : lue, enregistrée avec le bilan et relue', async () => {
    const sport = await loadSportWeek({ weekStart: '2027-06-21', weekEnd: '2027-06-27' }, setNow(new Date(at(7, 1, 9))));
    expect(sport).toMatchObject({ totals: '*2 séances, 2 h*, proche de tes 4 semaines d’avant (2 h par semaine).' });
    expect(sport?.action).toBeTruthy();
    const review = { weekStart: '2027-06-21', weekEnd: '2027-06-27', synthesis: 'x', actions: [sport!.action!], worked: [], stuck: [], facts: [], source: 'app' as const, createdMs: 1, kind: 'week' as const };
    await saveWeeklyReview({ ...review, sport });
    expect(await loadLatestWeekReview()).toEqual({ ...review, sport });
    // Bilan d'avant le lot 8 : sans partie « Sport ».
    await saveWeeklyReview(review);
    expect((await loadLatestWeekReview())?.sport).toBeNull();
  });

  it('le dimanche suivant, les actions de la semaine d’avant sont vérifiées', async () => {
    const first = (await loadSportWeek({ weekStart: '2027-06-14', weekEnd: '2027-06-20' }, setNow(new Date(at(6, 20, 21)))))!;
    expect(first.previous).toBeUndefined();
    await saveWeeklyReview({ weekStart: '2027-06-14', weekEnd: '2027-06-20', synthesis: 'x', actions: [], worked: [], stuck: [], facts: [], source: 'app', createdMs: 2, kind: 'week', sport: { ...first, follow: { sport: first.follow!.sport, rest: 'sleep' } } });
    const next = (await loadSportWeek({ weekStart: '2027-06-21', weekEnd: '2027-06-27' }, setNow(new Date(at(6, 27, 21)))))!;
    expect(next.previous?.map((r) => r.title)).toContain('Sommeil');
    expect(next.previous).toHaveLength(2);
  });

  it('onglet Programme : rien sans programme en cours', async () => {
    expect(await loadProgramSynthesis(setNow(new Date(at(7, 1, 9))))).toBeNull();
  });

  it('onglet Programme : la semaine finie d’un programme fictif, rien avant la première semaine finie', async () => {
    const answers = {
      name: 'Sommet fictif', date: '2027-10-01', altitudeM: 4000, days: 2, climbM: 1000, hours: 5, weekdays: [1, 4, 6], longDay: 6,
      kept: [], unavailable: [], pain: 'none' as const, medicalOk: true, guide: 'yes' as const, longestMinutes: 240, altitudeExperience: 'several' as const,
      gear: true, climbPlaces: ['stairs' as const], relief: 'some' as const, packKg: 8,
    };
    const plan = buildPlan(answers, { weeklyMinutes: 200, longestWalk: 120, types: [] }, '2027-06-14')!;
    await startProgram(answers, plan, at(6, 14, 8));
    // Mercredi de la première semaine : rien à résumer.
    expect(await loadProgramSynthesis(setNow(new Date(at(6, 16, 9))))).toBeNull();
    const loaded = (await loadProgramSynthesis(setNow(new Date(at(6, 23, 9)))))!;
    expect(loaded).toMatchObject({ week: 1, of: plan.weeks.length });
    expect(loaded.synthesis.headline).toMatch(/^\*\d séances? sur \d\*\./);
    expect(loaded.synthesis.figures.length).toBeGreaterThan(0);
  });
});
