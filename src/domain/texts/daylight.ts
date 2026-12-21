// Textes de la lumière du jour (lot 6, étape 4 ; DESIGN.md « Accueil : lumière du jour ») : ligne de l'accueil,
// réglage de la ville, Contrôle des données. Aucun conseil : une information, jamais un verdict.

import type { City, Daylight } from '../daylight';
import { countOf, hoursMinutes } from './common';
import { clock } from './experiments';

/** Variation depuis hier : « 1 min de moins qu’hier », « autant qu’hier ». */
export function daylightChange(changeMinutes: number): string {
  const n = Math.round(Math.abs(changeMinutes));
  if (n === 0) return 'autant qu’hier';
  return `${countOf(n, 'min', 'min')} de ${changeMinutes > 0 ? 'plus' : 'moins'} qu’hier`;
}

/** Ligne de l'accueil, relief balisé : « Le soleil se lève à 8 h 42 et se couche à 16 h 55 : *8 h 13* de jour, … ». */
export function daylightLine(d: Daylight): string {
  return `Le soleil se lève à ${clock(d.sunrise)} et se couche à ${clock(d.sunset)} : *${hoursMinutes(Math.round(d.lengthMinutes))}* de jour, ${daylightChange(d.changeMinutes)}.`;
}

/** Réglages > Mes cibles. */
export const CITY_SETTING = {
  label: 'Ville',
  a11y: 'Ville pour le lever et le coucher du soleil',
  hint: 'Sert à calculer les heures du soleil, sur ton téléphone seulement. Aucune localisation n’est utilisée.',
  previous: 'ville précédente',
  next: 'ville suivante',
} as const;

/** Carte « Soleil » de Contrôle des données (texte nu). */
export const DAYLIGHT_CHECK = {
  title: 'Soleil',
  lines: (city: City, d: Daylight | null, offsetMinutes: number): string[] => {
    const head = `Ville : ${city.name} (${String(city.lat).replace('.', ',')} ; ${String(city.lon).replace('.', ',')}).`;
    if (!d) return [head, 'Pas de lever ou de coucher du soleil calculable à cette latitude.'];
    const offsetH = offsetMinutes / 60;
    return [
      head,
      `Lever : ${clock(d.sunrise)}. Coucher : ${clock(d.sunset)}.`,
      `Durée du jour : ${hoursMinutes(Math.round(d.lengthMinutes))}, ${daylightChange(d.changeMinutes)}.`,
      `Décalage horaire du téléphone : UTC${offsetH >= 0 ? '+' : '−'}${String(Math.abs(offsetH)).replace('.', ',')} h.`,
    ];
  },
} as const;
