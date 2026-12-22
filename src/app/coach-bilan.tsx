// Lecture d'un bilan du coach (DESIGN.md, « Écrans du lot 5b ») : en lecture seule, chiffres utilisés
// repliables (comme sur la carte de l'onglet Coach).

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { AppText } from '@/components/AppText';
import { requestRelaunch } from '@/coach/relaunchRequest';
import { SecondaryButton } from '@/components/Buttons';
import { WeeklyReviewCard } from '@/components/CoachViews';
import { BackHeader, Screen } from '@/components/Screen';
import { loadReview } from '@/db/coachWeekly';
import { COACH } from '@/domain/texts/coach';
import type { WeeklyReview } from '@/domain/weeklyReview';

export default function CoachReviewScreen() {
  const router = useRouter();
  // `latest` : ouvert depuis l'onglet Coach, où le bilan peut être relancé.
  const { id, latest } = useLocalSearchParams<{ id: string; latest?: string }>();
  const [review, setReview] = useState<WeeklyReview | null | undefined>(undefined);

  useEffect(() => {
    if (!id) return;
    loadReview(id)
      .then(setReview)
      .catch(() => setReview(null));
  }, [id]);

  return (
    <Screen bottomInset>
      <BackHeader title={COACH.reviewTitle} onBack={() => router.back()} />
      {review === null && (
        <AppText variant="bodySmall" style={styles.center}>
          {COACH.reviewMissing}
        </AppText>
      )}
      {review && <WeeklyReviewCard review={review} factsOpen={latest === '1'} />}
      {review && latest === '1' && (
        <SecondaryButton
          title={COACH.relaunch}
          onPress={() => {
            requestRelaunch();
            router.back();
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
});
