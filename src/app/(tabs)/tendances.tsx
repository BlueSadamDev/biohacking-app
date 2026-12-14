// Onglet Tendances (DESIGN.md, « Écrans du lot 3 » et « Écrans du lot 5c »).
// « Calculé sur tes 90 derniers jours » + « Ce que tes données disent », pastilles vers les détails
// (HRV, FC au repos, Sommeil, Poids), « Ce que tes données montrent » (analyses assez sûres, ligne
// « En préparation », lien vers Découvertes, lien vers Mes expériences (lot 5e), rappel), « Liens observés » (3 au plus, du plus fort au
// plus faible), puis la mention en bas. Sans lien fiable : « Pas encore assez de données… ».

import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { ChevronRow } from '@/components/Buttons';
import { InsightCard, insightFacts } from '@/components/InsightViews';
import { WhySheet, type WhyRequest } from '@/components/CoachViews';
import { LinkCard } from '@/components/LinkCard';
import { isCoachAvailable } from '@/coach/availability';
import { Screen } from '@/components/Screen';
import { colors, fonts, radius } from '@/components/theme';
import { useHealthData } from '@/components/useHealthData';
import { loadDiscoveryHistory, loadLatestAnalysisRun } from '@/db/analyses';
import { getUserSettings } from '@/db/appSettings';
import { loadExperiments } from '@/db/experiments';
import { loadCorrelations } from '@/db/trendsData';
import type { CorrelationReport } from '@/domain/correlations';
import { researchFor } from '@/domain/coachResearch';
import { discoveryJourneys, insightsOf } from '@/domain/insights';
import { SETTINGS } from '@/domain/settings';
import { EXPERIMENTS } from '@/domain/texts/experiments';
import { INSIGHTS } from '@/domain/texts/insights';
import { plainText } from '@/domain/texts/markup';

const DETAILS: { label: string; href: Href }[] = [
  { label: 'HRV', href: '/detail/hrv' },
  { label: 'FC au repos', href: '/detail/restingHr' },
  { label: 'Sommeil', href: '/detail/sleep' },
  { label: 'Poids', href: '/detail/poids' },
];

/** Section « Ce que tes données montrent » : cartes, ligne « En préparation », nombre de liens suivis. */
type InsightsState = {
  /** null : analyses pas encore calculées. */
  insights: ReturnType<typeof insightsOf> | null;
  followed: number;
  caloriesKcal: number | null;
  /** Lot 5e : expériences en cours (0 ou 1). */
  runningExperiments: number;
};

async function loadInsights(): Promise<InsightsState> {
  const [run, history, user, experiments] = await Promise.all([
    loadLatestAnalysisRun(),
    loadDiscoveryHistory(),
    getUserSettings(),
    loadExperiments().catch(() => []),
  ]);
  return {
    runningExperiments: experiments.filter((e) => e.status === 'running').length,
    insights: run ? insightsOf(run.results) : null,
    followed: discoveryJourneys(history, run?.results).followed.length,
    caloriesKcal: user.caloriesKcal,
  };
}

