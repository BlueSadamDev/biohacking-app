// Expériences (lot 5e, étape 2) : carte de l'accueil, consigne d'un jour, heure du rappel, origine du
// pré-remplissage du journal. Données fictives.

import { addDays } from './dates';
import { experimentProgress, experimentSchedule } from './experiments';
import {
  armOn,
  behaviorIdFor,
  deduceFromJournal,
  homeExperiment,
  prefillOrigin,
  readyToFinish,
  reminderMinutes,
  reminderTime,
  runningExperiment,
} from './experimentView';
import { allFollowed, experiment, experimentNights, START } from './__fixtures__/experiments';
import type { Period } from './periods';

const QUIET = { start: { hour: 22, minute: 0 }, end: { hour: 7, minute: 0 } };

describe('carte « Expérience du jour »', () => {
  it('donne la consigne du jour et le rang du jour', () => {
    const exp = experiment();
    const card = homeExperiment([exp], [], addDays(START, 2));
    const arm = experimentSchedule(exp, [], addDays(START, 2)).todayArm;
    expect(card).toEqual({ state: 'today', experiment: exp, arm, day: 3, total: 20 });
  });

  it('annonce le début le lendemain du lancement', () => {
    expect(homeExperiment([experiment()], [], addDays(START, -1))?.state).toBe('not-started');
  });

  it('se met en pause pendant une période, et propose d’arrêter après 14 jours', () => {
    const period: Period = { id: 'p', type: 'travel', start: addDays(START, 3), end: null };
    const short = homeExperiment([experiment()], [period], addDays(START, 5));
    expect(short).toMatchObject({ state: 'paused', period, pauseDays: 3, longPause: false });
    expect(homeExperiment([experiment()], [period], addDays(START, 20))).toMatchObject({ state: 'paused', longPause: true });
  });

  it('attend la dernière nuit quand toutes les consignes sont données', () => {
    expect(homeExperiment([experiment()], [], addDays(START, 20))?.state).toBe('waiting');
  });

  it('montre « terminée » pendant 3 jours, puis plus rien ; jamais pour une expérience arrêtée', () => {
    const done = experiment('alcohol', { status: 'finished', end: '2026-11-01' });
    expect(homeExperiment([done], [], '2026-11-01')?.state).toBe('finished');
    expect(homeExperiment([done], [], '2026-11-03')?.state).toBe('finished');
    expect(homeExperiment([done], [], '2026-11-04')).toBeNull();
    expect(homeExperiment([experiment('alcohol', { status: 'stopped', end: '2026-11-01' })], [], '2026-11-02')).toBeNull();
  });

  it('une seule expérience en cours', () => {
    const old = experiment('screen', { id: 'a', status: 'finished', end: '2026-09-01' });
    const now = experiment('alcohol', { id: 'b' });
    expect(runningExperiment([old, now])?.id).toBe('b');
    expect(runningExperiment([old])).toBeNull();
  });
});

describe('consigne d’un jour', () => {
  it('relit la consigne d’hier, rien pour un jour de période ou à venir', () => {
    const exp = experiment();
    const today = addDays(START, 5);
    const plan = experimentSchedule(exp, [], today).days;
    expect(armOn(exp, [], addDays(today, -1), today)).toBe(plan[4].arm);
    expect(armOn(exp, [], addDays(today, 1), today)).toBeNull();
    const period: Period = { id: 'p', type: 'sick', start: addDays(START, 4), end: addDays(START, 4) };
    expect(armOn(exp, [period], addDays(START, 4), today)).toBeNull();
  });
});

