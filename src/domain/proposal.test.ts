// Expérience proposée (lot 6b) : quel soupçon est retenu, et quand rien n'est proposé. Données fictives.

import type { AnalysisEstimate, AnalysisResult, Certainty } from './analyses';
import type { Link } from './correlations';
import type { Experiment } from './experiments';
import { proposeExperiment, type ProposalInputs } from './proposal';
import { PROPOSAL } from './texts/experiments';

const TODAY = '2026-12-20';

/** `data` : effet des seules données ; fourchette de ± 2 autour de l'estimation (écart-type ≈ 1). */
const est = (key: string, value: number, certainty: Certainty = 'faible', data = value): AnalysisEstimate => ({
  key,
  estimate: value,
  low: value - 1.96,
  high: value + 1.96,
  certainty,
  unexpected: false,
  data,
});
const result = (id: AnalysisResult['id'], estimates: AnalysisEstimate[], days = 40): AnalysisResult => ({
  id,
  sheet: 'L',
  status: 'computed',
  days,
  yes: 12,
  required: 30,
  unexpected: false,
  estimates,
});
const link = (id: string, favorable = false, days = 30) => ({ id, favorable, days }) as Link;
const experiment = (kind: Experiment['kind'], status: Experiment['status'], end: string | null) =>
  ({ kind, status, end }) as Experiment;
const inputs = (more: Partial<ProposalInputs>): ProposalInputs => ({
  results: [],
  links: [],
  experiments: [],
  skips: [],
  periods: [],
  today: TODAY,
  ...more,
});
const meal = result('late-meal', [est('lateMealNightHr', 2)]);

describe('expérience proposée', () => {
  it('propose le comportement qui semble gêner la nuit, avec ses cartes', () => {
    const p = proposeExperiment(inputs({ results: [meal] }));
    expect(p).toMatchObject({ kind: 'late-meal', metric: 'nightHr', source: 'analysis', days: 40, yes: 12, analyses: ['late-meal'] });
    expect(PROPOSAL.finding(p!.kind, p!.metric)).toContain('*semble accélérer ton cœur la nuit*');
  });

  it('ignore un effet favorable, trop faible, venu de la seule valeur de départ ou d’un calcul ancien', () => {
    const old = { ...est('lateMealNightHr', 2), data: undefined };
    for (const e of [est('lateMealNightHr', -2), est('lateMealNightHr', 0.8), est('lateMealNightHr', 2, 'faible', -0.5), old]) {
      expect(proposeExperiment(inputs({ results: [result('late-meal', [e])] }))).toBeNull();
    }
    expect(proposeExperiment(inputs({ links: [link('behavior:alcohol:hrv', true), link('load-hrv')] }))).toBeNull();
  });

  it('retient la certitude la plus haute (un lien compte comme « probable »), puis le plus de jours', () => {
    const alcohol = result('alcohol-caffeine', [est('alcoholHrv', -3)], 60);
    expect(proposeExperiment(inputs({ results: [meal, alcohol] }))!.kind).toBe('alcohol');
    const linked = proposeExperiment(inputs({ results: [meal, alcohol], links: [link('behavior:caffeine:sleep')] }));
    expect(linked).toMatchObject({ kind: 'caffeine', source: 'link', certainty: 'moyenne', links: ['behavior:caffeine:sleep'] });
    const sure = result('late-meal', [est('lateMealNightHr', 3, 'forte')], 31);
    expect(proposeExperiment(inputs({ results: [sure, alcohol], links: [link('behavior:caffeine:sleep')] }))!.kind).toBe('late-meal');
  });

  it('ne propose rien pendant une expérience ou une période', () => {
    expect(proposeExperiment(inputs({ results: [meal], experiments: [experiment('screen', 'running', null)] }))).toBeNull();
    const periods = [{ id: 'p1', type: 'sick' as const, label: null, start: '2026-12-19', end: null }];
    expect(proposeExperiment(inputs({ results: [meal], periods }))).toBeNull();
  });

  it('met de côté 60 jours après « Pas maintenant » ou un arrêt, 6 mois après une expérience terminée', () => {
    const blocked = (more: Partial<ProposalInputs>) => proposeExperiment(inputs({ results: [meal], ...more })) === null;
    expect(blocked({ skips: [{ kind: 'late-meal', day: '2026-10-22' }] })).toBe(true); // 59 jours
    expect(blocked({ skips: [{ kind: 'late-meal', day: '2026-10-21' }] })).toBe(false); // 60 jours
    expect(blocked({ experiments: [experiment('late-meal', 'stopped', '2026-11-20')] })).toBe(true);
    expect(blocked({ experiments: [experiment('late-meal', 'stopped', '2026-09-01')] })).toBe(false);
    expect(blocked({ experiments: [experiment('late-meal', 'finished', '2026-07-01')] })).toBe(true);
    expect(blocked({ experiments: [experiment('late-meal', 'finished', '2026-06-01')] })).toBe(false);
  });

  it('propose le suivant quand le premier est écarté', () => {
    const alcohol = result('alcohol-caffeine', [est('alcoholHrv', -3, 'moyenne')]);
    const p = proposeExperiment(inputs({ results: [meal, alcohol], skips: [{ kind: 'alcohol', day: TODAY }] }));
    expect(p!.kind).toBe('late-meal');
  });
});
