// Réglages > Notifications : ajustement d'une alerte (lot 5c, étape 4 ; DESIGN.md « Écrans du lot 5c »).
// Carte de proposition au style de la carte « Recommandation du jour », en `info` ; groupe « Alertes ajustées ».

import { StyleSheet, View } from 'react-native';

import type { AdjustedAlert, TuningProposal } from '@/domain/alertTuning';
import { SETTINGS } from '@/domain/settings';
import { ALERT_TUNING } from '@/domain/texts/reglages';

import { AppText } from './AppText';
import { PrimaryButton, SecondaryButton } from './Buttons';
import { formatShortDate } from './format';
import { RichText } from './RichText';
import { colors, radius, tint } from './theme';

const PROTEIN_WINDOW = SETTINGS.alerts.proteinWindowDays;

export function TuningProposalCard({
  proposal,
  test,
  busy,
  onAdjust,
  onKeep,
}: {
  proposal: TuningProposal;
  /** Proposition forcée (APK de développement) : vrais comptages, sans constat en relief. */
  test: boolean;
  busy: boolean;
  onAdjust: () => void;
  onKeep: () => void;
}) {
  const p = proposal;
  return (
    <View style={styles.card}>
      <AppText variant="label" style={{ color: colors.info }}>
        {ALERT_TUNING.proposalLabel(p.rule)}
      </AppText>
      <RichText
        variant="constat"
        text={test ? ALERT_TUNING.testFinding(p.falseAlarm, p.total) : ALERT_TUNING.finding(p.falseAlarm, p.total, SETTINGS.alertTuning.windowDays)}
      />
      <AppText variant="bodySmall" style={{ color: colors.textSoft }}>
        {ALERT_TUNING.why(p.rule)}
      </AppText>
      <AppText variant="small">{ALERT_TUNING.change(p.rule, p.from, p.to, PROTEIN_WINDOW)}</AppText>
      <View style={styles.buttons}>
        <View style={styles.flex}>
          <PrimaryButton title={ALERT_TUNING.adjust} onPress={onAdjust} disabled={busy} />
        </View>
        <View style={styles.flex}>
          <SecondaryButton title={ALERT_TUNING.keep} onPress={onKeep} disabled={busy} />
        </View>
      </View>
    </View>
  );
}

/** Une alerte ajustée : seuil avant → après, date, avis, prochain ajustement possible, « Rétablir l'ancien seuil ». */
export function AdjustedAlertRow({ item, busy, onRestore }: { item: AdjustedAlert; busy: boolean; onRestore: () => void }) {
  const a = item.adjustment;
  return (
    <View style={styles.row}>
      <AppText variant="strong">{ALERT_TUNING.ruleName(item.rule)}</AppText>
      <AppText variant="bodySmall">{ALERT_TUNING.change(item.rule, item.from, item.to, PROTEIN_WINDOW)}</AppText>
      <AppText variant="small">{ALERT_TUNING.adjustedOn(formatShortDate(a.day), a.falseAlarm, a.total)}</AppText>
      <AppText variant="small">{ALERT_TUNING.nextOn(formatShortDate(item.nextDay))}</AppText>
      <View style={styles.restore}>
        <SecondaryButton title={ALERT_TUNING.restore} onPress={onRestore} disabled={busy} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 16,
    gap: 6,
    borderColor: colors.info,
    backgroundColor: tint(colors.info),
  },
  buttons: { flexDirection: 'row', gap: 12, marginTop: 8 },
  flex: { flex: 1 },
  row: { padding: 16, gap: 4 },
  restore: { marginTop: 8 },
});
