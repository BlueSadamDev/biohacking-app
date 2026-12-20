// Identifiants des notifications (lot 5d, étape 1).

import { idsToCancel, kindOf, notificationId } from './notificationIds';

describe('identifiants des notifications', () => {
  it('un identifiant par type et par clé, et son type se relit', () => {
    expect(notificationId('recap', '2026-12-02')).toBe('recap:2026-12-02');
    expect(kindOf('session-rpe:abc')).toBe('session-rpe');
    expect(kindOf('bedtime:2026-12-20')).toBe('bedtime');
    expect(kindOf('experiment:2026-12-10')).toBe('experiment');
    expect(kindOf('alert:hrv-low:2026-12-01')).toBe('alert');
    expect(kindOf('3f2a-9c1e')).toBeNull();
  });

  it('reprogrammer le récap n’annule que les récaps (et les anciens récaps sans type)', () => {
    const scheduled = ['recap:2026-12-02', 'recap:2026-12-03', 'session-rpe:s1', 'alert:a1', 'ancien-recap-1'];
    expect(idsToCancel(scheduled, 'recap')).toEqual(['recap:2026-12-02', 'recap:2026-12-03', 'ancien-recap-1']);
  });

  it('les notes de séance ne touchent ni aux récaps ni aux identifiants anciens', () => {
    expect(idsToCancel(['recap:2026-12-02', 'session-rpe:s1', 'ancien'], 'session-rpe')).toEqual(['session-rpe:s1']);
  });
});
