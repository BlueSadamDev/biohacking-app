// Lecture d'un bilan sportif du mois, du trimestre ou de l'année (lot 8, étape 1 ; DESIGN.md, « Écrans du lot 8 »).
// L'ouvrir le marque comme lu. « Mettre à jour » réécrit le dernier bilan de chaque type avec les données du jour.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { AppText } from '@/components/AppText';
import { SecondaryButton } from '@/components/Buttons';
import { BackHeader, Screen } from '@/components/Screen';
import { ReviewView } from '@/components/SportReviewViews';
import { loadSportReview, markSportReviewRead } from '@/db/sportReview';
import { canUpdate, updateSportReview } from '@/db/sportReviewData';
import type { SportReview } from '@/domain/sportReview';
import { COACH } from '@/domain/texts/coach';
import { periodTitle, REVIEW } from '@/domain/texts/sportReview';

export default function SportReviewScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [review, setReview] = useState<SportReview | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!id) return;
    loadSportReview(id)
      .then((r) => {
        setReview(r);
        if (r) markSportReviewRead(r.id).catch(() => undefined);
      })
      .catch(() => setReview(null));
  }, [id]);

  const update = () => {
    if (!review || busy) return;
    setBusy(true);
    setError(false);
    updateSportReview(review)
      .then(setReview)
      .catch(() => setError(true))
      .finally(() => setBusy(false));
  };

  return (
    <Screen bottomInset>
      <BackHeader title={review ? periodTitle(review.kind, review.period) : COACH.reviewTitle} onBack={() => router.back()} />
      {review === null && (
        <AppText variant="bodySmall" style={styles.center}>
          {REVIEW.missing}
        </AppText>
      )}
      {review && <ReviewView review={review} />}
      {review && canUpdate(review, new Date()) && (
        <>
          <SecondaryButton title={REVIEW.update} onPress={update} busy={busy} />
          <AppText variant="small" style={styles.center}>
            {error ? REVIEW.updateFailed : REVIEW.updateHint}
          </AppText>
        </>
      )}
      {review && (
        <AppText variant="small" style={styles.center}>
          {REVIEW.notice}
        </AppText>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ center: { textAlign: 'center' } });
