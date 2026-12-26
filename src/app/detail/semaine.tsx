// « Ta semaine » (refonte, étape 3) : séances, temps d'activité, zones cardiaques et charge récente. Ouvert depuis le
// résumé de l'onglet Sport.

import { useRouter } from 'expo-router';

import { AppText } from '@/components/AppText';
import { formatDateTime, formatDuration, formatWeekRange } from '@/components/format';
import { ListRow, RowGroup, Section } from '@/components/ListRows';
import { LoadCard } from '@/components/LoadCard';
import { SportDetail } from '@/components/SportDetail';
import { SportWeekCard } from '@/components/SportWeekCard';
import { useSportView } from '@/components/useSportView';
import { missesElevation, type CorrectedSession } from '@/domain/activityCorrection';
import { exerciseTypeLabel } from '@/domain/exerciseTypes';
import { sessionMinutes } from '@/domain/sessionEffort';
import { ACTIVITY } from '@/domain/texts/activities';
import { SPORT_ROWS } from '@/domain/texts/sportRows';
import { SUUNTO, totalsText } from '@/domain/texts/suunto';

function activityDetail(s: CorrectedSession): string {
  return [
    formatDuration(sessionMinutes(s)),
    formatDateTime(s.start),
    s.watch ? totalsText(s.watch) : '',
    missesElevation(s) ? SUUNTO.missingElevation : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export default function WeekDetailScreen() {
  const router = useRouter();
  const data = useSportView();
  return (
    <SportDetail title={SPORT_ROWS.weekTitle} data={data}>
      {(view) => (
        <>
          <AppText variant="small">{formatWeekRange(view.week.weekStart, view.week.weekEnd)}</AppText>
          <SportWeekCard week={view.week} />
          {view.recent.length > 0 && (
            <Section title={ACTIVITY.listTitle}>
              <RowGroup>
                {view.recent.map((s) => (
                  <ListRow
                    key={s.id}
                    row={{ title: exerciseTypeLabel(s.exerciseType), detail: activityDetail(s) }}
                    onPress={() => router.push({ pathname: '/activite', params: { id: s.id } })}
                  />
                ))}
              </RowGroup>
              <AppText variant="small">{ACTIVITY.listHelp}</AppText>
            </Section>
          )}
          <RowGroup>
            <ListRow row={{ title: SUUNTO.importTitle, detail: SUUNTO.addFileDetail }} onPress={() => router.push('/suunto')} />
          </RowGroup>
          <LoadCard load={data.load} updating={data.syncing} />
        </>
      )}
    </SportDetail>
  );
}
