// Conseil unique du jour (refonte des écrans, étape 1). Données FICTIVES.

import { COACH_EFFORT_TARGET } from './__fixtures__/coach';
import { night, series } from './__fixtures__/nights';
import { dayAdvice, weekLevel, withDayAdvice } from './dayAdvice';
import type { EffortTarget } from './effortTarget';
import { notificationText } from './notification';
import { buildRecap } from './recap';
import type { Recommendation } from './recommendation';
import { effortTargetRecapLine } from './texts/effortTarget';
import { textProblems } from './texts/guard';
import { plainText } from './texts/markup';
import { DAY_ADVICE, RECOMMENDATION } from './texts/today';

type Ok = Extract<EffortTarget, { state: 'ok' }>;
const ok = COACH_EFFORT_TARGET as Ok;

/** Cible pour une charge habituelle de 50 : haut de la fourchette, charge de la semaine, avancement. */
function target(high: number, acute = 50, over: Partial<Ok> = {}): Ok {
  return { ...ok, low: 0, high, capped: high < 75, progress: 'none', done: 0, detail: { ...ok.detail, base: 50, acuteYesterday: acute, rawHigh: high }, ...over };
}
const good: Recommendation = { zone: 'good', ...RECOMMENDATION.good, reason: 'Tu as dormi 7 h 45.' };
const mid: Recommendation = { zone: 'mid', ...RECOMMENDATION.mid, reason: 'HRV basse.' };
const low: Recommendation = { zone: 'low', ...RECOMMENDATION.low, reason: 'HRV basse.' };

describe('séance que la semaine permet', () => {
  it.each([
    [75, 50, 'heavy'],
    [60, 50, 'heavy'],
    [60, 67, 'moderate'], // semaine à 1,34 fois l'habitude : « en hausse », jamais de séance lourde
    [50, 60, 'moderate'],
    [25, 75, 'light'],
    [0, 90, 'rest'],
  ])('haut de la cible %i, semaine %i : %s', (high, acute, level) => {
    expect(weekLevel(target(high, acute))).toBe(level);
  });
});

describe('conseil du jour', () => {
  it('bonne nuit et semaine calme : la recommandation ne change pas', () => {
    expect(dayAdvice(good, target(75))).toBe(good);
  });

  it('bonne nuit et semaine très chargée : repos, sans « feu vert », et l’état de la nuit reste', () => {
    const r = dayAdvice(good, target(0, 90));
    expect(r).toMatchObject({ zone: 'good', status: 'En forme', tempered: true, reason: DAY_ADVICE.fitButLoaded });
    expect(plainText(r.action)).toBe('Choisis le repos ou un effort très léger aujourd’hui.');
  });

  it('bonne nuit et semaine chargée : séance légère ou modérée selon la place qui reste', () => {
    expect(dayAdvice(good, target(20, 75)).action).toBe(DAY_ADVICE.actions.light);
    expect(dayAdvice(good, target(45, 70)).action).toBe(DAY_ADVICE.actions.moderate);
  });

  it('la semaine ne durcit jamais le conseil', () => {
    expect(dayAdvice(low, target(75))).toBe(low);
    expect(dayAdvice(low, target(25, 75))).toBe(low);
    expect(dayAdvice(mid, target(45, 60))).toBe(mid);
  });

  it('nuit moyenne et semaine chargée : les deux raisons sont dites', () => {
    expect(dayAdvice(mid, target(20, 75)).reason).toBe('HRV basse. Tu as beaucoup forcé ces derniers jours.');
  });

  it('effort déjà fait : plus d’invitation à s’entraîner', () => {
    expect(dayAdvice(good, target(75, 50, { progress: 'within', done: 60 })).action).toBe(DAY_ADVICE.actions.enough);
    expect(dayAdvice(good, target(75, 50, { progress: 'above', done: 90 })).action).toBe(DAY_ADVICE.actions.stop);
    expect(dayAdvice(good, target(0, 90, { progress: 'above', done: 10 })).reason).toBe(DAY_ADVICE.loadedAndDone);
  });

  it('sans cible, sans score ou pendant une période : rien ne change', () => {
    const paused: Recommendation = { zone: 'paused', status: 'En pause', action: 'x', reason: 'y' };
    expect(dayAdvice(good, null)).toBe(good);
    expect(dayAdvice(good, { state: 'not-measured' })).toBe(good);
    expect(dayAdvice(paused, target(0, 90))).toBe(paused);
  });

  it('la notification du matin donne le même conseil, une seule fois', () => {
    const day = '2026-03-01';
    const nights = [...series('2026-02-28', 60, (i) => ({ hrvMs: i % 2 ? 60 : 40, restingHr: 50 })), night(day, { hrvMs: 49, restingHr: 50 })];
    const t = target(0, 90);
    const { body } = notificationText(withDayAdvice(buildRecap(nights, day), t), { effortTargetLine: effortTargetRecapLine(t) });
    expect(body).toContain('en forme. Choisis le repos ou un effort très léger aujourd’hui.');
    expect(body).not.toContain('Feu vert');
    expect(body).not.toContain('Cible d’effort');
  });

  it('les textes respectent la charte', () => {
    const { actions, ...reasons } = DAY_ADVICE;
    for (const t of [...Object.values(actions), ...Object.values(reasons)]) expect(textProblems(t)).toEqual([]);
  });
});

describe('effort commencé, sous la cible (échelle à cinq niveaux)', () => {
  const started = (done: number, over: Partial<Ok> = {}): Ok => target(75, 50, { low: 50, progress: 'below', done, ...over });

  it('loin sous la moitié du bas, presque à partir de la moitié', () => {
    expect(dayAdvice(good, started(24))).toMatchObject({ tempered: true, reason: good.reason, action: DAY_ADVICE.actions.far });
    expect(dayAdvice(good, started(25)).action).toBe(DAY_ADVICE.actions.almost);
    expect(dayAdvice(mid, started(45)).action).toBe(DAY_ADVICE.actions.almost);
  });

  it('rien de fait : le conseil du matin reste', () => {
    expect(dayAdvice(good, target(75, 50, { low: 50 }))).toBe(good);
  });

  it('jamais d’encouragement avec un corps fatigué ou une semaine chargée', () => {
    expect(dayAdvice(low, started(10))).toBe(low);
    expect(dayAdvice(good, started(10, { capped: true, high: 45, detail: { ...ok.detail, base: 50, acuteYesterday: 70, rawHigh: 45 } })).action).toBe(
      DAY_ADVICE.actions.moderate,
    );
  });
});
