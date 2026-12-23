// Toutes les découvertes (refonte, étape 3 ; DESIGN.md, « Refonte des écrans ») : les analyses assez sûres, les
// liens observés, puis le parcours de chaque lien depuis son premier calcul (table `discovery`), « Suivis » puis
// « Disparus ». Lecture seule. En bas : le sens de chaque état et le rappel.

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { WhySheet, type WhyRequest } from '@/components/CoachViews';
import { InsightCard, JourneyCard, LinkedCard } from '@/components/InsightViews';
import { LinkCard } from '@/components/LinkCard';
import { Section } from '@/components/ListRows';
import { BackHeader, Screen } from '@/components/Screen';
import { colors } from '@/components/theme';
import { useInsights, whyInsight, whyLink } from '@/components/useInsights';
import { useProposal } from '@/components/useProposal';
import { SportRecoveryCard, sportRecoveryFacts } from '@/components/SportRecoveryCard';
import { useSportRecovery } from '@/components/useSportRecovery';
import { researchFor } from '@/domain/coachResearch';
import { SPORT_RECOVERY } from '@/domain/texts/sportRecovery';
import { SETTINGS } from '@/domain/settings';
import { DISCOVERIES, INSIGHTS } from '@/domain/texts/insights';
import { LINKS } from '@/domain/texts/links';
import { TRENDS } from '@/domain/texts/trends';

function Note({ text }: { text: string }) {
  return (
    <AppText variant="bodySmall" style={styles.soft}>
      {text}
    </AppText>
  );
}

export default function DiscoveriesScreen() {
  const router = useRouter();
  const { state, error, links, linksError, coach } = useInsights();
  const [why, setWhy] = useState<WhyRequest | null>(null);
  const { proposal } = useProposal(links);
  const check = () => router.push('/experiences');
  const { ready: sports } = useSportRecovery();
  const whySports = () =>
    setWhy({
      task: { kind: 'why-insight', facts: sportRecoveryFacts(sports), research: researchFor('fitness-fatigue', false) },
      date: null,
      title: SPORT_RECOVERY.title,
    });
  const c = SETTINGS.correlations;

  return (
    <Screen bottomInset>
      <BackHeader title={DISCOVERIES.title} onBack={() => router.back()} />

      <Section title={INSIGHTS.section}>
        {error ? (
          <Note text={INSIGHTS.error} />
        ) : state === null ? (
          <ActivityIndicator color={colors.text} />
        ) : !state.insights?.cards.length && !state.insights?.linked.length && !sports.length ? (
          <Note text={state.insights === null ? INSIGHTS.notYet : INSIGHTS.empty} />
        ) : (
          <>
            {state.insights?.cards.map((card) => (
              <InsightCard
                key={card.id}
                insight={card}
                caloriesKcal={state.caloriesKcal}
                onWhy={coach ? () => setWhy(whyInsight(card)) : undefined}
                onCheck={proposal?.analyses.includes(card.id) ? check : undefined}
              />
            ))}
            {sports.length > 0 && <SportRecoveryCard ready={sports} onWhy={coach ? whySports : undefined} />}
            {state.insights?.linked.map((pair) => (
              <LinkedCard
                key={pair.habits.join()}
                pair={pair}
                onExperiment={(kind) => router.push({ pathname: '/experience', params: { kind } })}
              />
            ))}
          </>
        )}
      </Section>

      <Section title={LINKS.section} note={LINKS.window(c.windowDays)}>
        {linksError ? (
          <Note text={TRENDS.linksError} />
        ) : links === null ? (
          <ActivityIndicator color={colors.text} />
        ) : links.length === 0 ? (
          <Note text={LINKS.none} />
        ) : (
          links.map((link) => (
            <LinkCard
              key={link.id}
              link={link}
              onWhy={coach ? () => setWhy(whyLink(link)) : undefined}
              onCheck={proposal?.links.includes(link.id) ? check : undefined}
            />
          ))
        )}
        <AppText variant="small">{LINKS.rule(c.minDays)}</AppText>
      </Section>

      {state && !error && (
        <Section title={DISCOVERIES.journeys}>
          <AppText variant="small">{DISCOVERIES.help}</AppText>
          {state.followed.length + state.disappeared.length === 0 && (
            <Card>
              <Note text={DISCOVERIES.none} />
            </Card>
          )}
          {state.followed.length > 0 && <AppText variant="label">{DISCOVERIES.followed}</AppText>}
          {state.followed.map((j) => (
            <JourneyCard key={j.key} journey={j} />
          ))}
          {state.disappeared.length > 0 && <AppText variant="label">{DISCOVERIES.disappeared}</AppText>}
          {state.disappeared.map((j) => (
            <JourneyCard key={j.key} journey={j} />
          ))}
        </Section>
      )}

      <View style={styles.footer}>
        {DISCOVERIES.meaning.map((m) => (
          <AppText key={m} variant="small">
            {m}
          </AppText>
        ))}
        <AppText variant="small" style={styles.center}>
          {DISCOVERIES.reminder}
        </AppText>
      </View>
      <WhySheet request={why} onClose={() => setWhy(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  soft: { color: colors.textSoft },
  footer: { gap: 4, marginTop: 8 },
  center: { textAlign: 'center', marginTop: 4 },
});
