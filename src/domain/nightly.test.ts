import { at, NIGHT, ORIGIN, samples, sleep } from './__fixtures__/nights';
import { asleepMinutes, computeNights, mainSleepByNight, nightDateOf, nightSleeps, percentile, withoutOutliers } from './nightly';
import { SETTINGS } from './settings';

const empty = { hrv: [], restingHr: [], heartRate: [] };

describe('rattachement d’un sommeil à une nuit', () => {
  it('un réveil le matin compte pour le jour même', () => {
    expect(nightDateOf(at(2026, 1, 10, 7))).toBe('2026-01-10');
  });
  it('un sommeil terminé avant minuit compte pour le lendemain', () => {
    expect(nightDateOf(at(2026, 1, 9, 23, 30))).toBe('2026-01-10');
  });
  it('une sieste l’après-midi est ignorée', () => {
    expect(nightDateOf(at(2026, 1, 10, 15))).toBeNull();
  });
  it('passe correctement d’un mois à l’autre', () => {
    expect(nightDateOf(at(2026, 1, 31, 22))).toBe('2026-02-01');
  });
});

describe('sommeil principal', () => {
  it('garde la séance la plus longue de la nuit', () => {
    const court = sleep('court', at(2026, 1, 10, 5), at(2026, 1, 10, 7));
    const map = mainSleepByNight([court, NIGHT]);
    expect(map.get('2026-01-10')?.id).toBe('nuit-10');
    expect(map.size).toBe(1);
  });
  it('ignore une séance de durée nulle ou négative', () => {
    const bad = sleep('bad', at(2026, 1, 10, 7), at(2026, 1, 10, 7));
    expect(mainSleepByNight([bad]).size).toBe(0);
  });
});

describe('durée dormie', () => {
  it('retire les phases d’éveil', () => {
    const s = sleep('n', at(2026, 1, 9, 23), at(2026, 1, 10, 7), [
      { start: at(2026, 1, 9, 23), end: at(2026, 1, 10, 3), stage: 4 },
      { start: at(2026, 1, 10, 3), end: at(2026, 1, 10, 3, 30), stage: 1 },
      { start: at(2026, 1, 10, 3, 30), end: at(2026, 1, 10, 7), stage: 5 },
    ]);
    expect(asleepMinutes(s)).toBe(8 * 60 - 30);
  });
  it('sans phases, prend la durée totale', () => {
    expect(asleepMinutes(NIGHT)).toBe(8 * 60);
  });
});

describe('HRV de la nuit', () => {
  it('moyenne de ln(rMSSD) des seules mesures pendant le sommeil', () => {
    const hrv = samples(
      [at(2026, 1, 10, 1), at(2026, 1, 10, 4), at(2026, 1, 10, 12)],
      [40, 90, 200], // la mesure de midi est hors sommeil
    );
    const [night] = computeNights({ ...empty, sleeps: [NIGHT], hrv });
    expect(night.lnRmssd).toBeCloseTo((Math.log(40) + Math.log(90)) / 2, 10);
    expect(night.hrvMs).toBeCloseTo(60, 10); // moyenne géométrique de 40 et 90
    expect(night.hrvSampleCount).toBe(2);
  });
  it('non calculable sans mesure pendant le sommeil', () => {
    const [night] = computeNights({ ...empty, sleeps: [NIGHT] });
    expect(night.lnRmssd).toBeNull();
    expect(night.hrvMs).toBeNull();
  });
  it('pas de nuit du tout sans sommeil enregistré', () => {
    const hrv = samples([at(2026, 1, 10, 1)], [50]);
    expect(computeNights({ ...empty, sleeps: [], hrv })).toEqual([]);
  });
});

describe('FC au repos de la nuit', () => {
  const times = [1, 2, 3, 4, 5, 6].map((h) => at(2026, 1, 10, h));

  it('10e centile des mesures pendant le sommeil (lot 5b)', () => {
    const restingHr = samples(times, [60, 50, 52, 54, 56, 58]);
    const [night] = computeNights({ ...empty, sleeps: [NIGHT], restingHr });
    expect(SETTINGS.night.restingHrPercentile).toBe(0.1);
    expect(night.restingHr).toBeCloseTo(51, 10); // entre 50 et 52, à 10 % de l'étendue triée
    expect(night.restingHrSource).toBe('resting');
  });
  it('avec une seule mesure, la FC au repos est cette mesure', () => {
    const restingHr = samples(times.slice(0, 1), [53]);
    const [night] = computeNights({ ...empty, sleeps: [NIGHT], restingHr });
    expect(night.restingHr).toBe(53);
  });
  it('se replie sur la FC continue s’il n’y a pas de mesure « FC au repos », mesure aberrante écartée', () => {
    const heartRate = samples(times, [70, 48, 49, 50, 51, 52]);
    const [night] = computeNights({ ...empty, sleeps: [NIGHT], heartRate });
    expect(night.restingHr).toBeCloseTo(48.4, 10); // 70 est écarté (aberrant)
    expect(night.restingHrSource).toBe('heart_rate');
    expect(night.discardedRestingHr).toBe(1);
  });
  it('non calculable sans aucune mesure pendant le sommeil', () => {
    const restingHr = [{ time: at(2026, 1, 10, 15), value: 55, origin: ORIGIN }];
    const [night] = computeNights({ ...empty, sleeps: [NIGHT], restingHr });
    expect(night.restingHr).toBeNull();
    expect(night.restingHrSource).toBeNull();
  });
});

