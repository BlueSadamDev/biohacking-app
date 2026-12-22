// Analyses et liens observés, partagés par Tendances (le résultat mis en avant), « Toutes les découvertes » et
// « Analyses en préparation ». Les deux lectures sont séparées : l'une peut échouer sans masquer l'autre.

import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { isCoachAvailable } from '@/coach/availability';
import { loadDiscoveryHistory, loadLatestAnalysisRun } from '@/db/analyses';
import { getUserSettings } from '@/db/appSettings';
import { loadCorrelations } from '@/db/trendsData';
import { researchFor } from '@/domain/coachResearch';
import type { Link } from '@/domain/correlations';
import { discoveryJourneys, insightsOf, type InsightCard, type Journey } from '@/domain/insights';
import { INSIGHTS } from '@/domain/texts/insights';
import { plainText } from '@/domain/texts/markup';

import type { WhyRequest } from './CoachViews';
import { insightFacts } from './InsightViews';
import { useHealthData } from './useHealthData';

export type InsightsState = {
  /** null : analyses pas encore calculées. */
  insights: ReturnType<typeof insightsOf> | null;
  followed: Journey[];
  disappeared: Journey[];
  caloriesKcal: number | null;
};

async function loadInsights(): Promise<InsightsState> {
  const [run, history, user] = await Promise.all([loadLatestAnalysisRun(), loadDiscoveryHistory(), getUserSettings()]);
  return {
    insights: run ? insightsOf(run.results) : null,
    ...discoveryJourneys(history, run?.results),
    caloriesKcal: user.caloriesKcal,
  };
}

/** `links: false` : sans le calcul des liens observés (écran « Analyses en préparation »). */
export function useInsights({ links: withLinks = true }: { links?: boolean } = {}) {
  const { nights } = useHealthData();
  const [state, setState] = useState<InsightsState | null>(null);
  const [error, setError] = useState(false);
  const [links, setLinks] = useState<Link[] | null>(null);
  const [linksError, setLinksError] = useState(false);
  /** Coach activé et modèle installé : liens « Pourquoi ? ». */
  const [coach, setCoach] = useState(false);

  const refresh = useCallback(() => {
    loadInsights()
      .then((s) => {
        setState(s);
        setError(false);
      })
      .catch(() => setError(true));
    if (!withLinks) return;
    loadCorrelations()
      .then((r) => {
        setLinks(r.links);
        setLinksError(false);
      })
      .catch(() => setLinksError(true));
  }, [withLinks]);
  useFocusEffect(refresh);
  // Après une synchro (nouvelles nuits), on recalcule.
  useEffect(refresh, [nights, refresh]);
  useFocusEffect(
    useCallback(() => {
      isCoachAvailable()
        .then(setCoach)
        .catch(() => setCoach(false));
    }, []),
  );
  return { state, error, links, linksError, coach };
}

/** « Pourquoi ? » d'une analyse. */
export function whyInsight(card: InsightCard): WhyRequest {
  return {
    task: { kind: 'why-insight', facts: insightFacts(card), research: researchFor(card.id, card.unexpected) },
    date: null,
    title: INSIGHTS.name(card.id),
  };
}

/** « Pourquoi ? » d'un lien observé. */
export function whyLink(link: Link): WhyRequest {
  const sentence = plainText(link.sentence);
  return { task: { kind: 'why-link', sentence }, date: null, title: sentence };
}
