// Module maison « screen-time » (Android, lot 5d) : moments où l'écran s'allume et s'éteint.
// Absent (ancien APK, autre plateforme) ou accès refusé : aucun événement, la question du journal
// reste à remplir à la main.

import { requireOptionalNativeModule } from 'expo';

export type ScreenEvent = { time: number; on: boolean };

type ScreenTimeModule = {
  hasAccess(): boolean;
  openAccessSettings(): boolean;
  screenEvents(startMs: number, endMs: number): ScreenEvent[];
};

const native = requireOptionalNativeModule<ScreenTimeModule>('ScreenTime');

/** Le module est-il présent dans cet APK ? */
export function isScreenTimeAvailable(): boolean {
  return native !== null;
}

/** « Accès aux données d'utilisation » accordé à Aube ? */
export function hasScreenTimeAccess(): boolean {
  try {
    return native?.hasAccess() ?? false;
  } catch {
    return false;
  }
}

/** Ouvre la page des réglages Android de cet accès. Renvoie false si c'est impossible. */
export function openScreenTimeSettings(): boolean {
  try {
    return native?.openAccessSettings() ?? false;
  } catch {
    return false;
  }
}

/** Écran allumé / éteint entre deux instants ; liste vide sans accès. */
export function screenEvents(startMs: number, endMs: number): ScreenEvent[] {
  try {
    return native?.screenEvents(startMs, endMs) ?? [];
  } catch {
    return [];
  }
}
