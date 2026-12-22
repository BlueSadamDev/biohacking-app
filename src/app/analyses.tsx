// Analyses en préparation (refonte, étape 3) : ce qu'il manque à chaque analyse, une ligne par analyse. Lecture
// seule, ouvert depuis Tendances.

import { useRouter } from 'expo-router';
import { ActivityIndicator } from 'react-native';

import { AppText } from '@/components/AppText';
import { ListRow, RowGroup } from '@/components/ListRows';
import { BackHeader, Screen } from '@/components/Screen';
import { colors } from '@/components/theme';
import { useInsights } from '@/components/useInsights';
import { INSIGHTS } from '@/domain/texts/insights';

export default function PendingAnalysesScreen() {
  const router = useRouter();
  const { state, error } = useInsights({ links: false });
  const pending = state?.insights?.pending ?? [];

  return (
    <Screen bottomInset>
      <BackHeader title={INSIGHTS.pendingTitle} onBack={() => router.back()} />
      <AppText variant="small">{INSIGHTS.pendingHelp}</AppText>
      {error ? (
        <AppText variant="bodySmall">{INSIGHTS.error}</AppText>
      ) : state === null ? (
        <ActivityIndicator color={colors.text} />
      ) : pending.length === 0 ? (
        <AppText variant="bodySmall">{state.insights === null ? INSIGHTS.notYet : INSIGHTS.pendingNone}</AppText>
      ) : (
        <RowGroup>
          {INSIGHTS.pendingLines(pending).map((line) => (
            <ListRow key={line} row={{ title: line }} />
          ))}
        </RowGroup>
      )}
    </Screen>
  );
}
