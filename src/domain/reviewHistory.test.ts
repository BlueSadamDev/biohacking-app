// Bilans du coach (lot 5b, étape 3) : données fictives.

import { groupReviewsByWeek, hasNewDataSince, latestReview, onDemandPeriod, reviewId, reviewWeek } from './reviewHistory';
import type { WeeklyReview } from './weeklyReview';

const review = (weekStart: string, weekEnd: string, createdMs: number, kind: WeeklyReview['kind'] = 'week'): WeeklyReview => ({
  weekStart,
  weekEnd,
  synthesis: 'Synthèse fictive.',
  actions: [],
  worked: [],
  stuck: [],
  facts: [],
  source: 'app',
  createdMs,
  kind,
});

describe('bilans à la demande', () => {
  it('couvrent les 7 derniers jours, aujourd’hui compris', () => {
    expect(onDemandPeriod('2026-12-02')).toEqual({ weekStart: '2026-11-26', weekEnd: '2026-12-02' });
  });

  it('un seul par semaine : même identifiant pour deux relances de la même semaine', () => {
    const a = review('2026-11-25', '2026-12-01', 1, 'on-demand'); // mardi 1er décembre
    const b = review('2026-11-27', '2026-12-03', 2, 'on-demand'); // jeudi 3 décembre
    expect(reviewWeek(a)).toBe('2026-11-30');
    expect(reviewId(a)).toBe(reviewId(b));
    expect(reviewId(review('2026-11-23', '2026-11-29', 3))).toBe('week-2026-11-23');
  });

  it('la carte montre le bilan le plus récemment rédigé', () => {
    const sunday = review('2026-11-23', '2026-11-29', 10);
    const relaunch = review('2026-11-26', '2026-12-02', 20, 'on-demand');
    expect(latestReview([sunday, relaunch])).toBe(relaunch);
    expect(latestReview([])).toBeNull();
  });
});

describe('bilans précédents', () => {
  it('une entrée par semaine, la plus récente d’abord, le bilan du dimanche avant celui à la demande', () => {
    const groups = groupReviewsByWeek([
      review('2026-11-16', '2026-11-22', 1),
      review('2026-11-26', '2026-12-02', 5, 'on-demand'), // semaine du 30 novembre
      review('2026-11-19', '2026-11-25', 3, 'on-demand'), // semaine du 23 novembre
      review('2026-11-23', '2026-11-29', 4),
    ]);
    expect(groups.map((g) => [g.weekStart, g.weekEnd, g.reviews.map((r) => r.kind)])).toEqual([
      ['2026-11-30', '2026-12-06', ['on-demand']],
      ['2026-11-23', '2026-11-29', ['week', 'on-demand']],
      ['2026-11-16', '2026-11-22', ['week']],
    ]);
  });
});

describe('nouvelles données depuis le bilan', () => {
  it('une nuit ou une séance terminée après la rédaction', () => {
    expect(hasNewDataSince(1000, [900, null])).toBe(false);
    expect(hasNewDataSince(1000, [900, 1500])).toBe(true);
    expect(hasNewDataSince(1000, [null, null])).toBe(false);
  });
});
