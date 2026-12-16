// Synchro rejointe (décembre 2026, étape 2 de la vitesse de synchro) : calculs purs.
//
// Quand l'app s'ouvre pendant une synchro déjà en cours (tâche de fond, par exemple), l'accueil n'attend
// plus la fin de toute cette synchro : il se met à jour dès que les types de la nuit y sont relus. Et si
// la synchro rejointe a déjà relu tous les types, l'ouverture ne les relit pas une seconde fois.

/** Types qui font la nuit de l'accueil (sommeil, HRV, FC au repos, FC de la nuit). */
export const NIGHT_TYPES = ['SleepSession', 'HeartRateVariabilityRmssd', 'RestingHeartRate', 'HeartRate'] as const;

/** Portée de la fréquence cardiaque dans une synchro (voir le connecteur Health Connect). */
export type HeartRateScope = 'all' | 'last-night' | 'rest';

/**
 * Nuit prête dans une synchro qui relit `wanted` (dans l'ordre de lecture) : vrai quand chaque type de la
 * nuit qu'elle contient est terminé. La FC « rest » (hors dernière nuit) ne compte pas pour la nuit.
 * Une synchro sans aucun type de la nuit n'a jamais la nuit prête avant sa fin.
 */
export function nightReady(
  wanted: readonly string[],
  done: ReadonlySet<string>,
  scope: HeartRateScope,
): boolean {
  const night = NIGHT_TYPES.filter((t) => wanted.includes(t) && !(t === 'HeartRate' && scope === 'rest'));
  return night.length > 0 && night.every((t) => done.has(t));
}

/** Vrai si la synchro relit tous les types (`all` = tous les types synchronisés) avec toute la FC. */
export function coversEverything(wanted: readonly string[], all: readonly string[], scope: HeartRateScope): boolean {
  return scope === 'all' && all.every((t) => wanted.includes(t));
}
