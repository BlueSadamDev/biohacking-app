// Alertes récentes et historique (lot 5b, étape 3) : données fictives.

import { groupByMonth, groupRecent, isRecentAlert, recentSince } from './alertHistory';
import type { AlertFeedback } from './alerts';

const TODAY = '2026-12-01';
const alert = (id: string, date: string, feedback: AlertFeedback | null = null) => ({ id, date, feedback });

describe('récent ou historique', () => {
  it('récent : les 7 derniers jours, aujourd’hui compris', () => {
    expect(recentSince(TODAY)).toBe('2026-11-25');
    expect(isRecentAlert(alert('a', '2026-11-25'), TODAY)).toBe(true);
    expect(isRecentAlert(alert('b', '2026-11-24'), TODAY)).toBe(false);
  });

  it('une « Fausse alerte » passe tout de suite en historique ; les autres avis non', () => {
    expect(isRecentAlert(alert('a', TODAY, 'false-alarm'), TODAY)).toBe(false);
    expect(isRecentAlert(alert('b', TODAY, 'not-useful'), TODAY)).toBe(true);
  });

  it('deux groupes : aujourd’hui, puis les 7 derniers jours, ordre gardé', () => {
    const list = [alert('a', TODAY), alert('b', '2026-11-30'), alert('c', '2026-11-28'), alert('d', '2026-11-20'), alert('e', TODAY, 'false-alarm')];
    const groups = groupRecent(list, TODAY);
    expect(groups.today.map((a) => a.id)).toEqual(['a']);
    expect(groups.week.map((a) => a.id)).toEqual(['b', 'c']);
  });
});

describe('historique par mois', () => {
  it('du plus récent au plus ancien, ordre gardé dans le mois', () => {
    const groups = groupByMonth([alert('a', '2026-11-20'), alert('b', '2026-10-31'), alert('c', '2026-11-02'), alert('d', '2026-09-15')]);
    expect(groups.map((g) => [g.month, g.alerts.map((a) => a.id)])).toEqual([
      ['2026-11', ['a', 'c']],
      ['2026-10', ['b']],
      ['2026-09', ['d']],
    ]);
  });
});
