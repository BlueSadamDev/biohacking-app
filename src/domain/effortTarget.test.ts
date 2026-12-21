// Cible d'effort du jour (lot 5e, F11 point 4, fiche L17). Données FICTIVES.

import { session, steadyHr } from './__fixtures__/exercises';
import { at, night } from './__fixtures__/nights';
import { addDays } from './dates';
import { bandFactors, buildEffortTarget, loadCap, moderateLoadPerMinute, scoreBand } from './effortTarget';
import { loadRatio, type LoadInputs } from './load';
import type { Period } from './periods';
import type { MorningRecap } from './recap';
import { SETTINGS } from './settings';

// FC repos 60, FC max 180, FC 120 → FCr = 0,5 ; 60 min par jour → 60 × 0,5 × 0,64 × e^0,96 ≈ 50,14 par jour.
const DAILY = 60 * 0.5 * 0.64 * Math.exp(1.92 * 0.5);
const TODAY = '2026-02-11';

const nights = Array.from({ length: 40 }, (_, i) => night(addDays('2026-01-05', i), { restingHr: 60 }));
// Une séance par jour du 15 janvier au 10 février (veille de TODAY) : charge constante.
const sessions = Array.from({ length: 27 }, (_, i) => session(`s${i}`, at(2026, 1, 15 + i, 18), 60));
const samples = sessions.flatMap((s) => steadyHr(s.start, 60, 120));
const base: LoadInputs = {
  sessions,
  samples,
  nights,
  hrMax: 180,
  coefficient: 1.92,
  historyStart: '2026-01-15',
  today: TODAY,
};

type RecapPart = Pick<MorningRecap, 'recovery' | 'calibration' | 'period'>;
function recap(score: number | null, opts: { nights?: number; period?: Period | null } = {}): RecapPart {
  const n = opts.nights ?? 28;
  return {
    recovery: { score, components: [], missing: [], noNight: score === null },
    calibration: { nights: n, required: 28, done: n >= 28, label: '' },
    period: opts.period ?? null,
  };
}

/** Séance du jour : `minutes` minutes à FCr 0,5. */
function withToday(minutes: number): LoadInputs {
  const s = session('today', at(2026, 2, 11, 7), minutes);
  return { ...base, sessions: [...sessions, s], samples: [...samples, ...steadyHr(s.start, minutes, 120)] };
}

describe('tranches du score de récupération', () => {
  it('mêmes seuils que l’anneau : 67 ou plus haute, 34 à 66 moyenne, 33 ou moins basse', () => {
    expect(scoreBand(67)).toBe('high');
    expect(scoreBand(66)).toBe('mid');
    expect(scoreBand(34)).toBe('mid');
    expect(scoreBand(33)).toBe('low');
  });

  it('coefficients des réglages (docs/PREUVES.md §4)', () => {
    expect(bandFactors('high')).toEqual([1.0, 1.5]);
    expect(bandFactors('mid')).toEqual([0.6, 1.0]);
    expect(bandFactors('low')).toEqual([0, 0.5]);
  });
});

describe('plafond', () => {
  it('la charge du plafond porte exactement la semaine à 1,3 fois la charge habituelle', () => {
    const daily = new Map<string, number>();
    for (let i = 0; i < 40; i++) daily.set(addDays('2026-01-01', i), i >= 34 ? 120 : 50);
    const yesterday = '2026-02-09';
    const prev = loadRatio(daily, yesterday, SETTINGS, '2026-01-01');
    const cap = loadCap(prev.acute, prev.chronic);
    daily.set('2026-02-10', cap);
    expect(loadRatio(daily, '2026-02-10', SETTINGS, '2026-01-01').ratio).toBeCloseTo(SETTINGS.effortTarget.maxRatio, 9);
  });

  it('semaine déjà trop chargée : plafond à 0, jamais négatif', () => {
    expect(loadCap(200, 50)).toBe(0);
  });
});

