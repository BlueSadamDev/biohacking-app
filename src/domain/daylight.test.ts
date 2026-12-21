// Calcul du soleil : comparaison à des heures publiées (Paris, heure légale) à 2 minutes près.

import { cityById, dayLengthMinutes, daylightOn, sunTimes } from './daylight';

const PARIS = cityById('paris');
const at = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

describe('soleil', () => {
  it('Paris au solstice d’été (heure d’été) : lever 5 h 47, coucher 21 h 58', () => {
    const d = daylightOn('2026-06-21', PARIS, 120)!;
    expect(Math.abs(d.sunrise - at('05:47'))).toBeLessThanOrEqual(2);
    expect(Math.abs(d.sunset - at('21:58'))).toBeLessThanOrEqual(2);
  });

  it('Paris au solstice d’hiver : lever 8 h 42, coucher 16 h 55', () => {
    const d = daylightOn('2026-12-21', PARIS, 60)!;
    expect(Math.abs(d.sunrise - at('08:42'))).toBeLessThanOrEqual(2);
    expect(Math.abs(d.sunset - at('16:55'))).toBeLessThanOrEqual(2);
  });

  it('autour de l’équinoxe, le jour dure un peu plus de 12 h', () => {
    const length = dayLengthMinutes('2026-03-20', PARIS)!;
    expect(length).toBeGreaterThan(12 * 60);
    expect(length).toBeLessThan(12 * 60 + 12);
  });

  it('la durée augmente après le solstice d’hiver et baisse après celui d’été', () => {
    expect(daylightOn('2026-12-28', PARIS, 60)!.changeMinutes).toBeGreaterThan(0);
    expect(daylightOn('2026-07-15', PARIS, 120)!.changeMinutes).toBeLessThan(0);
  });

  it('une ville du sud a un jour d’hiver plus long qu’à Lille', () => {
    expect(dayLengthMinutes('2026-12-21', cityById('marseille'))!).toBeGreaterThan(dayLengthMinutes('2026-12-21', cityById('lille'))!);
  });

  it('ville inconnue : Paris ; nuit polaire : pas de calcul', () => {
    expect(cityById('inconnue').id).toBe('paris');
    expect(sunTimes('2026-12-21', { id: 'x', name: 'x', lat: 80, lon: 0 })).toBeNull();
  });
});
