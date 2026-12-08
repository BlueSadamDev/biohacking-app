// Ajustement des seuils d'alerte d'après les avis (lot 5c, étape 4). Données fictives.

import type { AlertFeedback, AlertRule } from './alerts';
import {
  adjustedAlerts,
  currentLevels,
  forcedProposal,
  isTunable,
  nextTuningDay,
  thresholdAt,
  tuningProposals,
  type TuningDecision,
} from './alertTuning';
import { addDays } from './dates';
import { ALERT_TUNING } from './texts/reglages';
import { textProblems } from './texts/guard';

const TODAY = '2026-12-08';

type Rated = { rule: AlertRule; date: string; feedback: AlertFeedback | null };

/** Avis fictifs sur une alerte : `false` « Fausse alerte », puis `useful` « Utile », un par jour avant `from`. */
function avis(rule: AlertRule, falseAlarm: number, useful: number, from = TODAY, notUseful = 0): Rated[] {
  const kinds: AlertFeedback[] = [
    ...Array<AlertFeedback>(falseAlarm).fill('false-alarm'),
    ...Array<AlertFeedback>(useful).fill('useful'),
    ...Array<AlertFeedback>(notUseful).fill('not-useful'),
  ];
  return kinds.map((feedback, i) => ({ rule, date: addDays(from, -i), feedback }));
}

const decision = (over: Partial<TuningDecision> & Pick<TuningDecision, 'rule' | 'day'>): TuningDecision => ({
  kind: 'adjust',
  fromLevel: 0,
  toLevel: 1,
  total: 5,
  falseAlarm: 3,
  ...over,
});

describe('crans de chaque alerte (cahier des charges, F9)', () => {
  it('seuils d’origine, puis un et deux crans', () => {
    expect([0, 1, 2].map((l) => thresholdAt('hrv-low', l))).toEqual([1, 1.25, 1.5]);
    expect([0, 1, 2].map((l) => thresholdAt('resting-hr-high', l))).toEqual([5, 6, 7]);
    expect([0, 1, 2].map((l) => thresholdAt('sleep-short', l))).toEqual([360, 345, 330]);
    expect([0, 1, 2].map((l) => thresholdAt('bedtime-irregular', l))).toEqual([90, 105, 120]);
    expect([0, 1, 2].map((l) => thresholdAt('protein-low', l))).toEqual([3, 4, 5]);
  });
  it('« fatigue ou stress », « surcharge » et les autres alertes ne sont jamais assouplies', () => {
    for (const rule of ['illness-or-stress', 'overload', 'load-high', 'load-under', 'weight-trend', 'strength-stagnation'] as AlertRule[]) {
      expect(isTunable(rule)).toBe(false);
    }
  });
});

describe('proposition d’assouplissement', () => {
  it('5 avis dont 3 « Fausse alerte » : proposition d’un cran', () => {
    expect(tuningProposals(avis('hrv-low', 3, 2), [], TODAY)).toEqual([
      { rule: 'hrv-low', total: 5, falseAlarm: 3, fromLevel: 0, toLevel: 1, from: 1, to: 1.25 },
    ]);
  });
  it('pas assez d’avis, pas assez de « Fausse alerte », ou majorité « Utile » : rien', () => {
    expect(tuningProposals(avis('hrv-low', 3, 1), [], TODAY)).toEqual([]); // 4 avis
    expect(tuningProposals(avis('hrv-low', 2, 3), [], TODAY)).toEqual([]); // 2 « Fausse alerte »
    expect(tuningProposals(avis('hrv-low', 3, 5), [], TODAY)).toEqual([]); // 3 sur 8 = 37 %
    expect(tuningProposals(avis('hrv-low', 3, 4), [], TODAY)).toHaveLength(1); // 3 sur 7 = 43 %
  });
  it('les « Pas utile » ne comptent pas comme « Fausse alerte »', () => {
    expect(tuningProposals(avis('sleep-short', 2, 0, TODAY, 3), [], TODAY)).toEqual([]);
  });
  it('une alerte qu’on ne peut pas assouplir n’est jamais proposée', () => {
    expect(tuningProposals(avis('illness-or-stress', 5, 0), [], TODAY)).toEqual([]);
  });
  it('les avis de plus de 60 jours ne comptent pas', () => {
    expect(tuningProposals(avis('protein-low', 3, 2, addDays(TODAY, -60)), [], TODAY)).toEqual([]);
  });
});

