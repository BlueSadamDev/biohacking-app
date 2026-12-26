import { activity, reviewData, weekly } from './__fixtures__/reviews';
import { set } from './__fixtures__/strength';
import { activityProgress, generalFitness } from './activityProgress';
import { night } from './__fixtures__/nights';
import { progressRow } from './texts/sportReview';

const APRIL = { from: '2027-04-01', to: '2027-04-30' };
const MAY = { from: '2027-05-01', to: '2027-05-31' };
const run = (date: string, minutes: number, km: number, bpm: number) => activity(date, minutes, { type: 56, km, bpm });
const line = (data: ReturnType<typeof reviewData>, key: string, now = MAY, before = APRIL) => activityProgress(data, now, before).find((l) => l.key === key);

describe('niveau en force', () => {
  const lift = (now: number, before = 100) =>
    reviewData({ strength: [set('2027-04-05', 'squat', before, 1), set('2027-04-12', 'squat', before - 5, 1), set('2027-05-03', 'squat', now - 5, 1), set('2027-05-10', 'squat', now, 1)] });
  it('progresse à partir de 2,5 %, baisse à partir de 3 %, stable entre les deux', () => {
    expect(line(lift(102.5), 'squat')).toMatchObject({ verdict: 'up', before: 100, after: 102.5 });
    expect(line(lift(102), 'squat')).toMatchObject({ verdict: 'stable' });
    expect(line(lift(98), 'squat')).toMatchObject({ verdict: 'stable' });
    expect(line(lift(97), 'squat')).toMatchObject({ verdict: 'down' });
  });
  it('demande deux séances notées par période', () => {
    const data = reviewData({ strength: [set('2027-04-05', 'squat', 100, 1), set('2027-04-12', 'squat', 100, 1), set('2027-05-10', 'squat', 120, 1)] });
    const l = line(data, 'squat')!;
    expect(l).toMatchObject({ verdict: 'insufficient', before: null, after: null });
    expect(progressRow(l).detail).toBe('Il manque 1 séance notée');
  });
});

describe('niveau en course', () => {
  const april = [run('2027-04-05', 60, 10, 140), run('2027-04-12', 60, 10, 140), run('2027-04-19', 60, 10, 140)];
  it('compare les allures à la même fréquence cardiaque', () => {
    const same = reviewData({ sessions: [...april, run('2027-05-03', 60, 10.4, 140), run('2027-05-10', 60, 10.4, 140), run('2027-05-17', 60, 10.4, 140)] });
    expect(line(same, 'run')).toMatchObject({ verdict: 'up', before: 360 });
    // Plus vite, mais à une fréquence cardiaque plus haute dans la même proportion au-dessus du repos (55) : rien de changé.
    const harder = reviewData({ sessions: [...april, ...['03', '10', '17'].map((d) => run(`2027-05-${d}`, 60, (10 * 90) / 85, 145))] });
    expect(line(harder, 'run')).toMatchObject({ verdict: 'stable' });
  });
  it('écarte les sorties intenses, courtes, en côte ou à une autre fréquence cardiaque', () => {
    const others = [
      activity('2027-05-03', 60, { type: 56, km: 14, bpm: 140, zones: [0, 30, 0, 30, 0] }),
      run('2027-05-05', 20, 5, 140),
      activity('2027-05-07', 60, { type: 56, km: 10, climbM: 200, bpm: 140 }),
      run('2027-05-10', 60, 12, 160),
    ];
    expect(line(reviewData({ sessions: [...april, ...others] }), 'run')).toMatchObject({ verdict: 'insufficient', missing: { now: 3, before: 0 } });
  });
  it('dit quoi importer quand la montre manque', () => {
    const data = reviewData({ sessions: [activity('2027-05-03', 60, { type: 56 })] });
    expect(progressRow(line(data, 'run')!)).toMatchObject({ label: 'Pas assez de données', detail: 'Il manque 3 sorties faciles importées de la montre' });
  });
  it('reste à confirmer quand une seule des deux périodes est en été', () => {
    const june = { from: '2027-06-01', to: '2027-06-30' };
    const sessions = [...['03', '10', '17'].map((d) => run(`2027-05-${d}`, 60, 10, 140)), ...['03', '10', '17'].map((d) => run(`2027-06-${d}`, 60, 9, 140))];
    const l = line(reviewData({ sessions }), 'run', june, MAY)!;
    expect(l).toMatchObject({ verdict: 'down', toConfirm: true });
    expect(progressRow(l).detail).toContain('À confirmer');
  });
});

describe('marche et randonnée', () => {
  const hike = (date: string, climbM: number, packKg = 0) => activity(date, 120, { type: 37, climbM, packKg, bpm: 130 });
  it('compare la montée par heure avec un sac proche', () => {
    const april = ['05', '12', '19'].map((d) => hike(`2027-04-${d}`, 600));
    const may = ['03', '10', '17'].map((d) => hike(`2027-05-${d}`, 640));
    expect(line(reviewData({ sessions: [...april, ...may] }), 'climb')).toMatchObject({ verdict: 'up', before: 300, after: 320 });
    const heavy = ['03', '10', '17'].map((d) => hike(`2027-05-${d}`, 400, 12));
    expect(line(reviewData({ sessions: [...april, ...april.map((s) => ({ ...s, id: s.id + 'b' })), ...heavy] }), 'climb')).toMatchObject({ verdict: 'insufficient' });
  });
  it('en ville, sans montée, ne donne que la pratique', () => {
    const data = reviewData({ sessions: [activity('2027-05-03', 60, { type: 79 })] });
    expect(activityProgress(data, MAY, APRIL)).toEqual([expect.objectContaining({ key: 'walk', measure: 'practice', verdict: 'more' })]);
  });
});

describe('pratique', () => {
  it('n’est jamais appelée un progrès, et exclut les jours de période', () => {
    const ride = (d: string) => activity(d, 60, { type: 8 });
    const sessions = [...weekly('2027-04-05', 3, [0], ride), ...weekly('2027-05-03', 4, [0, 2, 4], ride)];
    const l = line(reviewData({ sessions }), 'ride')!;
    expect(l.verdict).toBe('more');
    expect(progressRow(l)).toMatchObject({ label: 'Plus de pratique', tone: 'neutral' });
    const ill = reviewData({ sessions: [...weekly('2027-04-05', 3, [0], ride), ride('2027-05-20'), ride('2027-05-27')], periods: [{ id: 'p', type: 'ill' as never, start: '2027-05-01', end: '2027-05-17' }] });
    // 2 h en 14 jours comptés, contre 3 h en 30 jours : la pratique n'a pas baissé.
    expect(line(ill, 'ride')!.verdict).not.toBe('less');
  });
});

it('forme générale : FC au repos et HRV d’une période à l’autre', () => {
  const nights = [...Array(20)].flatMap((_, i) => {
    const d = String(i + 1).padStart(2, '0');
    return [night(`2027-04-${d}`, { restingHr: 58, hrvMs: 50 }), night(`2027-05-${d}`, { restingHr: 54, hrvMs: 50 })];
  });
  expect(generalFitness(reviewData({ nights }), MAY, APRIL)).toEqual({ restingHr: 'down', hrv: 'stable' });
});
