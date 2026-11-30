// Bilans précédents (DESIGN.md, « Écrans du lot 5b ») : une ligne par semaine (« Semaine du 16 au
// 22 novembre »), le bilan du dimanche d'abord, puis le bilan à la demande de la même semaine, marqué
// « à la demande ». Toucher un bilan l'ouvre en lecture seule (écran coach-bilan).

import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { ChevronRow } from '@/components/Buttons';
import { formatWeekRange } from '@/components/format';
import { BackHeader, Screen } from '@/components/Screen';
import { loadWeeklyReviews } from '@/db/coachWeekly';
import { groupReviewsByWeek, reviewId } from '@/domain/reviewHistory';
import { COACH } from '@/domain/texts/coach';
import type { WeeklyReview } from '@/domain/weeklyReview';

export default function CoachReviewsScreen() {
  const router = useRouter();
  const [reviews, setReviews] = useState<WeeklyReview[] | null>(null);

  useEffect(() => {
    loadWeeklyReviews()
      .then(setReviews)
      .catch(() => setReviews([]));
  }, []);

  const label = (r: WeeklyReview) => {
    const written = new Date(r.createdMs).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    return r.kind === 'on-demand' ? `${written} · ${COACH.onDemand}` : COACH.sundayReview;
  };

  return (
    <Screen bottomInset>
      <BackHeader title={COACH.previousReviews} onBack={() => router.back()} />
      {reviews?.length === 0 && (
        <AppText variant="bodySmall" style={styles.center}>
          {COACH.noReview}
        </AppText>
      )}
      {groupReviewsByWeek(reviews ?? []).map((week) => (
        <View key={week.weekStart} style={styles.week}>
          <AppText variant="label">{formatWeekRange(week.weekStart, week.weekEnd)}</AppText>
          {week.reviews.map((r) => (
            <ChevronRow key={reviewId(r)} label={label(r)} onPress={() => router.push({ pathname: '/coach-bilan', params: { id: reviewId(r) } })} />
          ))}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  week: { gap: 8 },
});
