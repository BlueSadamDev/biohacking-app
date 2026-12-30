// Carte « Les prochains jours » de « Ton effort » (lot 11, DESIGN.md « Écrans du lot 11 »).

import { StyleSheet, View } from 'react-native';

import type { NextDays } from '@/domain/nextDays';
import { NEXT_DAYS } from '@/domain/texts/nextDays';

import { AppText } from './AppText';
import { Card } from './Card';
import { Fact } from './ProgramViews';

export function NextDaysCard({ days }: { days: NextDays }) {
  return (
    <Card style={styles.card}>
      <AppText variant="label" accessibilityRole="header">
        {NEXT_DAYS.title}
      </AppText>
      {days.state === 'ok' ? (
        <>
          <View style={styles.head}>
            <AppText variant="small">{NEXT_DAYS.ifTomorrow}</AppText>
            <AppText variant="small">{NEXT_DAYS.then}</AppText>
          </View>
          {days.rows.map((r) => (
            <Fact key={r.choice} label={NEXT_DAYS.choices[r.choice]} value={NEXT_DAYS.status[r.status]} />
          ))}
          {days.program && <AppText variant="bodySmall">{NEXT_DAYS.program(NEXT_DAYS.status[days.program])}</AppText>}
          <AppText variant="small">{NEXT_DAYS.notForecast}</AppText>
        </>
      ) : (
        <AppText variant="bodySmall">
          {days.state === 'paused' ? NEXT_DAYS.paused : days.state === 'no-data' ? NEXT_DAYS.noData : NEXT_DAYS.fewSessions(days.required)}
        </AppText>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  head: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
});
