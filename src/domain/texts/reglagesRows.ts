// Sommaire des Réglages (refonte des écrans, étape 4) : une ligne par sujet, avec son état en un détail.
// Textes purs, sans chiffre de santé.

import type { PeriodType } from '../periods';
import { SETTINGS } from '../settings';
import { clock } from './experiments';
import type { HomeRow } from './home';

export const SETTINGS_ROWS = {
  title: 'Réglages',
  pause: 'Mettre en pause',
  pauseHint: 'Malade, en voyage, blessé',
  targets: 'Mes cibles',
  profile: 'Mon profil',
  notifications: 'Notifications',
  coach: 'Coach',
  data: 'Mes données',
} as const;

export function pauseRow(current: { type: PeriodType; since: string } | null): HomeRow {
  return {
    title: SETTINGS_ROWS.pause,
    detail: current ? `En pause : ${SETTINGS.periods.labels[current.type]}, ${current.since}` : SETTINGS_ROWS.pauseHint,
  };
}

export function targetsRow(): HomeRow {
  return { title: SETTINGS_ROWS.targets, detail: 'Poids, nutrition, sommeil, sport' };
}

/** `incomplete` : le profil ne permet pas encore de calculer la charge. */
export function profileRow(incomplete: boolean): HomeRow {
  return {
    title: SETTINGS_ROWS.profile,
    detail: incomplete ? 'À compléter pour calculer ta charge' : 'Année de naissance, cœur, ville',
  };
}

/** `recap` et `quietStart` : minutes depuis minuit. `pending` : propositions d'ajustement en attente. */
export function notificationsRow(recap: number, quietStart: number, pending: number): HomeRow {
  const detail =
    pending > 0
      ? pending === 1
        ? 'Un ajustement d’alerte t’attend'
        : `${pending} ajustements d’alerte t’attendent`
      : `Récap à ${clock(recap)}, silence dès ${clock(quietStart)}`;
  return { title: SETTINGS_ROWS.notifications, detail };
}

export function coachRow(enabled: boolean, installed: boolean): HomeRow {
  return {
    title: SETTINGS_ROWS.coach,
    detail: !enabled ? 'Désactivé' : installed ? 'Activé, modèle installé' : 'Activé, modèle à installer',
  };
}

export function dataRow(): HomeRow {
  return { title: SETTINGS_ROWS.data, detail: 'Sources, sauvegarde, effacement' };
}