describe('mesures de la nuit trouvées par dichotomie (lot 5b)', () => {
  /** Ancienne méthode : parcours de toutes les mesures pour chaque nuit, dans l'ordre d'arrivée. */
  function naive(input: Parameters<typeof computeNights>[0]) {
    const inNight = (s: { start: number; end: number }, list: { time: number; value: number }[]) =>
      list.filter((x) => x.time >= s.start && x.time <= s.end).map((x) => x.value);
    return [...mainSleepByNight(input.sleeps)].map(([date, s]) => {
      const n = SETTINGS.night;
      const hrv = withoutOutliers(inNight(s, input.hrv), n.rmssdMin, n.rmssdMax).kept;
      const lowest = (v: number[]) => percentile(withoutOutliers(v, n.heartRateMin, n.heartRateMax).kept, n.restingHrPercentile);
      return {
        date,
        lnRmssd: hrv.length ? hrv.reduce((a, b) => a + Math.log(b), 0) / hrv.length : null,
        count: hrv.length,
        restingHr: lowest(inNight(s, input.restingHr)) ?? lowest(inNight(s, input.heartRate)),
      };
    });
  }

  it('donne les mêmes nuits que l’ancienne méthode sur 30 nuits fictives, mesures dans le désordre', () => {
    // Générateur pseudo-aléatoire à graine fixe (données inventées, reproductibles).
    let seed = 42;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    const sleeps = [];
    const hrv = [];
    const restingHr = [];
    const heartRate = [];
    for (let d = 1; d <= 30; d++) {
      const start = at(2026, 3, d, 23);
      const end = at(2026, 3, d + 1, 7);
      sleeps.push(sleep(`n${d}`, start, end));
      // Mesures toute la journée (pas seulement la nuit), dont des bornes exactes et des valeurs nulles.
      for (let t = at(2026, 3, d, 8); t <= end; t += 10 * 60_000) {
        hrv.push({ time: t, value: d % 7 === 0 ? 0 : 20 + rand() * 40, origin: ORIGIN });
        heartRate.push({ time: t, value: 45 + rand() * 30, origin: ORIGIN });
      }
      hrv.push({ time: start, value: 33, origin: ORIGIN }, { time: end, value: 35, origin: ORIGIN });
      if (d % 5 !== 0) restingHr.push({ time: at(2026, 3, d + 1, 4), value: 50 + rand() * 8, origin: ORIGIN });
    }
    const shuffle = <T,>(list: T[]) => [...list].sort(() => rand() - 0.5);
    const input = { sleeps, hrv: shuffle(hrv), restingHr: shuffle(restingHr), heartRate: shuffle(heartRate) };

    const fast = computeNights(input);
    const slow = naive(input);
    expect(fast).toHaveLength(30);
    fast.forEach((night, i) => {
      expect(night.date).toBe(slow[i].date);
      expect(night.hrvSampleCount).toBe(slow[i].count);
      if (slow[i].lnRmssd === null) expect(night.lnRmssd).toBeNull();
      else expect(night.lnRmssd).toBeCloseTo(slow[i].lnRmssd!, 10);
      expect(night.restingHr).toBeCloseTo(slow[i].restingHr!, 10);
    });
  });
});

describe('nuits coupées (lot 5b)', () => {
  const H = (d: number, h: number, m = 0) => at(2026, 1, d, h, m);

  it('deux parties à moins de 60 min forment une nuit : durée = somme des parties, mesures des deux parties', () => {
    const first = sleep('p1', H(9, 23), H(10, 3)); // 4 h
    const second = sleep('p2', H(10, 3, 40), H(10, 7)); // 3 h 20, réveil de 40 min entre les deux
    const hrv = samples([H(10, 1), H(10, 3, 20), H(10, 5)], [40, 200, 90]); // 3 h 20 : pendant l'éveil
    const [night] = computeNights({ ...empty, sleeps: [first, second], hrv });
    expect(night.parts).toBe(2);
    expect(night.sleepSessions).toBe(2);
    expect(night.asleepMinutes).toBe(4 * 60 + 200);
    expect(night.hrvSampleCount).toBe(2);
    expect(night.sleep.id).toBe('p1');
    expect(night.sleep.start).toBe(H(9, 23));
    expect(night.sleep.end).toBe(H(10, 7));
  });

  it('séparées d’une heure ou plus : deux sommeils, on garde le plus long', () => {
    const first = sleep('court', H(9, 22), H(9, 23)); // 1 h
    const second = sleep('long', H(10, 0, 30), H(10, 7));
    const [night] = computeNights({ ...empty, sleeps: [first, second] });
    expect(night.sleep.id).toBe('long');
    expect(night.parts).toBe(1);
    expect(night.asleepMinutes).toBe(390);
  });

  it('une nuit réécrite en double n’est comptée qu’une fois', () => {
    const a = sleep('ancienne', H(9, 23), H(10, 7));
    const b = sleep('réécrite', H(9, 23, 5), H(10, 7));
    const hrv = samples([H(10, 2)], [50]);
    const [night] = computeNights({ ...empty, sleeps: [a, b], hrv });
    expect(night.parts).toBe(1);
    expect(night.sleepSessions).toBe(2);
    expect(night.asleepMinutes).toBe(8 * 60);
    expect(night.hrvSampleCount).toBe(1);
  });
});

