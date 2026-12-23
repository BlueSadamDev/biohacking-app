// Analyses en préparation (refonte, étape 3) : ce qu'il manque à chaque analyse, une ligne par analyse. Lecture
// seule, ouvert depuis Tendances.

import { useRouter } from 'expo-router';
import { ActivityIndicator } from 'react-native';

import { AppText } from '@/components/AppText';
import { ListRow, RowGroup } from '@/components/ListRows';
import { BackHeader, Screen } from '@/components/Screen';
import { colors } from '@/components/theme';
import { useInsights } from '@/components/useInsights';
import { useSportRecovery } from '@/components/useSportRecovery';
import { INSIGHTS } from '@/domain/texts/insights';
import { SPORT_RECOVERY } from '@/domain/texts/sportRecovery';

export default function PendingAnalysesScreen() {
  const router = useRouter();
  const { state, error } = useInsights({ links: false });
  const { waiting } = useSportRecovery();
  const lines = [...INSIGHTS.pendingLines(state?.insights?.pending ?? []), ...waiting.map(SPORT_RECOVERY.pending)];

  return (
    <Screen bottomInset>
      <BackHeader title={INSIGHTS.pendingTitle} onBack={() => router.back()} />
      <AppText variant="small">{INSIGHTS.pendingHelp}</AppText>
      {error ? (
        <AppText variant="bodySmall">{INSIGHTS.error}</AppText>
      ) : state === null ? (
        <ActivityIndicator color={colors.text} />
      ) : lines.length === 0 ? (
        <AppText variant="bodySmall">{state.insights === null ? INSIGHTS.notYet : INSIGHTS.pendingNone}</AppText>
      ) : (
        <RowGroup>
          {lines.map((line) => (
            <ListRow key={line} row={{ title: line }} />
          ))}
        </RowGroup>
      )}
    </Screen>
  );
}
