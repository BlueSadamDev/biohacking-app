// Lecteur de fichiers FIT : totaux d'une séance, valeurs absentes, fichiers abîmés. Fichiers fictifs.

import { fakeFit } from './__fixtures__/fit';
import { parseFit } from './fit';

const START = Date.UTC(2026, 1, 28, 8, 10);
const HIKE = { sport: 17, start: START, elapsedMs: 8_100_000, distanceCm: 940_000, ascentM: 450, avgHr: 121 };
const TOTALS = { sport: 17, subSport: null, start: START, end: START + 8_100_000, distanceM: 9400, elevationM: 450, avgHr: 121 };

describe('lecture', () => {
  it('lit les totaux et rien d’autre, même avec un parcours GPS dans le fichier', () => {
    expect(parseFit(fakeFit([HIKE]))).toEqual({ ok: true, sessions: [TOTALS] });
    expect(parseFit(fakeFit([HIKE], { gps: true }))).toEqual({ ok: true, sessions: [TOTALS] });
  });

  it('lit les deux ordres d’octets, et un fichier placé au milieu d’un tampon', () => {
    expect(parseFit(fakeFit([HIKE], { big: true, gps: true }))).toEqual({ ok: true, sessions: [TOTALS] });
    const file = fakeFit([HIKE]);
    const buffer = new Uint8Array(file.length + 9);
    buffer.set(file, 5);
    expect(parseFit(buffer.subarray(5, 5 + file.length))).toEqual({ ok: true, sessions: [TOTALS] });
  });

  it('laisse vides les valeurs absentes, sans les inventer ; une montée de 0 m reste 0', () => {
    const read = parseFit(fakeFit([{ start: START, elapsedMs: 60_000 }, { start: START, elapsedMs: 60_000, ascentM: 0 }]));
    expect(read.ok && read.sessions.map((s) => [s.distanceM, s.elevationM, s.avgHr])).toEqual([[null, null, null], [null, 0, null]]);
  });
});

describe('fichiers refusés', () => {
  it('pas un fichier FIT', () => {
    expect(parseFit(new Uint8Array())).toEqual({ ok: false, problem: 'not-fit' });
    expect(parseFit(new TextEncoder().encode('<?xml version="1.0"?><gpx></gpx>'))).toEqual({ ok: false, problem: 'not-fit' });
  });

  it('coupé, ou modifié d’un seul octet', () => {
    const file = fakeFit([HIKE]);
    expect(parseFit(file.slice(0, -10))).toEqual({ ok: false, problem: 'damaged' });
    const changed = file.slice();
    changed[changed.length - 5] ^= 1;
    expect(parseFit(changed)).toEqual({ ok: false, problem: 'damaged' });
  });

  it('sans séance, ou séance sans durée', () => {
    expect(parseFit(fakeFit([]))).toEqual({ ok: false, problem: 'no-session' });
    expect(parseFit(fakeFit([{ sport: 1, start: START }]))).toEqual({ ok: false, problem: 'no-session' });
  });
});
