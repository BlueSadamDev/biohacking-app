// Titre de l'accueil selon l'heure (décembre 2026).

import { HOME } from './today';

describe('titre de l’accueil', () => {
  it('« du matin » avant l’heure réglée, « du jour » ensuite', () => {
    expect(HOME.titleAt(6, 12)).toBe('Ton récap du matin');
    expect(HOME.titleAt(11, 12)).toBe('Ton récap du matin');
    expect(HOME.titleAt(12, 12)).toBe('Ton récap du jour');
    expect(HOME.titleAt(22, 12)).toBe('Ton récap du jour');
  });
});
