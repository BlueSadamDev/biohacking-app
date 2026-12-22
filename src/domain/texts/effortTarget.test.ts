// Textes de la cible d'effort (fiche L17, charte des textes). Données FICTIVES.

import type { EffortTarget } from '../effortTarget';
import { textProblems } from './guard';
import {
  EFFORT_TARGET,
  effortTargetConstat,
  effortTargetDetail,
  effortTargetProgress,
  effortTargetCheckLines,
  effortTargetRecapLine,
} from './effortTarget';
import { plainText } from './markup';

type Ok = Extract<EffortTarget, { state: 'ok' }>;
const target = (patch: Partial<Ok> = {}): Ok => ({
  state: 'ok',
  low: 60,
  high: 90,
  done: 0,
  minutesLow: 50,
  minutesHigh: 75,
  progress: 'none',
  band: 'high',
  score: 80,
  capped: false,
  gaugeMax: 120,
  detail: { base: 60, acuteYesterday: 60, factors: [1, 1.5], cap: 170, rawLow: 60, rawHigh: 90, rawDone: 0, perModerateMinute: 1.2 },
  ...patch,
});

const SAMPLES: Ok[] = [
  target(),
  target({ band: 'mid', low: 35, high: 60 }),
  target({ band: 'low', low: 0, high: 30, minutesLow: 0, minutesHigh: 25 }),
  target({ capped: true, low: 40, high: 45 }),
  target({ capped: true, low: 0, high: 0, minutesLow: 0, minutesHigh: 0 }),
  target({ done: 70, progress: 'within' }),
  target({ done: 100, progress: 'above' }),
];

function allTexts(): string[] {
  const out: string[] = [];
  for (const value of Object.values(EFFORT_TARGET)) {
    if (typeof value === 'string') out.push(value);
    else if (typeof value === 'function') out.push((value as (...n: number[]) => string)(35, 60, 90));
    else out.push(...Object.values(value as Record<string, string>));
  }
  for (const t of SAMPLES) {
    out.push(effortTargetConstat(t), effortTargetDetail(t), effortTargetProgress(t) ?? '', effortTargetRecapLine(t) ?? '');
  }
  return out.filter(Boolean);
}

describe('charte des textes de la cible d’effort (fiche L17)', () => {
  it('aucun problème de la charte', () => {
    for (const text of allTexts()) expect([text, textProblems(text)]).toEqual([text, []]);
  });

  it('jamais « objectif » ni « à atteindre », sauf dans la phrase de prudence', () => {
    for (const text of allTexts().filter((t) => t !== EFFORT_TARGET.prudence)) {
      expect(text).not.toMatch(/objectif|à atteindre/i);
    }
    expect(EFFORT_TARGET.prudence).toBe('Un repère de prudence, pas un objectif à atteindre.');
  });

  it('ni risque de blessure, ni « ratio »', () => {
    for (const text of allTexts()) expect(text).not.toMatch(/bless|risque|\bratios?\b/i);
  });
});

describe('phrases de la carte et du récap', () => {
  it('fourchette, minutes et raison', () => {
    expect(plainText(effortTargetConstat(target()))).toBe('Vise entre 60 et 90 de charge aujourd’hui.');
    expect(effortTargetDetail(target())).toBe(
      'Environ 50 à 75 min d’effort modéré. Ta récupération est bonne : un peu plus que ton rythme habituel reste raisonnable.',
    );
  });

  it('score bas : « au plus »', () => {
    const t = target({ band: 'low', low: 0, high: 30, minutesLow: 0, minutesHigh: 25 });
    expect(plainText(effortTargetConstat(t))).toBe('Vise 30 au plus de charge aujourd’hui.');
    expect(effortTargetRecapLine(t)).toBe('Cible d’effort : 30 au plus (environ 25 min d’effort modéré au plus).');
  });

  it('plafond à 0 : repos ou effort très léger', () => {
    const t = target({ capped: true, low: 0, high: 0, minutesLow: 0, minutesHigh: 0 });
    expect(plainText(effortTargetConstat(t))).toBe('Tu as beaucoup forcé ces derniers jours : repos ou effort très léger aujourd’hui.');
    // Le conseil du jour dit déjà « repos » : pas de ligne en double dans la notification.
    expect(effortTargetRecapLine(t)).toBeNull();
  });

  it('avancement : rien en dessous, une phrase dans la fourchette et au-dessus', () => {
    expect(effortTargetProgress(target({ done: 35, progress: 'below' }))).toBeNull();
    expect(plainText(effortTargetProgress(target({ progress: 'within' })) ?? '')).toBe('Tu es dans ta fourchette du jour.');
    expect(effortTargetProgress(target({ progress: 'above' }))).toContain('dépassé le haut');
  });

  it('récap du matin : ligne nue, rien sans cible', () => {
    expect(effortTargetRecapLine(target())).toBe('Cible d’effort : 60 à 90 (environ 50 à 75 min d’effort modéré).');
    expect(effortTargetRecapLine({ state: 'no-score' })).toBeNull();
    expect(effortTargetRecapLine(null)).toBeNull();
  });
});

describe('carte de Contrôle des données', () => {
  it('détail du calcul en texte nu', () => {
    expect(effortTargetCheckLines(target({ capped: true }))).toEqual([
      'Charge habituelle par jour (hier) : 60.',
      'Charge récente par jour (hier) : 60.',
      'Score 80, tranche haute : coefficients 1 à 1,5.',
      'Plafond : 170 (appliqué).',
      'Cible : 60 à 90, affichée 60 à 90.',
      'Déjà fait aujourd’hui : 0.',
      'Charge d’une minute d’effort modéré : 1,2.',
    ]);
  });

  it('raison de l’absence de cible', () => {
    expect(effortTargetCheckLines({ state: 'calibrating', days: 12, required: 28 })).toEqual(['Pas de cible : calibration 12 / 28.']);
    expect(effortTargetCheckLines(null)).toEqual(['Cible pas encore calculée.']);
  });
});
