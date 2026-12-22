// « Séances à noter » de l'onglet Sport (lot 5d, étape 2 ; en lignes depuis la refonte, étape 3) : une ligne par
// séance des 7 derniers jours sans note d'effort. Absente quand tout est noté.

import { exerciseTypeLabel } from '@/domain/exerciseTypes';
import type { ExerciseSession } from '@/domain/load';
import { sessionMinutes } from '@/domain/sessionEffort';
import { EFFORT } from '@/domain/texts/sport';

import { AppText } from './AppText';
import { formatDateTime, formatDuration } from './format';
import { ListRow, RowGroup, Section } from './ListRows';

export function EffortToRateCard({ sessions, onOpen }: { sessions: ExerciseSession[]; onOpen: (id: string) => void }) {
  if (sessions.length === 0) return null;
  return (
    <Section title={EFFORT.toRateTitle}>
      <RowGroup>
        {sessions.map((s) => (
          <ListRow
            key={s.id}
            row={{ title: exerciseTypeLabel(s.exerciseType), detail: `${formatDuration(sessionMinutes(s))} · ${formatDateTime(s.start)}` }}
            onPress={() => onOpen(s.id)}
          />
        ))}
      </RowGroup>
      <AppText variant="small">{EFFORT.toRateHelp}</AppText>
    </Section>
  );
}