export default function TrendsScreen() {
  const router = useRouter();
  const { nights, syncing, sync } = useHealthData();
  const [report, setReport] = useState<CorrelationReport | null>(null);
  const [error, setError] = useState(false);
  const [insights, setInsights] = useState<InsightsState | null>(null);
  const [insightsError, setInsightsError] = useState(false);
  const [coach, setCoach] = useState(false);
  const [why, setWhy] = useState<WhyRequest | null>(null);

  // Coach activé et modèle installé ? (lien « Pourquoi ? » sur les cartes)
  useFocusEffect(
    useCallback(() => {
      isCoachAvailable()
        .then(setCoach)
        .catch(() => setCoach(false));
    }, []),
  );

  const refresh = useCallback(() => {
    loadCorrelations()
      .then((r) => {
        setReport(r);
        setError(false);
      })
      .catch(() => setError(true));
    loadInsights()
      .then((r) => {
        setInsights(r);
        setInsightsError(false);
      })
      .catch(() => setInsightsError(true));
  }, []);
  useFocusEffect(refresh);
  // Après une synchro (nouvelles nuits), on recalcule.
  useEffect(refresh, [nights, refresh]);

  const c = SETTINGS.correlations;

  return (
    <Screen refreshing={syncing} syncing={syncing} onRefresh={sync}>
      <View>
        <AppText variant="small">Calculé sur tes {c.windowDays} derniers jours</AppText>
        <AppText variant="title">Ce que tes données disent</AppText>
      </View>

      <View style={styles.pills}>
        {DETAILS.map((d) => (
          <Pressable
            key={d.label}
            accessibilityRole="button"
            accessibilityHint={`Ouvre le détail ${d.label}`}
            onPress={() => router.push(d.href)}
            hitSlop={4}
            style={({ pressed }) => [styles.pill, pressed && { opacity: 0.7 }]}>
            <AppText style={styles.pillText}>{d.label}</AppText>
          </Pressable>
        ))}
      </View>

      <AppText variant="label">{INSIGHTS.section}</AppText>
      {insightsError ? (
        <AppText variant="bodySmall">{INSIGHTS.error}</AppText>
      ) : insights === null ? (
        <ActivityIndicator color={colors.text} />
      ) : (
        <>
          {insights.insights === null ? (
            <AppText variant="bodySmall" style={styles.soft}>
              {INSIGHTS.notYet}
            </AppText>
          ) : (
            <>
              {insights.insights.cards.length === 0 && (
                <AppText variant="bodySmall" style={styles.soft}>
                  {INSIGHTS.empty}
                </AppText>
              )}
              {insights.insights.cards.map((card) => (
                <InsightCard
                  key={card.id}
                  insight={card}
                  caloriesKcal={insights.caloriesKcal}
                  // « Pourquoi ? » (lot 5c, étape 3) seulement si le modèle du coach est installé.
                  onWhy={
                    coach
                      ? () =>
                          setWhy({
                            task: { kind: 'why-insight', facts: insightFacts(card), research: researchFor(card.id, card.unexpected) },
                            date: null,
                            title: INSIGHTS.name(card.id),
                          })
                      : undefined
                  }
                />
              ))}
              {insights.insights.pending.length > 0 && (
                <View style={styles.pendingBlock}>
                  <AppText variant="label">{INSIGHTS.pendingTitle}</AppText>
                  {INSIGHTS.pendingLines(insights.insights.pending).map((line) => (
                    <AppText key={line} style={styles.pending}>
                      {`· ${line}`}
                    </AppText>
                  ))}
                </View>
              )}
            </>
          )}
          <ChevronRow label={INSIGHTS.discoveriesRow(insights.followed)} onPress={() => router.push('/decouvertes')} />
          <ChevronRow label={EXPERIMENTS.tendancesRow(insights.runningExperiments)} onPress={() => router.push('/experiences')} />
        </>
      )}
      <AppText variant="small" style={styles.center}>
        {INSIGHTS.reminder}
      </AppText>

      <AppText variant="label">Liens observés</AppText>
      {error ? (
        <AppText variant="bodySmall">Impossible de calculer les liens. Tire vers le bas pour réessayer.</AppText>
      ) : report === null ? (
        <ActivityIndicator color={colors.text} />
      ) : report.links.length === 0 ? (
        <AppText variant="bodySmall" style={styles.soft}>
          Pas encore assez de données pour repérer des liens fiables.
        </AppText>
      ) : (
        report.links.map((link) => (
          <LinkCard
            key={link.id}
            link={link}
            // « Pourquoi ? » seulement si le modèle du coach est installé.
            onWhy={
              coach
                ? () =>
                    setWhy({ task: { kind: 'why-link', sentence: plainText(link.sentence) }, date: null, title: plainText(link.sentence) })
                : undefined
            }
          />
        ))
      )}

      <View style={styles.footer}>
        <AppText variant="small" style={styles.center}>
          Seuls les liens assez réguliers sur au moins {c.minDays} jours sont affichés.
        </AppText>
      </View>
      <WhySheet request={why} onClose={() => setWhy(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  pillText: { fontFamily: fonts.body500, fontSize: 13, color: colors.textSoft },
  soft: { color: colors.textSoft },
  pendingBlock: { gap: 4 },
  pending: { fontFamily: fonts.body400, fontSize: 13, color: colors.textMuted },
  footer: { gap: 4, marginTop: 8 },
  center: { textAlign: 'center' },
});
