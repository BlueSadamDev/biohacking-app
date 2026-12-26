// « Ta nuit » (refonte, étape 2 ; DESIGN.md, « Refonte des écrans ») : heure de coucher conseillée, barres des
// 7 dernières nuits, d'où vient l'heure, rappel de ce soir et lumière du jour. Recalculé, jamais enregistré.

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { DaylightLine } from '@/components/DaylightLine';
import { ListRow, RowGroup, Section } from '@/components/ListRows';
import { NightBars } from '@/components/NightCard';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { colors } from '@/components/theme';
import { useHealthData } from '@/components/useHealthData';
import { TomorrowWake } from '@/components/WakeViews';
import { SETTINGS } from '@/domain/settings';
import { NIGHT_DETAIL, nightDetail, SLEEP_PREP } from '@/domain/texts/sleepPrep';

export default function NightDetailScreen() {
  const router = useRouter();
  const { sleepPrep, daylight, bedtimeReminderMinutes, syncing, reload } = useHealthData();
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  const detail = sleepPrep ? nightDetail(sleepPrep) : null;

  return (
    <Screen bottomInset syncing={syncing}>
      <BackHeader title={SLEEP_PREP.title} onBack={() => router.back()} />
      {!sleepPrep || !detail ? (
        <AppText variant="bodySmall">{NIGHT_DETAIL.loading}</AppText>
      ) : (
        <>
          {detail.missing && (
            <Card style={styles.missing}>
              <RichText variant="constat" text={detail.missing.constat} />
              {detail.missing.detail !== '' && (
                <AppText variant="bodySmall" style={styles.soft}>
                  {detail.missing.detail}
                </AppText>
              )}
            </Card>
          )}
          {detail.bed && (
            <>
              <View>
                <AppText style={styles.soft}>{NIGHT_DETAIL.bedLabel}</AppText>
                <AppText variant="detailValue">{detail.bed}</AppText>
                {bedtimeReminderMinutes !== null && <AppText variant="small">{SLEEP_PREP.reminder(bedtimeReminderMinutes)}</AppText>}
              </View>
              <Section title={SLEEP_PREP.window} updating={syncing}>
                <Card>
                  <NightBars prep={sleepPrep} />
                </Card>
              </Section>
              <Section title={NIGHT_DETAIL.why} note={NIGHT_DETAIL.rounded(SETTINGS.sleepPrep.roundMinutes)}>
                <RowGroup>
                  {detail.rows.map((r) => (
                    <ListRow key={r.label} row={{ title: r.label, value: r.value }} />
                  ))}
                </RowGroup>
                {detail.notes.map((n) => (
                  <AppText key={n} variant="bodySmall" style={styles.soft}>
                    {n}
                  </AppText>
                ))}
              </Section>
            </>
          )}
          <TomorrowWake
            today={sleepPrep.today}
            habit={sleepPrep.typical.state === 'ok' ? sleepPrep.typical.wakeMinutes : null}
          />
          <DaylightLine daylight={daylight} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  missing: { gap: 8 },
  soft: { color: colors.textSoft },
});