describe('mesures aberrantes (lot 5b)', () => {
  it('écarte d’abord les valeurs impossibles', () => {
    expect(withoutOutliers([3, 40, 350], 5, 300)).toEqual({ kept: [40], discarded: 2 });
  });
  it('écarte ensuite les mesures à plus de 3 écarts absolus médians, à partir de 5 mesures', () => {
    expect(withoutOutliers([50, 52, 48, 51, 49, 120], 5, 300)).toEqual({ kept: [50, 52, 48, 51, 49], discarded: 1 });
  });
  it('garde les mesures normalement dispersées (écart mis à l’échelle d’un écart-type)', () => {
    // Médiane 50, écart absolu médian 2 : limite 3 × 1,4826 × 2 ≈ 8,9. 58 est gardé, 60 écarté.
    expect(withoutOutliers([46, 48, 50, 52, 54, 58, 60, 50, 49], 5, 300)).toEqual({
      kept: [46, 48, 50, 52, 54, 58, 50, 49],
      discarded: 1,
    });
  });
  it('avec moins de 5 mesures, pas de filtre des écarts (trop peu pour juger)', () => {
    expect(withoutOutliers([50, 120], 5, 300)).toEqual({ kept: [50, 120], discarded: 0 });
  });
  it('mesures toutes identiques : rien d’écarté', () => {
    expect(withoutOutliers([50, 50, 50, 50, 50], 5, 300).discarded).toBe(0);
  });
  it('HRV de la nuit sans la mesure impossible', () => {
    const hrv = samples([at(2026, 1, 10, 1), at(2026, 1, 10, 2)], [40, 400]);
    const [night] = computeNights({ ...empty, sleeps: [NIGHT], hrv });
    expect(night.hrvMs).toBeCloseTo(40, 10);
    expect(night.discardedHrv).toBe(1);
  });
});

describe('nuit décalée (décembre 2026)', () => {
  // Retour de soirée : couché à 8 h 10, réveillé à 15 h 05, un peu plus de 5 h endormi.
  const awake = (start: number, end: number) => ({ start, end, stage: 1 });
  const evening = sleep('soiree', at(2026, 1, 10, 8, 10), at(2026, 1, 10, 15, 5), [
    { start: at(2026, 1, 10, 8, 10), end: at(2026, 1, 10, 9, 30), stage: 1 },
    { start: at(2026, 1, 10, 9, 30), end: at(2026, 1, 10, 15, 5), stage: 4 },
  ]);

  it('un sommeil d’au moins 5 h terminé l’après-midi devient la nuit du jour, marquée « décalée »', () => {
    const night = nightSleeps([evening]).get('2026-01-10');
    expect(night?.sleep.id).toBe('soiree');
    expect(night?.late).toBe(true);
    const [value] = computeNights({ sleeps: [evening], ...empty });
    expect(value.date).toBe('2026-01-10');
    expect(value.late).toBe(true);
    expect(Math.round(value.asleepMinutes)).toBe(5 * 60 + 35);
  });

  it('une sieste de 2 h l’après-midi reste ignorée', () => {
    const nap = sleep('sieste', at(2026, 1, 10, 13), at(2026, 1, 10, 15));
    expect(nightSleeps([nap]).size).toBe(0);
  });

  it('compte le temps endormi : 6 h 55 au lit mais moins de 5 h endormi n’est pas une nuit', () => {
    const restless = sleep('agite', at(2026, 1, 10, 8, 10), at(2026, 1, 10, 15, 5), [
      awake(at(2026, 1, 10, 8, 10), at(2026, 1, 10, 10, 15)),
      { start: at(2026, 1, 10, 10, 15), end: at(2026, 1, 10, 15, 5), stage: 4 },
    ]);
    expect(nightSleeps([restless]).size).toBe(0);
  });

  it('une vraie nuit dans la fenêtre habituelle garde la priorité sur un long sommeil d’après-midi', () => {
    const shortNight = sleep('nuit', at(2026, 1, 10, 1), at(2026, 1, 10, 6));
    const map = nightSleeps([shortNight, evening]);
    expect(map.get('2026-01-10')?.sleep.id).toBe('nuit');
    expect(map.get('2026-01-10')?.late).toBeUndefined();
  });

  it('le seuil vient des réglages', () => {
    const settings = { ...SETTINGS, night: { ...SETTINGS.night, lateSleepMinMinutes: 6 * 60 } } as unknown as typeof SETTINGS;
    expect(nightSleeps([evening], settings).size).toBe(0);
  });
});