describe('cible du jour', () => {
  it('score 80, charge régulière : base × 1,0 à 1,5, arrondie à 5, sans plafond', () => {
    const t = buildEffortTarget(base, recap(80));
    expect(t).toMatchObject({ state: 'ok', band: 'high', low: 50, high: 75, done: 0, progress: 'none', capped: false });
    if (t.state === 'ok') expect(t.detail.base).toBeCloseTo(DAILY, 6);
  });

  it('score 55 : base × 0,6 à 1,0', () => {
    expect(buildEffortTarget(base, recap(55))).toMatchObject({ state: 'ok', band: 'mid', low: 30, high: 50 });
  });

  it('score 30 : de 0 à base × 0,5', () => {
    expect(buildEffortTarget(base, recap(30))).toMatchObject({ state: 'ok', band: 'low', low: 0, high: 25 });
  });

  it('équivalent en minutes d’effort modéré (60 % de la réserve), arrondi à 5', () => {
    const perMinute = 0.6 * 0.64 * Math.exp(1.92 * 0.6);
    expect(moderateLoadPerMinute(1.92)).toBeCloseTo(perMinute, 9);
    const t = buildEffortTarget(base, recap(80));
    // 50,1 / 1,215 ≈ 41 → 40 ; 75,2 / 1,215 ≈ 62 → 60.
    expect(t).toMatchObject({ minutesLow: 40, minutesHigh: 60 });
  });

  it('les séances du jour avancent « déjà fait » sans changer la fourchette', () => {
    const before = buildEffortTarget(base, recap(80));
    const after = buildEffortTarget(withToday(40), recap(80));
    expect(after).toMatchObject({ low: 50, high: 75, done: 35, progress: 'below' });
    if (before.state === 'ok' && after.state === 'ok') expect(after.detail.base).toBe(before.detail.base);
  });

  it('dans la fourchette, puis au-dessus', () => {
    expect(buildEffortTarget(withToday(70), recap(80))).toMatchObject({ done: 60, progress: 'within' });
    expect(buildEffortTarget(withToday(120), recap(80))).toMatchObject({ done: 100, progress: 'above' });
  });

  it('dernière semaine très chargée : le plafond coupe la fourchette', () => {
    // 3 h par jour les 4 derniers jours : la charge de la semaine monte bien plus vite que l'habituelle.
    const heavy = Array.from({ length: 4 }, (_, i) => session(`h${i}`, at(2026, 2, 7 + i, 8), 180));
    const input = { ...base, sessions: [...sessions, ...heavy], samples: [...samples, ...heavy.flatMap((s) => steadyHr(s.start, 180, 120))] };
    const t = buildEffortTarget(input, recap(80));
    expect(t).toMatchObject({ state: 'ok', capped: true });
    if (t.state === 'ok') {
      expect(t.detail.rawHigh).toBeCloseTo(t.detail.cap, 9);
      expect(t.detail.rawHigh).toBeLessThan(t.detail.base * 1.5);
      expect(t.low).toBeLessThanOrEqual(t.high);
    }
  });

  it('charge combinée du lot 5d : la base suit la charge combinée', () => {
    const perceived = new Map(sessions.map((s) => [s.id, 100]));
    const t = buildEffortTarget({ ...base, effort: { perceived, factor: 1 } }, recap(80));
    if (t.state !== 'ok') throw new Error('cible attendue');
    expect(t.detail.base).toBeCloseTo(100, 6);
    expect(t).toMatchObject({ low: 100, high: 150 });
  });

  it('jauge : haut de la fourchette × 1,25, au moins le déjà fait, arrondi à 10', () => {
    expect(buildEffortTarget(base, recap(80))).toMatchObject({ gaugeMax: 100 });
    expect(buildEffortTarget(withToday(150), recap(80))).toMatchObject({ gaugeMax: 130 });
  });
});

describe('pas de cible', () => {
  it('période en cours : la période remplace la cible', () => {
    const period: Period = { id: 'p1', type: 'sick', start: '2026-02-10', end: null };
    expect(buildEffortTarget(base, recap(80, { period }))).toEqual({ state: 'period', type: 'sick' });
  });

  it('profil incomplet', () => {
    expect(buildEffortTarget({ ...base, coefficient: null }, recap(80))).toEqual({ state: 'profile-missing', missing: ['sex'] });
  });

  it('calibration des normes : n / 28 nuits', () => {
    expect(buildEffortTarget(base, recap(80, { nights: 12 }))).toEqual({ state: 'calibrating', days: 12, required: 28 });
  });

  it('calibration de la charge : n / 28 jours (le compteur le moins avancé)', () => {
    expect(buildEffortTarget({ ...base, historyStart: '2026-02-01' }, recap(80))).toEqual({ state: 'calibrating', days: 11, required: 28 });
    expect(buildEffortTarget({ ...base, historyStart: '2026-02-01' }, recap(80, { nights: 5 }))).toEqual({
      state: 'calibrating',
      days: 5,
      required: 28,
    });
  });

  it('charge pas assez mesurée : aucune séance avec fréquence cardiaque', () => {
    expect(buildEffortTarget({ ...base, sessions: [], samples: [] }, recap(80))).toEqual({ state: 'not-measured' });
  });

  it('charge non fiable (trop de minutes sans fréquence cardiaque)', () => {
    const t = buildEffortTarget({ ...base, samples: samples.filter((s) => s.time >= at(2026, 2, 5)) }, recap(80));
    expect(t).toEqual({ state: 'not-measured' });
  });

  it('pas de score ce matin : pas de cible', () => {
    expect(buildEffortTarget(base, recap(null))).toEqual({ state: 'no-score' });
  });
});
