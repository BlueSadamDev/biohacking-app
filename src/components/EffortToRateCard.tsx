// Carte « Séances à noter » de l'onglet Sport (lot 5d, étape 2 ; DESIGN.md, « Écrans du lot 5d ») :
// une ligne avec chevron par séance des 7 derniers jours sans note d'effort. Absente quand tout est noté.

import { StyleSheet } from 'react-native';

import { exerciseTypeLabel } from '@/domain/exerciseTypes';
import type { ExerciseSession } from '@/domain/load';
import { sessionMinutes } from '@/domain/sessionEffort';
import { EFFORT } from '@/domain/texts/sport';

import { AppText } from './AppText';
import { ChevronRow } from './Buttons';
import { Card } from './Card';
import { formatDateTime, formatDuration } from './format';

export function EffortToRateCard({ sessions, onOpen }: { sessions: ExerciseSession[]; onOpen: (id: string) => void }) {
  if (sessions.length === 0) return null;
  return (
    <Card style={styles.card}>
      <AppText variant="strong">{EFFORT.toRateTitle}</AppText>
      <AppText variant="small">{EFFORT.toRateHelp}</AppText>
      {sessions.map((s) => (
        <ChevronRow
          key={s.id}
          label={`${exerciseTypeLabel(s.exerciseType)} · ${formatDuration(sessionMinutes(s))} · ${formatDateTime(s.start)}`}
          onPress={() => onOpen(s.id)}
        />
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
});
