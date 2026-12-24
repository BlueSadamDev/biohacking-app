// Notification « Cible d'effort du jour atteinte » (F12 point 2 bis). Calcul pur.

import type { EffortTarget } from './effortTarget';

/**
 * Une seule fois par jour, quand la charge faite atteint le bas de la fourchette. Jamais sans cible (période
 * comprise), ni quand le bas est à 0 (« repos ou effort très léger »), ni pendant les heures de silence : la
 * synchro suivante l'enverra si c'est encore le même jour.
 */
export function shouldNotifyEffortReached(
  target: EffortTarget,
  lastSent: string | null,
  today: string,
  quiet: boolean,
): boolean {
  if (quiet || lastSent === today || target.state !== 'ok' || target.low <= 0) return false;
  return target.progress === 'within' || target.progress === 'above';
}
