// Affichage des analyses (lot 5c, étape 2 ; F9 du cahier des charges). Calculs purs, sans texte.
// - Tendances, « Ce que tes données montrent » : une carte par analyse calculée dont au moins une
//   estimation a une certitude « moyenne » ou « forte » ; les autres analyses vont sur la ligne
//   « En préparation » (jours manquants, ce qui manque, ou encore incertaine).
// - Écran Découvertes : parcours de chaque lien (les dates où son état change), tiré de la table
//   `discovery`, en deux groupes « Suivis » et « Disparus ».

import type { AnalysisEstimate, AnalysisId, AnalysisResult, LinkedHabits } from './analyses';
import type { Link } from './correlations';
import type { Discovery, DiscoveryStatus } from './discoveries';

export type InsightCard = {
  id: AnalysisId;
  days: number;
  /** Jours « oui » (comportements et séances tardives) ; null si sans objet ou calcul ancien. */
  yes: number | null;
  /** Estimations assez sûres, la plus sûre d'abord. */
  items: AnalysisEstimate[];
  /** Au moins une estimation affichée va contre la recherche : mention « à confirmer » à la place de l'action. */
  unexpected: boolean;
};

export type PendingInsight =
  | { id: AnalysisId; kind: 'days'; have: number; need: number }
  | { id: AnalysisId; kind: 'weighings' | 'yes' | 'no'; have: number; need: number }
  | { id: AnalysisId; kind: 'none-concerned' | 'profile' | 'load' | 'range' | 'uncertain' };

const RANK = { forte: 2, moyenne: 1, faible: 0 } as const;

const sureEnough = (e: AnalysisEstimate) => e.certainty !== 'faible';

/** Cartes à afficher et analyses en préparation, dans l'ordre de la liste fermée des analyses. */
export function insightsOf(results: readonly AnalysisResult[]): {
  cards: InsightCard[];
  pending: PendingInsight[];
  /** Lot 6b : habitudes inséparables, une carte à la place de leurs effets. */
  linked: LinkedHabits[];
} {
  const cards: InsightCard[] = [];
  const pending: PendingInsight[] = [];
  for (const r of results) {
    const items = r.status === 'computed' ? r.estimates.filter((e) => sureEnough(e) && !e.linkedWith) : [];
    if (items.length > 0) {
      // Tri stable : à certitude égale, l'ordre des estimations de l'analyse est gardé.
      const sorted = [...items].sort((a, b) => RANK[b.certainty] - RANK[a.certainty]);
      cards.push({ id: r.id, days: r.days, yes: r.yes ?? null, items: sorted, unexpected: sorted.some((e) => e.unexpected) });
    } else if (!(r.estimates.length > 0 && r.estimates.every((e) => e.linkedWith))) pending.push(pendingOf(r));
  }
  const linked = new Map(results.flatMap((r) => r.linked ?? []).map((p) => [p.habits.join(), p]));
  return { cards, pending, linked: [...linked.values()] };
}

function pendingOf(r: AnalysisResult): PendingInsight {
  if (r.blocked) return { id: r.id, kind: r.blocked };
  if (r.status === 'computed') return { id: r.id, kind: 'uncertain' };
  // Des jours étudiés, mais aucun « oui » : rien à comparer (« aucun soir concerné »).
  if (r.yes === 0 && r.days > 0) return { id: r.id, kind: 'none-concerned' };
  if (r.missing) return { id: r.id, kind: r.missing.kind, have: r.missing.have, need: r.missing.need };
  return { id: r.id, kind: 'days', have: r.days, need: r.required };
}

export type Highlight = { kind: 'insight'; card: InsightCard } | { kind: 'link'; link: Link };

/**
 * Le résultat mis en avant dans Tendances (refonte, étape 3) : analyse nette, sinon analyse probable, sinon le lien
 * observé le plus fort (`links` est déjà trié). Un résultat contraire à la recherche n'est jamais mis en avant.
 */
export function highlightOf(cards: readonly InsightCard[], links: readonly Link[]): Highlight | null {
  const expected = cards.filter((c) => !c.unexpected);
  const card = expected.find((c) => c.items[0].certainty === 'forte') ?? expected[0];
  if (card) return { kind: 'insight', card };
  return links.length > 0 ? { kind: 'link', link: links[0] } : null;
}

// ---------------------------------------------------------------------------
// Découvertes
// ---------------------------------------------------------------------------

export type JourneyStep = { day: string; status: DiscoveryStatus };

export type Journey = {
  /** « alcohol-caffeine:alcoholHrv ». */
  key: string;
  analysis: string;
  estimateKey: string;
  status: DiscoveryStatus;
  /** Va contre la recherche d'après le dernier calcul des analyses. */
  unexpected: boolean;
  /** Dates où l'état change, de la plus ancienne à la plus récente (premier calcul compris). */
  steps: JourneyStep[];
  /** Dernière estimation connue (un lien disparu garde celle d'avant sa disparition). */
  last: { estimate: number; low: number; high: number } | null;
};

const ORDER: Record<DiscoveryStatus, number> = { confirmed: 0, probable: 1, observed: 2, disappeared: 3 };

/**
 * Parcours de chaque lien à partir de toutes les lignes de l'historique (dans n'importe quel ordre).
 * `latest` : dernier calcul des analyses, pour signaler un lien de sens inattendu.
 */
export function discoveryJourneys(
  rows: readonly Discovery[],
  latest: readonly AnalysisResult[] = [],
): { followed: Journey[]; disappeared: Journey[] } {
  const unexpected = new Set(latest.flatMap((r) => r.estimates.filter((e) => e.unexpected).map((e) => `${r.id}:${e.key}`)));
  const byKey = new Map<string, Discovery[]>();
  for (const row of rows) byKey.set(row.key, [...(byKey.get(row.key) ?? []), row]);

  const journeys: Journey[] = [];
  for (const [key, list] of byKey) {
    const sorted = [...list].sort((a, b) => a.day.localeCompare(b.day));
    const steps: JourneyStep[] = [];
    for (const r of sorted) if (steps[steps.length - 1]?.status !== r.status) steps.push({ day: r.day, status: r.status });
    const withValue = [...sorted].reverse().find((r) => r.estimate !== null && r.low !== null && r.high !== null);
    const [analysis, estimateKey = ''] = key.split(':');
    journeys.push({
      key,
      analysis,
      estimateKey,
      status: sorted[sorted.length - 1].status,
      unexpected: unexpected.has(key),
      steps,
      last: withValue ? { estimate: withValue.estimate!, low: withValue.low!, high: withValue.high! } : null,
    });
  }
  // État le plus solide d'abord, puis le changement le plus récent.
  journeys.sort((a, b) => ORDER[a.status] - ORDER[b.status] || lastChange(b).localeCompare(lastChange(a)) || a.key.localeCompare(b.key));
  return { followed: journeys.filter((j) => j.status !== 'disappeared'), disappeared: journeys.filter((j) => j.status === 'disappeared') };
}

const lastChange = (j: Journey) => j.steps[j.steps.length - 1]?.day ?? '';
