// Textes de la lumière du jour : la ligne de l'accueil et la carte de Contrôle des données.

import { cityById, daylightOn } from '../daylight';
import { plainText } from './markup';
import { DAYLIGHT_CHECK, daylightChange, daylightLine } from './daylight';

describe('lumière du jour : textes', () => {
  it('variation depuis hier', () => {
    expect(daylightChange(0.2)).toBe('autant qu’hier');
    expect(daylightChange(1.2)).toBe('1 min de plus qu’hier');
    expect(daylightChange(-2.4)).toBe('2 min de moins qu’hier');
  });

  it('ligne de l’accueil : heures, durée en relief, aucun conseil', () => {
    const d = { sunrise: 8 * 60 + 42, sunset: 16 * 60 + 55, lengthMinutes: 8 * 60 + 13, changeMinutes: -1 };
    expect(daylightLine(d)).toBe('Le soleil se lève à 8 h 42 et se couche à 16 h 55 : *8 h 13* de jour, 1 min de moins qu’hier.');
    expect(plainText(daylightLine(d))).not.toContain('*');
  });

  it('carte de Contrôle des données', () => {
    const paris = cityById('paris');
    const lines = DAYLIGHT_CHECK.lines(paris, daylightOn('2026-12-21', paris, 60), 60);
    expect(lines[0]).toBe('Ville : Paris (48,9 ; 2,4).');
    expect(lines).toHaveLength(4);
  });
});
