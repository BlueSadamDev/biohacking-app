// Carte de l'onglet Programme quand une gêne est en cours (lot 11, DESIGN.md « Écrans du lot 11 »).

import { StyleSheet } from 'react-native';

import type { ProgramPain } from '@/domain/programPain';
import { PAIN_PROGRAM } from '@/domain/texts/pain';

import { SecondaryButton } from './Buttons';
import { Card } from './Card';
import { RichText } from './RichText';

export function PainProgramCard({ pain, onReplace }: { pain: ProgramPain; onReplace: (plannedId: string) => void }) {
  const stage = pain.pains[0].stage;
  const { replaceId } = pain;
  return (
    <Card style={styles.card}>
      {pain.pains.map((p) => (
        <RichText key={p.zone} variant="bodySmall" text={PAIN_PROGRAM.sentence(p)} />
      ))}
      <RichText variant="bodySmall" text={PAIN_PROGRAM.advice(stage, pain.flagged.size > 0)} />
      {pain.skip && <RichText variant="bodySmall" text={PAIN_PROGRAM.skip} />}
      {pain.pains.some((p) => p.stage === 'professional') && <RichText variant="bodySmall" text={PAIN_PROGRAM.professional} />}
      {replaceId && <SecondaryButton title={PAIN_PROGRAM.see} onPress={() => onReplace(replaceId)} />}
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: 10 } });
