// Historique des découvertes (lot 5b, étape 4) : données fictives.

import type { AnalysisResult, Certainty } from './analyses';
import { discoveriesOfDay, type Discovery } from './discoveries';

const result = (certainty: Certainty): AnalysisResult => ({
  id: 'alcohol-caffeine',
  sheet: 'L4, L5',
  status: 'computed',
  days: 40,
  required: 30,
  unexpected: false,
  estimates: [{ key: 'alcoholHrv', estimate: -6, low: -10, high: -2, certainty, unexpected: false }],
});
const KEY = 'alcohol-caffeine:alcoholHrv';

/** Rejoue `days` jours avec la même certitude ; renvoie la dernière ligne. */
function replay(certainties: Certainty[]): Discovery {
  let previous = new Map<string, Discovery>();
  let last: Discovery | undefined;
  certainties.forEach((c, i) => {
    const [row] = discoveriesOfDay([result(c)], previous, `2026-12-${String(i + 1).padStart(2, '0')}`);
    previous = new Map([[KEY, row]]);
    last = row;
  });
  return last!;
}

describe('statut des découvertes', () => {
  it('certitude faible : observé ; moyenne : probable', () => {
    expect(replay(['faible']).status).toBe('observed');
    expect(replay(['moyenne']).status).toBe('probable');
  });
  it('forte depuis moins de 14 jours : probable ; 14 jours d’affilée : confirmé', () => {
    expect(replay(Array(13).fill('forte')).status).toBe('probable');
    expect(replay(Array(14).fill('forte')).status).toBe('confirmed');
    expect(replay([...Array(10).fill('forte'), 'moyenne', ...Array(10).fill('forte')]).status).toBe('probable');
  });
  it('un lien probable ou confirmé qui retombe : disparu ; un lien observé qui reste faible : observé', () => {
    expect(replay(['moyenne', 'faible']).status).toBe('disappeared');
    expect(replay(['faible', 'faible']).status).toBe('observed');
  });
  it('un lien probable qui n’est plus calculé apparaît comme disparu', () => {
    const before = new Map<string, Discovery>([
      [KEY, { key: KEY, day: '2026-12-01', estimate: -6, low: -10, high: -2, certainty: 'moyenne', status: 'probable', strongStreak: 0 }],
    ]);
    expect(discoveriesOfDay([], before, '2026-12-02')).toEqual([
      { key: KEY, day: '2026-12-02', estimate: null, low: null, high: null, certainty: null, status: 'disappeared', strongStreak: 0 },
    ]);
  });
});
