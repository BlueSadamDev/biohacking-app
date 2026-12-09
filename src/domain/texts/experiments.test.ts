// Textes des expériences (lot 5e, étape 2) : consignes, carte de résultat, comptages. Données fictives.

import type { ExperimentResult, RemovedCounts } from '../experiments';
import { textProblems } from './guard';
import {
  clock,
  countsText,
  EXPERIMENT_NOTIFICATION,
  instruction,
  JOURNAL_EXPERIMENT,
  removedText,
  resultCard,
  resultPill,
} from './experiments';

const NONE: RemovedCounts = { 'not-followed': 0, unknown: 0, period: 0, 'no-session': 0, 'no-measure': 0 };

function computed(overrides: Partial<Extract<ExperimentResult, { status: 'computed' }>> = {}): ExperimentResult {
  return {
    status: 'computed',
    metric: 'sleep',
    effect: -25,
    withMean: -12,
    withoutMean: 13,
    low: -40,
    high: -10,
    p: 0.01,
    minEffect: 15,
    certainty: 'strong',
    unexpected: false,
    fragile: false,
    withDays: 9,
    withoutDays: 10,
    removed: NONE,
    info: [],
    ...overrides,
  };
}

describe('consignes', () => {
  it('donne la consigne du jour, la partie qui change en relief', () => {
    expect(instruction('caffeine', 14, 'with', 'today')).toBe('Aujourd’hui : *un café entre 14 h et 16 h*.');
    expect(instruction('caffeine', 14, 'without', 'today')).toBe('Aujourd’hui : *aucune caféine après 14 h*.');
    expect(instruction('caffeine', 12, 'without', 'yesterday')).toBe('Hier : aucune caféine après 12 h.');
    expect(instruction('screen', null, 'without', 'rule')).toBe('*Aucun écran après 21 h*.');
  });

  it('alcool : jamais une incitation ; séance tardive : seulement l’heure de la séance', () => {
    expect(instruction('alcohol', null, 'with', 'today')).toContain('si tu en as envie');
    expect(instruction('alcohol', null, 'with', 'today')).toContain('2 au plus');
    expect(instruction('late-session', null, 'with', 'today')).toBe(
      'Si tu fais une séance intense aujourd’hui : *finis-la moins d’une heure avant ton coucher*.',
    );
    expect(instruction('late-session', null, 'without', 'today')).toContain('au moins 3 h avant ton coucher');
  });

  it('notification et récap en texte nu', () => {
    expect(EXPERIMENT_NOTIFICATION.body('caffeine', 14, 'without')).toBe('Aujourd’hui : aucune caféine après 14 h.');
    expect(EXPERIMENT_NOTIFICATION.recap('screen', null, 'with')).toBe('Expérience : Aujourd’hui : écran comme d’habitude après 21 h.');
  });

  it('heures en français', () => {
    expect(clock(14 * 60)).toBe('14 h');
    expect(clock(13 * 60 + 30)).toBe('13 h 30');
  });
});

describe('carte de résultat', () => {
  it('net et défavorable : constat chiffré, fourchette, certitude, action', () => {
    const card = resultCard('caffeine', 14, computed(), false);
    expect(card.finding).toBe('Les jours avec un café entre 14 h et 16 h, tu as dormi *25 min de moins*.');
    expect(card.range).toBe('Entre 10 et 40 min, comparé aux jours sans.');
    expect(card.certainty).toBe('C’est net sur tes données.');
    expect(card.action).toBe('*Garde la caféine pour avant 14 h.*');
    expect(card.pill).toBe('Net');
  });

  it('pas d’effet notable : un résultat à part entière', () => {
    const card = resultCard('screen', null, computed({ metric: 'bedtime', certainty: 'no-effect', effect: 2, low: -6, high: 8 }), false);
    expect(card.finding).toBe('Les soirs avec écran après 21 h, ton heure du coucher *ne change pas* de façon notable.');
    expect(card.certainty).toBe('Pas d’effet notable chez toi sur cette période.');
    expect(card.range).toBe('Entre −6 et +8 min, comparé aux jours sans.');
  });

  it('contraire à la recherche : encadré « à confirmer » à la place de l’action', () => {
    const card = resultCard('alcohol', null, computed({ metric: 'hrv', effect: 4, low: 1, high: 7, certainty: 'probable', unexpected: true }), false);
    expect(card.pill).toBe('Probable · inattendu');
    expect(card.action).toBeNull();
    expect(card.warnings).toEqual(['Contraire à ce que dit la recherche : à confirmer.']);
  });

  it('pas assez de jours : propose de prolonger une seule fois', () => {
    const r: ExperimentResult = { status: 'not-enough', withDays: 5, withoutDays: 7, removed: NONE };
    expect(resultCard('caffeine', 14, r, true).action).toBe('*Prolonge de 10 jours* pour atteindre le minimum.');
    expect(resultCard('caffeine', 14, r, false).action).toContain('Relance');
    expect(resultPill('finished', r).label).toBe('Pas assez de jours');
    expect(resultPill('stopped', null).label).toBe('Arrêtée');
  });

  it('résultat fragile signalé', () => {
    expect(resultCard('caffeine', 14, computed({ fragile: true }), false).warnings).toEqual([
      'Résultat fragile : plus d’un quart des jours ont été retirés.',
    ]);
  });

  it('chaque texte respecte la charte', () => {
    const cards = [
      resultCard('caffeine', 14, computed(), false),
      resultCard('late-meal', null, computed({ metric: 'nightHr', effect: 2.4, low: 1, high: 3.5 }), false),
      resultCard('late-session', null, computed({ certainty: 'inconclusive' }), false),
    ];
    for (const c of cards) for (const t of [c.finding, c.range, c.certainty, c.action ?? '', ...c.warnings]) expect(textProblems(t)).toEqual([]);
  });
});

describe('comptages', () => {
  it('accorde et détaille les jours retirés', () => {
    expect(removedText(NONE)).toBe('');
    expect(countsText(4, 3, { ...NONE, 'not-followed': 1 })).toBe('Jours valables : 4 avec, 3 sans · 1 retiré (consigne non suivie)');
    expect(removedText({ ...NONE, 'not-followed': 2, period: 1 })).toBe('3 retirés (2 consigne non suivie, 1 période)');
  });

  it('ligne d’aide du journal', () => {
    expect(JOURNAL_EXPERIMENT.help({ kind: 'behavior', name: 'Caféine après 14 h', checked: true })).toBe(
      'Rempli parce que « Caféine après 14 h » est cochée : corrige-le si besoin.',
    );
    expect(JOURNAL_EXPERIMENT.help(null)).toBe('Réponds pour que ce jour compte dans l’expérience.');
  });
});
