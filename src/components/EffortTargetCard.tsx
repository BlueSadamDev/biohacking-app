// Carte « Cible d'effort du jour » de l'écran « Ton effort » (lot 5e, F11 point 4 ; DESIGN.md, « Écrans du lot 5e ») :
// fourchette de charge pour aujourd'hui, équivalent en minutes, jauge (déjà fait + fourchette en
// pointillés) et, toujours, la phrase de prudence. Sans cible : la raison en une phrase, avec l'action.

import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { EffortTarget } from '@/domain/effortTarget';
import { SETTINGS } from '@/domain/settings';
import {
  EFFORT_TARGET,
  effortTargetConstat,
  effortTargetDetail,
  effortTargetProgress,
} from '@/domain/texts/effortTarget';
import { LOAD } from '@/domain/texts/today';

import { AppText } from './AppText';
import { SecondaryButton } from './Buttons';
import { Card, UpdatingNote } from './Card';
import { Gauge } from './Controls';
import { RichText } from './RichText';
import { colors } from './theme';

/** `updating` : synchro en cours, la charge du jour peut encore changer. */
export function EffortTargetCard({ target, updating }: { target: EffortTarget | null; updating?: boolean }) {
  const router = useRouter();
  if (!target) return null;

  let body: React.ReactNode;
  if (target.state === 'period') {
    body = <RichText variant="constat" text={SETTINGS.periods.advice[target.type]} />;
  } else if (target.state === 'profile-missing') {
    const what = target.missing.map((m) => (m === 'sex' ? LOAD.missingSex : LOAD.missingHrMax)).join(' et ');
    body = (
      <>
        <AppText variant="bodySmall" style={styles.soft}>
          {EFFORT_TARGET.profileMissing(what)}
        </AppText>
        <SecondaryButton title={LOAD.openSettings} onPress={() => router.push('/reglages/profil')} />
      </>
    );
  } else if (target.state === 'calibrating') {
    body = <RichText variant="constat" text={EFFORT_TARGET.calibrating(target.days, target.required)} />;
  } else if (target.state === 'not-measured') {
    body = (
      <>
        <RichText variant="constat" text={EFFORT_TARGET.notMeasured} />
        <AppText variant="bodySmall" style={styles.soft}>
          {EFFORT_TARGET.notMeasuredAction}
        </AppText>
      </>
    );
  } else if (target.state === 'no-score') {
    body = <RichText variant="constat" text={EFFORT_TARGET.noScore} />;
  } else {
    const progress = effortTargetProgress(target);
    body = (
      <>
        <RichText variant="constat" text={effortTargetConstat(target)} />
        <AppText variant="bodySmall" style={styles.soft}>
          {effortTargetDetail(target)}
        </AppText>
        {progress && <RichText variant="constat" text={progress} />}
        <Gauge
          value={target.done}
          max={target.gaugeMax}
          range={{ from: target.low, to: target.high }}
          minLabel="0"
          midLabel={EFFORT_TARGET.done(target.done)}
          maxLabel={String(target.gaugeMax)}
          accessibilityLabel={EFFORT_TARGET.doneOf(target.done, target.low, target.high)}
        />
      </>
    );
  }

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <AppText variant="label" style={styles.flex}>
          {EFFORT_TARGET.title}
        </AppText>
        {updating && <UpdatingNote />}
      </View>
      {body}
      <AppText variant="small" style={styles.prudence}>
        {EFFORT_TARGET.prudence}
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  soft: { color: colors.textSoft },
  prudence: { fontSize: 12, color: colors.textMuted },
});
