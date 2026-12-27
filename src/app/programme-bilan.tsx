// La semaine finie du programme (lot 8, étape 3 ; DESIGN.md, « Écrans du lot 8 ») : progrès par activité, ce qui marche,
// à améliorer, prochaine étape. Recalculée à chaque ouverture.

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Section } from '@/components/ListRows';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { Figures, ImprovementCard, ReviewRows } from '@/components/SportReviewViews';
import { colors } from '@/components/theme';
import { loadProgramSynthesis, type LoadedSynthesis } from '@/db/sportReviewData';
import { milestoneText } from '@/domain/texts/program';
import { REVIEW } from '@/domain/texts/sportReview';

export default function ProgramWeekReviewScreen() {
  const router = useRouter();
  const [data, setData] = useState<LoadedSynthesis | null | undefined>(undefined);
  useFocusEffect(
    useCallback(() => {
      loadProgramSynthesis()
        .then(setData)
        .catch(() => setData(null));
    }, []),
  );
  const s = data?.synthesis;

  return (
    <Screen bottomInset>
      <BackHeader title={data ? REVIEW.synthesisTitle(data.week, data.of) : REVIEW.synthesisCard} onBack={() => router.back()} />
      {data === undefined && <ActivityIndicator color={colors.text} />}
      {data === null && <AppText variant="bodySmall">{REVIEW.synthesisMissing}</AppText>}
      {data && s && (
        <>
          <RichText variant="title" text={s.headline} />
          {s.previousActions.length > 0 && (
            <Section title={REVIEW.previousActions}>
              <ReviewRows rows={s.previousActions} />
            </Section>
          )}
          {s.progress.length > 0 && (
            <Section title={REVIEW.progress}>
              <AppText variant="small">{REVIEW.weekCompared}</AppText>
              <ReviewRows rows={s.progress} />
            </Section>
          )}
          {s.worked.length > 0 && (
            <Section title={REVIEW.worked}>
              <Card style={styles.block}>
                {s.worked.map((w) => (
                  <RichText key={w} text={w} />
                ))}
              </Card>
            </Section>
          )}
          {(s.improve.length > 0 || s.keep) && (
            <Section title={REVIEW.improve}>
              {s.keep && (
                <Card>
                  <RichText text={s.keep} />
                </Card>
              )}
              {s.improve.map((i) => (
                <ImprovementCard key={i.title} item={i} />
              ))}
            </Section>
          )}
          {data.next && (
            <Section title={REVIEW.synthesisNext}>
              <Card>
                <RichText text={REVIEW.synthesisStep(milestoneText(data.next.step), data.next.by)} />
              </Card>
            </Section>
          )}
          <Figures rows={s.figures} />
          <AppText variant="small" style={styles.center}>
            {REVIEW.notice}
          </AppText>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ block: { gap: 8 }, center: { textAlign: 'center' } });
