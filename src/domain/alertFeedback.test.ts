// Avis sur les alertes par type (lot 5c) : données fictives.

import { feedbackByRule, reachesTuningThreshold } from './alertFeedback';
import type { AlertFeedback, AlertRule } from './alerts';
import { addDays } from './dates';

const TODAY = '2026-12-07';
const rated = (rule: AlertRule, feedbacks: (AlertFeedback | null)[], daysAgo = 1) =>
  feedbacks.map((feedback, i) => ({ rule, date: addDays(TODAY, -(daysAgo + i)), feedback }));

describe('seuil de proposition d’ajustement', () => {
  it('moins de 5 avis : jamais, même tous « Fausse alerte »', () => {
    expect(reachesTuningThreshold(4, 4)).toBe(false);
  });
  it('2 « Fausse alerte » sur 5 (40 %, mais moins de 3) : non', () => {
    expect(reachesTuningThreshold(5, 2)).toBe(false);
  });
  it('3 « Fausse alerte » sur 5 : oui', () => {
    expect(reachesTuningThreshold(5, 3)).toBe(true);
  });
  it('3 « Fausse alerte » sur 10 (moins de 40 %) : non', () => {
    expect(reachesTuningThreshold(10, 3)).toBe(false);
  });
});

describe('comptage des avis par type', () => {
  it('compte chaque avis, ignore les alertes sans avis, trie par nombre d’avis', () => {
    const alerts = [
      ...rated('hrv-low', ['false-alarm', 'false-alarm', 'useful', 'false-alarm', 'not-useful', null]),
      ...rated('sleep-short', ['useful', 'useful']),
    ];
    expect(feedbackByRule(alerts, TODAY)).toEqual([
      { rule: 'hrv-low', total: 5, useful: 1, notUseful: 1, falseAlarm: 3, reachesThreshold: true },
      { rule: 'sleep-short', total: 2, useful: 2, notUseful: 0, falseAlarm: 0, reachesThreshold: false },
    ]);
  });
  it('ne garde que les alertes des 60 derniers jours', () => {
    const alerts = [...rated('resting-hr-high', ['false-alarm'], 59), ...rated('resting-hr-high', ['false-alarm'], 60)];
    expect(feedbackByRule(alerts, TODAY)).toEqual([
      { rule: 'resting-hr-high', total: 1, useful: 0, notUseful: 0, falseAlarm: 1, reachesThreshold: false },
    ]);
  });
  it('aucun avis : liste vide', () => {
    expect(feedbackByRule(rated('hrv-low', [null, null]), TODAY)).toEqual([]);
  });
});
