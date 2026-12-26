// Séances de la montre : types importés, réunion avec le bracelet, charge de secours. Données fictives.

import { correctionToSave, correctSessions, missesElevation } from './activityCorrection';
import type { FitSession } from './fit';
import { sessionLoads, type ExerciseSession } from './load';
import type { NightValue } from './nightly';
import { totalsRows, totalsText } from './texts/suunto';
import { climbPerHour, joinWatchSessions, paceSecondsPerKm, toWatchSession, type WatchSession } from './watchSessions';

const MIN = 60_000;
const T0 = new Date(2026, 1, 28, 9).getTime();
const bracelet = (id: string, from: number, to: number, exerciseType = 0): ExerciseSession => ({
  id,
  start: T0 + from * MIN,
  end: T0 + to * MIN,
  exerciseType,
  origin: 'bracelet',
});
const watch = (from: number, to: number, extra: Partial<WatchSession> = {}): WatchSession => ({
  id: `w${from}`,
  start: T0 + from * MIN,
  end: T0 + to * MIN,
  type: 37,
  distanceM: 9000,
  elevationM: 450,
  avgHr: 120,
  packKg: null,
  separate: false,
  ...extra,
});
const fit = (sport: number, subSport: number | null = null): FitSession => ({ sport, subSport, start: T0, end: T0 + MIN, distanceM: null, elevationM: null, avgHr: null });
const span = (s: ExerciseSession) => [s.id, (s.start - T0) / MIN, (s.end - T0) / MIN, s.exerciseType];

describe('types importés', () => {
  it('course, tapis, marche, randonnée, alpinisme ; type inconnu gardé vide ; vélo refusé', () => {
    expect([fit(1), fit(1, 1), fit(11), fit(17), fit(16), fit(0)].map((f) => toWatchSession(f)?.type)).toEqual([56, 57, 79, 37, 37, null]);
    expect(toWatchSession(fit(2))).toBeNull();
  });

  it('le même départ donne le même identifiant', () => {
    expect(toWatchSession(fit(1))?.id).toBe(toWatchSession(fit(1))?.id);
  });
});

describe('réunion avec le bracelet', () => {
  it('une seule séance : identifiant du bracelet, type et totaux de la montre', () => {
    const [s, ...rest] = joinWatchSessions([bracelet('b', 0, 130)], [watch(5, 135)]);
    expect(rest).toEqual([]);
    expect(span(s)).toEqual(['b', 0, 135, 37]);
    expect(s.watch).toMatchObject({ ids: ['w5'], distanceM: 9000, elevationM: 450 });
  });

  it('pas de réunion à la moitié ou moins ; la montre compte alors seule', () => {
    expect(joinWatchSessions([bracelet('b', 0, 60)], [watch(30, 90)]).map(span)).toEqual([['b', 0, 60, 0], ['w30', 30, 90, 37]]);
    expect(joinWatchSessions([bracelet('b', 0, 60)], [watch(29, 89)])).toHaveLength(1);
  });

  it('sortie coupée en morceaux, par le bracelet ou par la montre : une seule séance', () => {
    expect(joinWatchSessions([bracelet('a', 0, 40), bracelet('b', 60, 150)], [watch(0, 150)]).map(span)).toEqual([['b', 0, 150, 37]]);
    const [s] = joinWatchSessions([bracelet('b', 0, 150)], [watch(0, 60, { elevationM: 100 }), watch(70, 150, { elevationM: 200 })]);
    expect([s.watch?.distanceM, s.watch?.elevationM]).toEqual([18000, 300]);
  });

  it('un total incomplet reste inconnu', () => {
    const [s] = joinWatchSessions([bracelet('b', 0, 150)], [watch(0, 60, { elevationM: null }), watch(70, 150)]);
    expect(s.watch?.elevationM).toBeNull();
  });

  it('« Séparer les deux » : les deux restent, telles quelles', () => {
    expect(joinWatchSessions([bracelet('b', 0, 60)], [watch(0, 60, { separate: true })]).map((s) => s.exerciseType)).toEqual([0, 37]);
  });

  it('type non précisé par la montre : celui du bracelet reste', () => {
    expect(joinWatchSessions([bracelet('b', 0, 60, 79)], [watch(0, 60, { type: null })])[0].exerciseType).toBe(79);
  });
});

describe('priorité et corrections', () => {
  const joined = joinWatchSessions([bracelet('b', 0, 60)], [watch(0, 60)]);
  const rule = { fromType: 0, toType: 1001, sinceMs: T0 };

  it('ma correction, puis la montre, puis la règle', () => {
    const mine = new Map([['b', { sessionId: 'b', fromType: 0, type: 56, elevationM: 500, packKg: null }]]);
    expect(correctSessions(joined, new Map(), [rule])[0]).toMatchObject({ exerciseType: 37, elevationM: 450 });
    expect(correctSessions(joined, mine, [rule])[0]).toMatchObject({ exerciseType: 56, originalType: 37, elevationM: 500 });
  });

  it('les totaux de la montre ne sont pas recopiés dans ma correction', () => {
    expect(correctionToSave(joined[0], 37, { elevationM: 450, packKg: null }, [rule])).toBeNull();
    expect(correctionToSave(joined[0], 37, { elevationM: 480, packKg: null }, [])?.elevationM).toBe(480);
  });

  it('montée manquante : randonnée sans montre ni saisie seulement', () => {
    expect(missesElevation(bracelet('b', 0, 60, 37))).toBe(true);
    expect(missesElevation(bracelet('b', 0, 60, 56))).toBe(false);
    expect(missesElevation(correctSessions(joined, new Map(), [])[0])).toBe(false);
  });
});

describe('charge', () => {
  const nights = Array.from({ length: 28 }, (_, i) => ({ date: `2026-02-${String(i + 1).padStart(2, '0')}`, restingHr: 50 }) as NightValue);
  const samples = Array.from({ length: 61 }, (_, i) => ({ time: T0 + i * MIN, value: 140, origin: 'bracelet' }));
  const load = (s: ExerciseSession[], p: typeof samples) => sessionLoads(s, p, nights, 190, 1.92)[0];

  it('le bracelet garde la charge : inchangée après l’import, même si la montre dit autre chose', () => {
    const alone = [bracelet('b', 0, 60)];
    const together = joinWatchSessions(alone, [watch(0, 60, { avgHr: 100 })]);
    expect(load(together, samples).trimp).toBeCloseTo(load(alone, samples).trimp as number, 6);
    expect(load(together, samples).fromWatch).toBeUndefined();
  });

  it('sans mesure du bracelet, la moyenne de la montre sert de secours', () => {
    const measured = load([bracelet('b', 0, 60)], samples).trimp as number;
    const backup = load(joinWatchSessions([], [watch(0, 60, { avgHr: 140 })]), []);
    expect(backup.fromWatch).toBe(true);
    expect(backup.trimp).toBeCloseTo(measured, 6);
    expect(load(joinWatchSessions([], [watch(0, 60, { avgHr: null })]), []).trimp).toBeNull();
  });
});

describe('affichage', () => {
  it('allure pour la course, vitesse de montée pour la randonnée', () => {
    const run = watch(0, 55, { type: 56, distanceM: 10_000 });
    expect(paceSecondsPerKm(run)).toBe(330);
    expect(totalsRows(run).map((r) => r.value)).toContain('5 min 30 par km');
    const hike = watch(0, 135, { distanceM: 9400 });
    expect(climbPerHour(hike)).toBe(200);
    expect(totalsRows(hike).map((r) => r.value)).toContain('200 m par heure');
    expect(totalsText(hike)).toBe('9,4 km, 450 m de montée');
  });
});
