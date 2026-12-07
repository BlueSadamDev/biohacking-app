// Découvertes (DESIGN.md, « Écrans du lot 5c ») : le parcours de chaque lien depuis son premier calcul,
// tiré de l'historique des découvertes (table `discovery`). Deux groupes, « Suivis » puis « Disparus ».
// Lecture seule. En bas : le sens de chaque état et le rappel.

import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { JourneyCard } from '@/components/InsightViews';
import { BackHeader, Screen } from '@/components/Screen';
import { colors } from '@/components/theme';
import { loadDiscoveryHistory, loadLatestAnalysisRun } from '@/db/analyses';
import { discoveryJourneys, type Journey } from '@/domain/insights';
import { DISCOVERIES } from '@/domain/texts/insights';

type State = { followed: Journey[]; disappeared: Journey[] } | 'error' | null;

export default function DiscoveriesScreen() {
  const router = useRouter();
  const [state, setState] = useState<State>(null);

  useEffect(() => {
    Promise.all([loadDiscoveryHistory(), loadLatestAnalysisRun()])
      .then(([history, run]) => setState(discoveryJourneys(history, run?.results)))
      .catch(() => setState('error'));
  }, []);

  return (
    <Screen bottomInset>
      <BackHeader title={DISCOVERIES.title} onBack={() => router.back()} />
      <AppText variant="small">{DISCOVERIES.help}</AppText>
      {state === null ? (
        <ActivityIndicator color={colors.text} />
      ) : state === 'error' ? (
        <Card>
          <AppText variant="bodySmall" style={styles.soft}>
            {DISCOVERIES.error}
          </AppText>
        </Card>
      ) : state.followed.length + state.disappeared.length === 0 ? (
        <Card>
          <AppText variant="bodySmall" style={styles.soft}>
            {DISCOVERIES.none}
          </AppText>
        </Card>
      ) : (
        <>
          {state.followed.length > 0 && <AppText variant="label">{DISCOVERIES.followed}</AppText>}
          {state.followed.map((j) => (
            <JourneyCard key={j.key} journey={j} />
          ))}
          {state.disappeared.length > 0 && <AppText variant="label">{DISCOVERIES.disappeared}</AppText>}
          {state.disappeared.map((j) => (
            <JourneyCard key={j.key} journey={j} />
          ))}
        </>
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  soft: { color: colors.textSoft },
  footer: { gap: 4, marginTop: 8 },
  center: { textAlign: 'center', marginTop: 4 },
});
