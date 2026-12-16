// Synchro rejointe : quand l'accueil peut se mettre à jour, et quand un second passage est inutile.

import { coversEverything, nightReady } from './joinedSync';

const ALL = ['SleepSession', 'ExerciseSession', 'HeartRateVariabilityRmssd', 'RestingHeartRate', 'HeartRate', 'Steps', 'Weight', 'Nutrition'];

describe('nuit prête dans une synchro en cours', () => {
  it('synchro complète : prête après la FC, sans attendre pas, poids et repas', () => {
    expect(nightReady(ALL, new Set(['SleepSession', 'ExerciseSession', 'HeartRateVariabilityRmssd', 'RestingHeartRate']), 'all')).toBe(false);
    expect(nightReady(ALL, new Set(ALL.slice(0, 5)), 'all')).toBe(true);
  });

  it('second passage de l’ouverture (FC hors dernière nuit) : jamais « nuit prête »', () => {
    const rest = ['ExerciseSession', 'HeartRate', 'Steps', 'Weight', 'Nutrition'];
    expect(nightReady(rest, new Set(rest), 'rest')).toBe(false);
  });

  it('premier passage de l’ouverture : prête quand les quatre types de la nuit sont relus', () => {
    const night = ['SleepSession', 'HeartRateVariabilityRmssd', 'RestingHeartRate', 'HeartRate'];
    expect(nightReady(night, new Set(night.slice(0, 3)), 'last-night')).toBe(false);
    expect(nightReady(night, new Set(night), 'last-night')).toBe(true);
  });
});

describe('second passage inutile', () => {
  it('seulement si la synchro rejointe relit tous les types avec toute la FC', () => {
    expect(coversEverything(ALL, ALL, 'all')).toBe(true);
    expect(coversEverything(ALL, ALL, 'last-night')).toBe(false);
    expect(coversEverything(ALL.slice(0, 4), ALL, 'all')).toBe(false);
  });
});
