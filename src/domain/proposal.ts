// Prochaine expérience proposée (lot 6b, étape 1 ; F13 du cahier des charges). Calcul pur : à partir des
// analyses « à conditions égales » et des liens observés, le soupçon le plus solide qu'une expérience de la
// liste F11 peut vérifier. Rien n'est lancé ici.

import type { AnalysisId, AnalysisResult, Certainty } from './analyses';
import type { Link } from './correlations';
import { addDays } from './dates';
import type { Experiment, ExperimentKind, Metric } from './experiments';
import { periodOn, type Period } from './periods';
import { SETTINGS, type Settings } from './settings';

/** Mesure que le comportement semble dégrader (`score` : lien observé sur le score de récupération). */
export type ProposalMetric = Metric | 'score';

/** « Pas maintenant » : comportement écarté, et le jour où il l'a été. */
export type Skip = { kind: ExperimentKind; day: string };

export type ProposalInputs = {
  results: readonly AnalysisResult[];
  links: readonly Link[];
  experiments: readonly Experiment[];
  skips: readonly Skip[];
  periods: readonly Period[];
  today: string;
};

export type Proposal = {
  kind: ExperimentKind;
  metric: ProposalMetric;
  certainty: Certainty;
  /** Analyse : jours étudiés (dont « oui » s'ils sont connus) ; lien observé : jours comparés. */
  source: 'analysis' | 'link';
  days: number;
  yes: number | null;
  /** Cartes qui portent ce soupçon (Découvertes, Tendances). */
  analyses: AnalysisId[];
  links: string[];
};

/** Estimation d'analyse → comportement, mesure, sens défavorable. */
const ESTIMATES: Record<string, { kind: ExperimentKind; metric: Metric; bad: 1 | -1 }> = {
  alcoholHrv: { kind: 'alcohol', metric: 'hrv', bad: -1 },
  alcoholNightHr: { kind: 'alcohol', metric: 'nightHr', bad: 1 },
  alcoholSleep: { kind: 'alcohol', metric: 'sleep', bad: -1 },
  caffeineSleep: { kind: 'caffeine', metric: 'sleep', bad: -1 },
  caffeineHrv: { kind: 'caffeine', metric: 'hrv', bad: -1 },
  lateMealNightHr: { kind: 'late-meal', metric: 'nightHr', bad: 1 },
  lateMealHrv: { kind: 'late-meal', metric: 'hrv', bad: -1 },
  lateSessionSleep: { kind: 'late-session', metric: 'sleep', bad: -1 },
  lateSessionHrv: { kind: 'late-session', metric: 'hrv', bad: -1 },
  screenBedtime: { kind: 'screen', metric: 'bedtime', bad: 1 },
  screenSleep: { kind: 'screen', metric: 'sleep', bad: -1 },
};

/** Lien observé → comportement et mesure ; null si aucune expérience ne le vérifie. */
function linkTarget(id: string): { kind: ExperimentKind; metric: ProposalMetric } | null {
  if (id === 'late-session-hrv') return { kind: 'late-session', metric: 'hrv' };
  const [type, behavior, metric] = id.split(':');
  if (type !== 'behavior' || (metric !== 'hrv' && metric !== 'sleep' && metric !== 'score')) return null;
  const kinds: Record<string, ExperimentKind> = { alcohol: 'alcohol', caffeine: 'caffeine', screen: 'screen', 'late-meal': 'late-meal' };
  return kinds[behavior] ? { kind: kinds[behavior], metric } : null;
}

const RANK: Record<Certainty, number> = { forte: 2, moyenne: 1, faible: 0 };

type Signal = Omit<Proposal, 'analyses' | 'links'> & { analysis?: AnalysisId; link?: string };

function signals(input: ProposalInputs, settings: Settings): Signal[] {
  const list: Signal[] = [];
  for (const r of input.results) {
    if (r.status !== 'computed') continue;
    for (const e of r.estimates) {
      const target = ESTIMATES[e.key];
      // Le soupçon doit venir de mes données : effet défavorable avec et sans la valeur de départ.
      if (!target || e.data === undefined || e.data * target.bad <= 0 || e.estimate * target.bad <= 0) continue;
      const sd = (e.high - e.low) / 3.92;
      if (Math.abs(e.estimate) <= settings.experiments.proposal.minSignal * sd) continue;
      list.push({ kind: target.kind, metric: target.metric, certainty: e.certainty, source: 'analysis', days: r.days, yes: r.yes ?? null, analysis: r.id });
    }
  }
  for (const l of input.links) {
    const target = linkTarget(l.id);
    if (!target || l.favorable) continue;
    list.push({ ...target, certainty: 'moyenne', source: 'link', days: l.days, yes: null, link: l.id });
  }
  return list;
}

/** Comportement déjà vérifié récemment, écarté ou arrêté. */
function isSetAside(kind: ExperimentKind, input: ProposalInputs, settings: Settings): boolean {
  const { repeatAfterDays, skipDays } = settings.experiments.proposal;
  const recent = (day: string, days: number) => day > addDays(input.today, -days);
  return (
    input.skips.some((s) => s.kind === kind && recent(s.day, skipDays)) ||
    input.experiments.some(
      (e) => e.kind === kind && e.end !== null && recent(e.end, e.status === 'stopped' ? skipDays : repeatAfterDays),
    )
  );
}

/** La proposition du jour, ou null (expérience en cours, période, aucun soupçon). */
export function proposeExperiment(input: ProposalInputs, settings: Settings = SETTINGS): Proposal | null {
  if (input.experiments.some((e) => e.status === 'running') || periodOn(input.today, input.periods)) return null;
  const all = signals(input, settings).filter((s) => !isSetAside(s.kind, input, settings));
  const order = settings.experiments.kinds;
  // Certitude la plus haute, puis le plus de jours, puis l'ordre de la liste F11.
  all.sort((a, b) => RANK[b.certainty] - RANK[a.certainty] || b.days - a.days || order.indexOf(a.kind) - order.indexOf(b.kind));
  const best = all[0];
  if (!best) return null;
  const same = all.filter((s) => s.kind === best.kind);
  const { analysis: _analysis, link: _link, ...shown } = best;
  return {
    ...shown,
    analyses: [...new Set(same.flatMap((s) => (s.analysis ? [s.analysis] : [])))],
    links: [...new Set(same.flatMap((s) => (s.link ? [s.link] : [])))],
  };
}
