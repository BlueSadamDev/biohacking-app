// Expérience proposée (lot 6b ; DESIGN.md « Écrans du lot 6b ») : la carte de Mes expériences et la ligne
// « À vérifier par une expérience » sous la carte du lien concerné.

import { Pressable, StyleSheet, View } from 'react-native';

import type { Proposal } from '@/domain/proposal';
import { SETTINGS } from '@/domain/settings';
import { PROPOSAL } from '@/domain/texts/experiments';

import { AppText } from './AppText';
import { PrimaryButton, SecondaryButton } from './Buttons';
import { ChevronIcon } from './Icons';
import { RichText } from './RichText';
import { colors, fonts, radius, tint, TOUCH } from './theme';

export function ProposalCard({
  proposal,
  busy,
  onStart,
  onLater,
}: {
  proposal: Proposal;
  busy: boolean;
  onStart: () => void;
  onLater: () => void;
}) {
  const p = proposal;
  return (
    <View style={styles.card}>
      <AppText variant="label" style={{ color: colors.infoText }}>
        {PROPOSAL.label}
      </AppText>
      <RichText variant="constat" text={PROPOSAL.finding(p.kind, p.metric)} />
      <AppText style={styles.soft}>{PROPOSAL.evidence(p.certainty, p.source, p.days, p.yes)}</AppText>
      <AppText style={styles.soft}>{PROPOSAL.length(p.kind)}</AppText>
      <View style={styles.buttons}>
        <View style={styles.flex}>
          <PrimaryButton title={PROPOSAL.start} onPress={onStart} disabled={busy} />
        </View>
        <View style={styles.flex}>
          <SecondaryButton title={PROPOSAL.later} onPress={onLater} disabled={busy} />
        </View>
      </View>
      <AppText variant="small">{PROPOSAL.laterHelp(SETTINGS.experiments.proposal.skipDays)}</AppText>
    </View>
  );
}

export function CheckLink({ onPress, title = PROPOSAL.check }: { onPress: () => void; title?: string }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.check, pressed && { opacity: 0.7 }]}>
      <AppText style={styles.checkText}>{title}</AppText>
      <ChevronIcon size={20} color={colors.infoText} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 16,
    gap: 8,
    borderColor: colors.info,
    backgroundColor: tint(colors.info),
  },
  soft: { fontFamily: fonts.body400, fontSize: 13, color: colors.textSoft },
  buttons: { flexDirection: 'row', gap: 12, marginTop: 4 },
  flex: { flex: 1 },
  check: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.surfaceAlt,
  },
  checkText: { fontFamily: fonts.body600, fontSize: 14, color: colors.infoText },
});
