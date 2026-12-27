// Onglet Tendances (refonte, étape 3 ; DESIGN.md, « Refonte des écrans ») : les 4 mesures en tuiles (détail à un
// toucher), un seul résultat mis en avant, puis trois lignes vers les découvertes, les expériences et les analyses
// en préparation. Le reste des résultats est dans src/app/decouvertes.tsx.

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { WhySheet, type WhyRequest } from '@/components/CoachViews';
import { formatDecimal } from '@/components/format';
import { InsightCard } from '@/components/InsightViews';
import { LinkCard } from '@/components/LinkCard';
import { ListRow, RowGroup, Section } from '@/components/ListRows';
import { formatMetric, METRIC_LABEL } from '@/components/metricView';
import { Screen } from '@/components/Screen';
import { colors, space } from '@/components/theme';
import { TrendTile } from '@/components/TrendTile';
import { useHealthData } from '@/components/useHealthData';
import { useInsights, whyInsight, whyLink } from '@/components/useInsights';
import { useProposal } from '@/components/useProposal';
import { RichText } from '@/components/RichText';
import { useSportRecovery } from '@/components/useSportRecovery';
import { loadExperiments } from '@/db/experiments';
import { backgroundChanges } from '@/domain/backgroundChanges';
import { loadBodyComposition } from '@/db/sportData';
import type { BodyComposition } from '@/domain/bodyComposition';
import { dayKey } from '@/domain/dates';
import type { Experiment } from '@/domain/experiments';
import { homeExperiment } from '@/domain/experimentView';
import { highlightOf } from '@/domain/insights';
import type { Metric } from '@/domain/recap';
import { SETTINGS } from '@/domain/settings';
import { BACKGROUND, backgroundLines } from '@/domain/texts/background';
import { INSIGHTS } from '@/domain/texts/insights';
import { DIRECTION_LABEL, experimentsRow, TRENDS } from '@/domain/texts/trends';
import { measureTrend, weightDirection } from '@/domain/trends';

const METRICS: readonly Metric[] = ['hrv', 'restingHr', 'sleep'];

export default function TrendsScreen() {
  const router = useRouter();
  const { nights, periods, recap, syncing, sync } = useHealthData();
  const { state, error, links, linksError, coach } = useInsights();
  const [body, setBody] = useState<BodyComposition | null>(null);
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [why, setWhy] = useState<WhyRequest | null>(null);
  const today = recap?.date ?? dayKey(new Date());

  const refresh = useCallback(() => {
    // La force ne sert qu'à la phrase d'interprétation, qui n'est pas affichée ici.
    loadBodyComposition([])
      .then(setBody)
      .catch(() => undefined);
    loadExperiments()
      .then(setExperiments)
      .catch(() => undefined);
  }, []);
  useFocusEffect(refresh);
  useEffect(refresh, [nights, refresh]);

  const measures = useMemo(() => METRICS.map((metric) => ({ metric, trend: measureTrend(nights, metric, today, periods) })), [nights, periods, today]);
  const direction = weightDirection(body?.trend ?? null);
  const background = useMemo(() => backgroundChanges(nights, today, periods), [nights, periods, today]);

  const insights = state?.insights ?? null;
  const { proposal } = useProposal(links);
  const sports = useSportRecovery();
  const highlight = highlightOf(insights?.cards ?? [], links ?? []);
  // Une analyse s'affiche sans attendre les liens ; un lien attend les analyses, qui passent avant lui.
  const waiting = (state === null && !error) || (highlight === null && links === null && !linksError);
  const results = state && links ? (insights?.cards.length ?? 0) + (insights?.linked.length ?? 0) + (sports.ready.length > 0 ? 1 : 0) + links.length : 0;
  const pending = (insights?.pending.length ?? 0) + sports.waiting.length;

  return (
    <Screen refreshing={syncing} syncing={syncing} onRefresh={sync}>
      <AppText variant="title" accessibilityRole="header">
        {TRENDS.title}
      </AppText>

      <Section title={TRENDS.measures} updating={syncing}>
        <View style={styles.tiles}>
          {measures.map(({ metric, trend }) => {
            const shown = trend.average === null ? { value: '—' } : formatMetric(metric, trend.average);
            return (
              <TrendTile
                key={metric}
                label={METRIC_LABEL[metric]}
                {...shown}
                word={trend.average !== null && trend.direction ? DIRECTION_LABEL[trend.direction] : undefined}
                points={trend.points}
                onPress={() => router.push({ pathname: '/detail/[metric]', params: { metric } })}
              />
            );
          })}
          <TrendTile
            label={TRENDS.weight}
            value={body?.average7d == null ? '—' : formatDecimal(body.average7d, 1)}
            unit={body?.average7d == null ? undefined : 'kg'}
            word={body?.average7d != null && direction ? DIRECTION_LABEL[direction] : undefined}
            points={(body?.curve ?? []).slice(-SETTINGS.coach.context.longDays).map((p) => p.value)}
            onPress={() => router.push('/detail/poids')}
          />
        </View>
        <AppText variant="small">{TRENDS.measuresNote}</AppText>
      </Section>

      <Section title={BACKGROUND.title}>
        {backgroundLines(background).map((line) => (
          <RichText key={line} variant="bodySmall" text={line} style={background.changes.length ? undefined : styles.soft} />
        ))}
        {background.changes.length > 0 && <AppText variant="small">{BACKGROUND.note}</AppText>}
      </Section>

      <Section title={TRENDS.noticed}>
        {waiting ? (
          <ActivityIndicator color={colors.text} />
        ) : highlight?.kind === 'insight' ? (
          <InsightCard
            insight={highlight.card}
            caloriesKcal={state?.caloriesKcal ?? null}
            summary
            onWhy={coach ? () => setWhy(whyInsight(highlight.card)) : undefined}
            onCheck={proposal?.analyses.includes(highlight.card.id) ? () => router.push('/experiences') : undefined}
          />
        ) : highlight?.kind === 'link' ? (
          <LinkCard
            link={highlight.link}
            onWhy={coach ? () => setWhy(whyLink(highlight.link)) : undefined}
            onCheck={proposal?.links.includes(highlight.link.id) ? () => router.push('/experiences') : undefined}
          />
        ) : (
          <AppText variant="bodySmall" style={styles.soft}>
            {error
              ? INSIGHTS.error
              : linksError
                ? TRENDS.linksError
                : insights === null
                  ? INSIGHTS.notYet
                  : insights.cards.length > 0
                    ? TRENDS.toConfirm
                    : INSIGHTS.empty}
          </AppText>
        )}
        {highlight && !waiting && <AppText variant="small">{INSIGHTS.reminder}</AppText>}
      </Section>

      <RowGroup>
        <ListRow
          row={{ title: TRENDS.allDiscoveries, value: results > 0 ? String(results) : undefined }}
          onPress={() => router.push('/decouvertes')}
        />
        <ListRow row={experimentsRow(homeExperiment(experiments, periods, today))} onPress={() => router.push('/experiences')} />
        {pending > 0 && <ListRow row={{ title: TRENDS.pending, value: String(pending) }} onPress={() => router.push('/analyses')} />}
      </RowGroup>

      <WhySheet request={why} onClose={() => setWhy(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.grid },
  soft: { color: colors.textSoft },
});
