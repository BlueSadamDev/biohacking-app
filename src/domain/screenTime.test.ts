// Temps d'écran du soir (lot 5d, étape 3) : données fictives.

import {
  eveningScreenChoice,
  eveningStart,
  eveningWindow,
  screenChoiceFor,
  screenOnMinutes,
  type ScreenEvent,
} from './screenTime';

const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const on = (t: number): ScreenEvent => ({ time: t, on: true });
const off = (t: number): ScreenEvent => ({ time: t, on: false });

describe('soirée', () => {
  it('de 21 h au coucher de la nuit qui suit', () => {
    expect(eveningStart('2026-12-01')).toBe(at(1, 21));
    expect(eveningWindow('2026-12-01', at(1, 23, 30))).toEqual({ from: at(1, 21), to: at(1, 23, 30) });
    expect(eveningWindow('2026-12-01', at(2, 1))).toEqual({ from: at(1, 21), to: at(2, 1) });
  });
  it('sans nuit : pas de mesure ; couché avant 21 h : soirée vide ; coucher sans rapport : pas de mesure', () => {
    expect(eveningWindow('2026-12-01', null)).toBeNull();
    expect(eveningWindow('2026-12-01', at(1, 20))).toEqual({ from: at(1, 21), to: at(1, 21) });
    expect(eveningWindow('2026-12-01', at(2, 14))).toBeNull();
  });
});

describe('minutes d’écran allumé', () => {
  const from = at(1, 21);
  const to = at(1, 23, 30);

  it('additionne les périodes allumées de la soirée', () => {
    const events = [on(at(1, 21, 10)), off(at(1, 21, 40)), on(at(1, 22)), off(at(1, 22, 15))];
    expect(screenOnMinutes(events, from, to)).toBe(45);
  });
  it('écran allumé avant 21 h : compté à partir de 21 h', () => {
    expect(screenOnMinutes([on(at(1, 20, 30)), off(at(1, 21, 20))], from, to)).toBe(20);
  });
  it('sans événement d’avant, un premier « éteint » veut dire déjà allumé à 21 h', () => {
    expect(screenOnMinutes([off(at(1, 21, 5))], from, to)).toBe(5);
  });
  it('encore allumé au coucher : compté jusqu’au coucher ; rien après', () => {
    expect(screenOnMinutes([on(at(1, 23)), off(at(1, 23, 50))], from, to)).toBe(30);
  });
  it('aucun événement, écran éteint : 0 ; soirée vide : 0', () => {
    expect(screenOnMinutes([], from, to)).toBe(0);
    expect(screenOnMinutes([on(at(1, 20))], from, from)).toBe(0);
  });
});

describe('pastille du journal', () => {
  it('rien (moins de 5 min), moins d’1 h, 1 à 2 h, plus de 2 h', () => {
    expect([0, 4, 5, 59, 60, 119, 120, 300].map((m) => screenChoiceFor(m))).toEqual([0, 0, 30, 30, 90, 90, 150, 150]);
  });
  it('la saisie à la main prime sur la mesure', () => {
    expect(eveningScreenChoice(0, 130)).toEqual({ minutes: 0, measured: false });
    expect(eveningScreenChoice(null, 130)).toEqual({ minutes: 150, measured: true });
    expect(eveningScreenChoice(null, null)).toBeNull();
  });
});
