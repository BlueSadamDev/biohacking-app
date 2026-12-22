// Tour de taille (refonte, étape 3) : dernière mesure, un point par mois et le bouton de mesure. Ouvert depuis
// l'onglet Sport.

import { AppText } from '@/components/AppText';
import { WaistCard } from '@/components/BodyCompositionCard';
import { SportDetail } from '@/components/SportDetail';
import { useSportView } from '@/components/useSportView';
import { BODY_MEASURES } from '@/domain/texts/bodyMeasures';
import { SPORT_ROWS } from '@/domain/texts/sportRows';

export default function WaistDetailScreen() {
  const data = useSportView();
  return (
    <SportDetail title={BODY_MEASURES.waistTitle} data={data}>
      {(view) =>
        view.extras ? (
          <WaistCard waist={view.extras.waist} onSaved={() => data.refresh(true)} />
        ) : (
          <AppText variant="bodySmall">{SPORT_ROWS.readError}</AppText>
        )
      }
    </SportDetail>
  );
}
