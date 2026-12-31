// Carte « Aujourd'hui » de l'onglet Programme (lot 12, DESIGN.md « Écrans du lot 12 »).

import { StyleSheet, View } from 'react-native';

import type { SwapOffer } from '@/domain/programSwap';
import { SWAP } from '@/domain/texts/programSwap';
import { weekday } from '@/domain/texts/programWeek';

import { PrimaryButton, SecondaryButton } from './Buttons';
import { Card } from './Card';
import { AppText } from './AppText';
import { RichText } from './RichText';
import { colors, tint } from './theme';

export function SwapCard({ offer, onAnswer }: { offer: SwapOffer; onAnswer: (accept: boolean) => void }) {
  const { target } = offer;
  return (
    <Card style={styles.card}>
      <AppText variant="label" accessibilityRole="header">
        {SWAP.title}
      </AppText>
      <RichText variant="bodySmall" text={SWAP.reason(offer.session)} />
      <RichText variant="bodySmall" text={target ? SWAP.proposal(target, weekday(target.day).toLowerCase()) : SWAP.none} />
      {target && (
        <View style={styles.buttons}>
          <PrimaryButton title={target.easy ? SWAP.swap : SWAP.move} onPress={() => onAnswer(true)} />
          <SecondaryButton title={SWAP.keep} onPress={() => onAnswer(false)} />
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10, backgroundColor: tint(colors.info) },
  buttons: { gap: 8 },
});