describe('décisions', () => {
  const adjusted = [decision({ rule: 'resting-hr-high', day: '2026-11-01' })];

  it('après « Ajuster », le cran en vigueur monte d’un cran', () => {
    expect(currentLevels(adjusted)).toEqual({ 'resting-hr-high': 1 });
  });
  it('pas de nouvelle proposition avant 30 jours, et seuls les avis donnés après la décision comptent', () => {
    // Avis donnés avant l'ajustement : jamais recomptés.
    const before = avis('resting-hr-high', 5, 0, '2026-10-31');
    expect(tuningProposals(before, adjusted, TODAY)).toEqual([]);
    // Nouveaux avis, mais moins de 30 jours après la décision.
    const after = avis('resting-hr-high', 5, 0, '2026-11-20');
    expect(tuningProposals(after, adjusted, '2026-11-20')).toEqual([]);
    // 30 jours passés : proposition du cran suivant.
    expect(tuningProposals(after, adjusted, '2026-12-01')).toEqual([
      { rule: 'resting-hr-high', total: 5, falseAlarm: 5, fromLevel: 1, toLevel: 2, from: 6, to: 7 },
    ]);
    expect(nextTuningDay('resting-hr-high', adjusted)).toBe('2026-12-01');
  });
  it('au plus 2 crans au-dessus du seuil d’origine', () => {
    const twice = [...adjusted, decision({ rule: 'resting-hr-high', day: '2026-11-05', fromLevel: 1, toLevel: 2 })];
    expect(tuningProposals(avis('resting-hr-high', 5, 0), twice, TODAY)).toEqual([]);
    expect(forcedProposal('resting-hr-high', [], twice, TODAY)).toBeNull();
  });
  it('« Garder tel quel » : seuil inchangé, pas de nouvelle proposition pendant 30 jours', () => {
    const kept = [decision({ rule: 'sleep-short', day: '2026-11-20', kind: 'keep', toLevel: 0 })];
    expect(currentLevels(kept)).toEqual({});
    expect(tuningProposals(avis('sleep-short', 5, 0), kept, TODAY)).toEqual([]);
  });
  it('« Rétablir l’ancien seuil » : retour au cran d’avant, l’alerte quitte « Alertes ajustées »', () => {
    expect(adjustedAlerts(adjusted)).toEqual([
      { rule: 'resting-hr-high', adjustment: adjusted[0], from: 5, to: 6, nextDay: '2026-12-01' },
    ]);
    const restored = [...adjusted, decision({ rule: 'resting-hr-high', day: '2026-11-10', kind: 'restore', fromLevel: 1, toLevel: 0, total: 0, falseAlarm: 0 })];
    expect(currentLevels(restored)).toEqual({});
    expect(adjustedAlerts(restored)).toEqual([]);
  });
});

describe('proposition forcée (bouton de test de l’APK de développement)', () => {
  it('ignore le seuil d’avis et garde les vrais comptages', () => {
    expect(forcedProposal('bedtime-irregular', avis('bedtime-irregular', 0, 2), [], TODAY)).toEqual({
      rule: 'bedtime-irregular',
      total: 2,
      falseAlarm: 0,
      fromLevel: 0,
      toLevel: 1,
      from: 90,
      to: 105,
    });
  });
});

describe('textes de la carte', () => {
  it('seuil avant → après en mots, sans faute de charte', () => {
    expect(ALERT_TUNING.change('sleep-short', 360, 345, 7)).toBe('Seuil : moins de 6 h par nuit → moins de 5 h 45 par nuit');
    expect(ALERT_TUNING.change('hrv-low', 1, 1.25, 7)).toBe('Seuil : 1 écart-type sous ta moyenne → 1,25 écart-type sous ta moyenne');
    expect(ALERT_TUNING.proposalLabel('hrv-low')).toBe('Ajuster l’alerte HRV basse ?');
    expect(ALERT_TUNING.proposalLabel('sleep-short')).toBe('Ajuster l’alerte sommeil court ?');
    const texts = [
      ALERT_TUNING.finding(3, 5, 60),
      ALERT_TUNING.testFinding(0, 2),
      ALERT_TUNING.change('resting-hr-high', 5, 6, 7),
      ALERT_TUNING.change('bedtime-irregular', 90, 105, 7),
      ALERT_TUNING.change('protein-low', 3, 4, 7),
      ALERT_TUNING.adjustedOn('08/12', 3, 5),
    ];
    for (const t of texts) expect(textProblems(t)).toEqual([]);
  });
});
