// Note d'effort de chaque séance (lot 5d, étape 2) : données fictives.

import type { ExerciseSession } from './load';
import { SETTINGS } from './settings';
import {
  afterQuietHours,
  effortNotificationTime,
  isValidEffort,
  perceivedLoad,
  sessionMinutes,
  sessionsToRate,
} from './sessionEffort';

const MIN = 60_000;
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const RUN = 56; // course à pied (type Health Connect)
const STRENGTH = SETTINGS.strength.sessionTypes[0];
const session = (id: string, start: number, minutes: number, exerciseType = RUN): ExerciseSession => ({
  id,
  start,
  end: start + minutes * MIN,
  exerciseType,
  origin: 'x',
});
const QUIET = { start: { hour: 22, minute: 0 }, end: { hour: 7, minute: 0 } };

describe('charge perçue (Foster)', () => {
  it('note × durée en minutes', () => {
    expect(sessionMinutes(session('a', at(2, 10), 60))).toBe(60);
    expect(perceivedLoad(6, 60)).toBe(360);
  });
  it('une note est un entier de 0 à 10', () => {
    expect([0, 5, 10].every(isValidEffort)).toBe(true);
    expect([-1, 11, 5.5].some(isValidEffort)).toBe(false);
  });
});

describe('séances à noter (onglet Sport)', () => {
  it('séances des 7 derniers jours sans note, la plus récente d’abord ; activités courtes exclues', () => {
    const now = at(10, 20);
    const list = [
      session('old', at(3, 10), 60),
      session('in', at(4, 10), 60),
      session('short', at(9, 10), 30),
      session('strength', at(9, 18), 30, STRENGTH),
      session('rated', at(8, 10), 60),
      session('recent', at(10, 8), 50),
    ];
    expect(sessionsToRate(list, new Set(['rated']), now).map((s) => s.id)).toEqual(['recent', 'strength', 'in']);
  });
});

describe('heure de la notification « Note ta séance »', () => {
  const run = session('r', at(2, 17), 60); // finie à 18 h

  it('découverte tout de suite : 30 minutes après la fin', () => {
    expect(effortNotificationTime(run, at(2, 18, 10), false, QUIET)).toBe(at(2, 18, 30));
  });
  it('découverte plus tard : tout de suite, jusqu’à 6 heures après la fin', () => {
    expect(effortNotificationTime(run, at(2, 20), false, QUIET)).toBe(at(2, 20));
    expect(effortNotificationTime(run, at(2, 23, 59), false, QUIET)).toBe(at(3, 7));
    expect(effortNotificationTime(run, at(3, 0, 1), false, QUIET)).toBeNull();
  });
  it('pendant les heures de silence : reportée à leur fin', () => {
    const evening = session('e', at(2, 20, 50), 60); // finie à 21 h 50, notification due à 22 h 20
    expect(effortNotificationTime(evening, at(2, 22), false, QUIET)).toBe(at(3, 7));
  });
  it('jamais deux fois, jamais pour la musculation ni pour une activité courte', () => {
    expect(effortNotificationTime(run, at(2, 19), true, QUIET)).toBeNull();
    expect(effortNotificationTime(session('m', at(2, 17), 60, STRENGTH), at(2, 19), false, QUIET)).toBeNull();
    expect(effortNotificationTime(session('w', at(2, 17), 30), at(2, 19), false, QUIET)).toBeNull();
  });
});

describe('fin des heures de silence', () => {
  it('hors silence : inchangé ; avant minuit : le lendemain matin ; après minuit : le matin même', () => {
    expect(afterQuietHours(at(2, 15), QUIET.start, QUIET.end)).toBe(at(2, 15));
    expect(afterQuietHours(at(2, 23), QUIET.start, QUIET.end)).toBe(at(3, 7));
    expect(afterQuietHours(at(3, 2), QUIET.start, QUIET.end)).toBe(at(3, 7));
  });
});