describe('rappel du jour', () => {
  it('avant le moment qui compte', () => {
    expect(reminderMinutes('caffeine', 14, 'with')).toBe(13 * 60 + 30);
    expect(reminderMinutes('caffeine', 16, 'without')).toBe(15 * 60 + 30);
    expect(reminderMinutes('late-session', null, 'with')).toBe(17 * 60);
    expect(reminderMinutes('late-meal', null, 'without')).toBe(19 * 60 + 30);
    expect(reminderMinutes('screen', null, 'without')).toBe(20 * 60 + 30);
  });

  it('alcool : rappel les jours « sans » seulement', () => {
    expect(reminderMinutes('alcohol', null, 'with')).toBeNull();
    expect(reminderMinutes('alcohol', null, 'without')).toBe(19 * 60 + 30);
  });

  it('jamais pendant les heures de silence', () => {
    const at = reminderTime('screen', null, 'without', '2026-12-10', QUIET);
    expect(new Date(at as number).getHours()).toBe(20);
    expect(new Date(at as number).getMinutes()).toBe(30);
    const early = { start: { hour: 20, minute: 0 }, end: { hour: 7, minute: 0 } };
    expect(reminderTime('screen', null, 'without', '2026-12-10', early)).toBeNull();
  });
});

describe('origine du pré-remplissage', () => {
  it('dit d’où vient la réponse déduite', () => {
    const day = '2026-12-09';
    const empty = new Map();
    expect(prefillOrigin('caffeine', day, empty, false)).toBe('behavior');
    expect(prefillOrigin('late-meal', day, empty, false)).toBe('meals');
    expect(prefillOrigin('late-meal', day, new Map([[day, new Map([['late-meal', true]])]]), false)).toBe('behavior');
    expect(prefillOrigin('screen', day, empty, false)).toBe('phone');
    expect(prefillOrigin('screen', day, empty, true)).toBe('journal-screen');
    expect(prefillOrigin('late-session', day, empty, false)).toBe('session');
    expect(behaviorIdFor('alcohol')).toBe('alcohol');
    expect(behaviorIdFor('screen')).toBeNull();
  });
});

describe('résultat figé', () => {
  it('attend la réponse du dernier jour, ou un jour entier pour la donner', () => {
    const exp = experiment();
    const nights = experimentNights(exp);
    const last = addDays(START, 19);
    const answersWithoutLast = new Map([...allFollowed(START, 20)].filter(([d]) => d !== last));
    const inputs = (today: string, answers = answersWithoutLast) => ({ nights, periods: [], answers, intenseEnds: null, today });
    const morning = addDays(START, 20);
    expect(readyToFinish(experimentProgress(exp, inputs(morning)), answersWithoutLast, morning)).toBe(false);
    const all = allFollowed(START, 20);
    expect(readyToFinish(experimentProgress(exp, inputs(morning, all)), all, morning)).toBe(true);
    const later = addDays(START, 21);
    expect(readyToFinish(experimentProgress(exp, inputs(later)), answersWithoutLast, later)).toBe(true);
    expect(readyToFinish(experimentProgress(exp, inputs(addDays(START, 10))), answersWithoutLast, addDays(START, 10))).toBe(false);
  });
});

describe('réponse déduite du journal en cours de saisie', () => {
  const day = '2026-12-09';
  const base = { behaviorLog: new Map(), screenMinutes: new Map<string, number>(), intenseEnds: null, nights: [] };
  const form = (checked: string[], screenMinutes: number | null = null) => ({
    checked: new Set(checked),
    visible: new Set(['caffeine', 'alcohol', 'late-meal']),
    screenMinutes,
  });

  it('suit les cases cochées à l’écran', () => {
    expect(deduceFromJournal('alcohol', null, 'without', day, base, form([]))).toBe(true);
    expect(deduceFromJournal('alcohol', null, 'without', day, base, form(['alcohol']))).toBe(false);
    expect(deduceFromJournal('caffeine', 14, 'with', day, base, form(['caffeine']))).toBe(true);
  });

  it('suit le temps d’écran choisi', () => {
    expect(deduceFromJournal('screen', null, 'without', day, base, form([], 0))).toBe(true);
    expect(deduceFromJournal('screen', null, 'without', day, base, form([], 90))).toBe(false);
    expect(deduceFromJournal('screen', null, 'without', day, base, form([], null))).toBeNull();
  });

  it('comportement masqué : pas de déduction', () => {
    const hidden = { checked: new Set<string>(), visible: new Set<string>(), screenMinutes: null };
    expect(deduceFromJournal('alcohol', null, 'without', day, base, hidden)).toBeNull();
  });
});
