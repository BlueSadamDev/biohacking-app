// « Ta semaine » (refonte, étape 3) : séances, temps d'activité, zones cardiaques et charge récente. Ouvert depuis le
// résumé de l'onglet Sport.

import { AppText } from '@/components/AppText';
import { formatWeekRange } from '@/components/format';
import { LoadCard } from '@/components/LoadCard';
import { SportDetail } from '@/components/SportDetail';
import { SportWeekCard } from '@/components/SportWeekCard';
import { useSportView } from '@/components/useSportView';
import { SPORT_ROWS } from '@/domain/texts/sportRows';

export default function WeekDetailScreen() {
  const data = useSportView();
  return (
    <SportDetail title={SPORT_ROWS.weekTitle} data={data}>
      {(view) => (
        <>
          <AppText variant="small">{formatWeekRange(view.week.weekStart, view.week.weekEnd)}</AppText>
          <SportWeekCard week={view.week} />
          <LoadCard load={data.load} updating={data.syncing} />
        </>
      )}
    </SportDetail>
  );
}
