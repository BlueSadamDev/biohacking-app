// « Ta semaine » (refonte, étape 3) : séances, temps d'activité, zones cardiaques et charge récente. Ouvert depuis le
// résumé de l'onglet Sport.

import { useRouter } from 'expo-router';
import { useState } from 'react';

import { AppText } from '@/components/AppText';
import { formatDateTime, formatDuration, formatWeekRange } from '@/components/format';
import { ListRow, RowGroup, Section } from '@/components/ListRows';
import { LoadCard } from '@/components/LoadCard';
import { SportDetail } from '@/components/SportDetail';
import { SportWeekCard } from '@/components/SportWeekCard';
import { useSportView } from '@/components/useSportView';
import { missesElevation, type CorrectedSession } from '@/domain/activityCorrection';
import { withoutDaily } from '@/domain/dailyWalk';
import { exerciseTypeLabel } from '@/domain/exerciseTypes';
import { sessionMinutes } from '@/domain/sessionEffort';
import { ACTIVITY, DAILY_WALK } from '@/domain/texts/activities';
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

/** Les activités récentes ; les « marches du quotidien » tiennent sur une ligne, dépliée au toucher. */
function Activities({ recent }: { recent: CorrectedSession[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const daily = recent.filter((s) => s.daily);
  const row = (s: CorrectedSession) => (
    <ListRow
      key={s.id}
      row={{ title: exerciseTypeLabel(s.exerciseType), detail: activityDetail(s) }}
      onPress={() => router.push({ pathname: '/activite', params: { id: s.id } })}
    />
  );
  return (
    <Section title={ACTIVITY.listTitle}>
      <RowGroup>
        {withoutDaily(recent).map(row)}
        {daily.length > 0 && (
          <ListRow
            row={{ title: DAILY_WALK.name, detail: DAILY_WALK.row(daily.length, formatDuration(daily.reduce((sum, s) => sum + sessionMinutes(s), 0))) }}
            onPress={() => setOpen(!open)}
          />
        )}
        {open && daily.map(row)}
      </RowGroup>
      {daily.length > 0 && <AppText variant="small">{DAILY_WALK.hint}</AppText>}
      <AppText variant="small">{ACTIVITY.listHelp}</AppText>
    </Section>
  );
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
          {view.recent.length > 0 && <Activities recent={view.recent} />}
          <RowGroup>
            <ListRow row={{ title: SUUNTO.importTitle, detail: SUUNTO.addFileDetail }} onPress={() => router.push('/suunto')} />
          </RowGroup>
          <LoadCard load={data.load} updating={data.syncing} />
        </>
      )}
    </SportDetail>
  );
}
