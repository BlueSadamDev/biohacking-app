// Bilans précédents (DESIGN.md, « Écrans du lot 5b ») : une ligne par semaine (« Semaine du 16 au
// 22 novembre »), le bilan du dimanche d'abord, puis le bilan à la demande de la même semaine, marqué
// « à la demande ». Toucher un bilan l'ouvre en lecture seule (écran coach-bilan).
// Lot 8 : filtre Semaines, Mois, Trimestres, Années ; les bilans sportifs s'ouvrent dans l'écran bilan-sport.

import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { ChevronRow } from '@/components/Buttons';
import { formatWeekRange } from '@/components/format';
import { BackHeader, Screen } from '@/components/Screen';
import { ChoiceChips } from '@/components/SettingsControls';
import { loadWeeklyReviews } from '@/db/coachWeekly';
import { loadSportReviews } from '@/db/sportReview';
import { groupReviewsByWeek, reviewId } from '@/domain/reviewHistory';
import type { ReviewKind, SportReview } from '@/domain/sportReview';
import { COACH } from '@/domain/texts/coach';
import { periodTitle, REVIEW } from '@/domain/texts/sportReview';
import type { WeeklyReview } from '@/domain/weeklyReview';

type Filter = 'week' | ReviewKind;
const FILTERS = (['week', 'month', 'quarter', 'year'] as const).map((value) => ({ value, label: REVIEW.filters[value] }));

export default function CoachReviewsScreen() {
  const router = useRouter();
  const [reviews, setReviews] = useState<WeeklyReview[] | null>(null);

  const [sport, setSport] = useState<SportReview[]>([]);
  const [filter, setFilter] = useState<Filter>('week');
  const shown = sport.filter((r) => r.kind === filter);

  useEffect(() => {
    loadSportReviews()
      .then(setSport)
      .catch(() => setSport([]));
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
      <ChoiceChips<Filter> label={REVIEW.filterLabel} options={FILTERS} value={filter} onChange={setFilter} />
      {filter !== 'week' && shown.length === 0 && (
        <AppText variant="bodySmall" style={styles.center}>
          {REVIEW.noneOf}
        </AppText>
      )}
      {shown.map((r) => (
        <ChevronRow key={r.id} label={periodTitle(r.kind, r.period)} onPress={() => router.push({ pathname: '/bilan-sport', params: { id: r.id } })} />
      ))}
      {filter === 'week' && reviews?.length === 0 && (
        <AppText variant="bodySmall" style={styles.center}>
          {COACH.noReview}
        </AppText>
      )}
      {groupReviewsByWeek(filter === 'week' ? (reviews ?? []) : []).map((week) => (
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
