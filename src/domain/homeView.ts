// Accueil (refonte, étape 2) : le jour, le conseil du jour d'abord ; le soir, l'heure de coucher d'abord. Calcul pur.

import { SETTINGS, type Settings } from './settings';
import type { SleepPrep } from './sleepPrep';

export type HomeMoment = 'day' | 'evening';

/**
 * Le soir commence à `display.eveningFromHour`, seulement si une heure de coucher est conseillée. Pendant une
 * période, l'accueil reste celui du jour : son bandeau porte déjà le conseil.
 */
export function homeMoment(hour: number, prep: SleepPrep | null, settings: Settings = SETTINGS): HomeMoment {
  if (hour < settings.display.eveningFromHour) return 'day';
  return prep && !prep.period && prep.advice.state === 'ok' ? 'evening' : 'day';
}
