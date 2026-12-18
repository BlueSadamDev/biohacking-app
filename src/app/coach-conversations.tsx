// Conversations précédentes (DESIGN.md, « Écrans du lot 5b ») : tous les échanges avec le coach, groupés
// par jour (le plus récent d'abord), en lecture seule. « Effacer la conversation » reste dans Réglages.

import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { CoachAnswer, QuestionBubble } from '@/components/CoachViews';
import { dateFromKey, formatLongDate } from '@/components/format';
import { BackHeader, Screen } from '@/components/Screen';
import { loadAllExchanges } from '@/db/coachMessages';
import { asksForValue, exchangesByDay, type CoachExchange } from '@/domain/coachQuestions';
import { COACH } from '@/domain/texts/coach';

export default function CoachConversationsScreen() {
  const router = useRouter();
  const [exchanges, setExchanges] = useState<CoachExchange[] | null>(null);

  useEffect(() => {
    loadAllExchanges()
      .then(setExchanges)
      .catch(() => setExchanges([]));
  }, []);

  return (
    <Screen bottomInset>
      <BackHeader title={COACH.previousConversations} onBack={() => router.back()} />
      {exchanges?.length === 0 && (
        <AppText variant="bodySmall" style={styles.center}>
          {COACH.noConversation}
        </AppText>
      )}
      {exchangesByDay(exchanges ?? []).map((group) => (
        <View key={group.day} style={styles.day}>
          <AppText variant="label">{formatLongDate(dateFromKey(group.day))}</AppText>
          {group.exchanges.map((e) => (
            <View key={e.id} style={styles.exchange}>
              <QuestionBubble text={e.question} />
              {e.answer ? <CoachAnswer text={e.answer} facts={e.facts} factsOpen={asksForValue(e.question)} /> : <AppText variant="small">{COACH.stoppedAnswer}</AppText>}
            </View>
          ))}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  day: { gap: 12 },
  exchange: { gap: 8 },
});
