// Idée de la semaine (refonte, étape 3) : l'activité proposée, pourquoi et où la faire. Ouvert depuis l'onglet Sport.

import { AppText } from '@/components/AppText';
import { SportDetail } from '@/components/SportDetail';
import { SuggestionCard } from '@/components/SuggestionCard';
import { useSportView } from '@/components/useSportView';
import { SPORT_ROWS } from '@/domain/texts/sportRows';

export default function IdeaDetailScreen() {
  const data = useSportView();
  return (
    <SportDetail title={SPORT_ROWS.idea} data={data}>
      {(view) =>
        view.suggest ? (
          <SuggestionCard primary={view.suggest.primary} secondary={view.suggest.secondary} />
        ) : (
          <AppText variant="bodySmall">{SPORT_ROWS.noIdea}</AppText>
        )
      }
    </SportDetail>
  );
}
