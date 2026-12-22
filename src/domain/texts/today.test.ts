// Textes de l'accueil (refonte, étape 2) : le titre selon l'heure a disparu, la nuit décalée reste datée.

import { HOME } from './today';

describe('textes de l’accueil', () => {
  it('nuit décalée : heure de fin, sans minutes à l’heure pile', () => {
    expect(HOME.lateNight(15, 5)).toBe('Nuit décalée : sommeil terminé à 15 h 05.');
    expect(HOME.lateNight(16, 0)).toBe('Nuit décalée : sommeil terminé à 16 h.');
  });
});
