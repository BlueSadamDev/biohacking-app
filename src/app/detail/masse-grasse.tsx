// Masse grasse estimée (refonte, étape 3) : moyenne, tendance et courbe. Ouvert depuis l'onglet Sport.

import { AppText } from '@/components/AppText';
import { FatCard } from '@/components/BodyCompositionCard';
import { SportDetail } from '@/components/SportDetail';
import { useSportView } from '@/components/useSportView';
import { BODY_MEASURES } from '@/domain/texts/bodyMeasures';
import { SPORT_ROWS } from '@/domain/texts/sportRows';

export default function FatDetailScreen() {
  const data = useSportView();
  return (
    <SportDetail title={BODY_MEASURES.fatTitle} data={data}>
      {(view) => (view.extras ? <FatCard fat={view.extras.fat} /> : <AppText variant="bodySmall">{SPORT_ROWS.readError}</AppText>)}
    </SportDetail>
  );
}
