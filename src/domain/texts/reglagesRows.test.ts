import { coachRow, notificationsRow, pauseRow, profileRow } from './reglagesRows';

describe('sommaire des Réglages', () => {
  it('résume la pause en cours', () => {
    expect(pauseRow(null).detail).toBe('Malade, en voyage, blessé');
    expect(pauseRow({ type: 'travel', since: 'depuis hier' }).detail).toBe('En pause : Voyage, depuis hier');
  });

  it('résume les notifications, ou signale les ajustements en attente', () => {
    expect(notificationsRow(7 * 60 + 30, 22 * 60, 0).detail).toBe('Récap à 7 h 30, silence dès 22 h');
    expect(notificationsRow(450, 1320, 1).detail).toBe('Un ajustement d’alerte t’attend');
    expect(notificationsRow(450, 1320, 2).detail).toBe('2 ajustements d’alerte t’attendent');
  });

  it('dit ce qui manque au profil et l’état du coach', () => {
    expect(profileRow(true).detail).toBe('À compléter pour calculer ta charge');
    expect(coachRow(false, true).detail).toBe('Désactivé');
    expect(coachRow(true, false).detail).toBe('Activé, modèle à installer');
    expect(coachRow(true, true).detail).toBe('Activé, modèle installé');
  });
});
