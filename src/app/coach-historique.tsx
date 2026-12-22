// Historique du coach (refonte des écrans, étape 4) : bilans et conversations précédents.

import { useRouter } from 'expo-router';

import { ChevronRow } from '@/components/Buttons';
import { BackHeader, Screen } from '@/components/Screen';
import { COACH } from '@/domain/texts/coach';

export default function CoachHistoryScreen() {
  const router = useRouter();
  return (
    <Screen bottomInset>
      <BackHeader title={COACH.historyTitle} onBack={() => router.back()} />
      <ChevronRow label={COACH.previousReviews} onPress={() => router.push('/coach-bilans')} />
      <ChevronRow label={COACH.previousConversations} onPress={() => router.push('/coach-conversations')} />
    </Screen>
  );
}
