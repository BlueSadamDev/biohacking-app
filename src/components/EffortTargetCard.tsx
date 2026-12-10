// Carte « Cible d'effort du jour » de l'accueil (lot 5e, F11 point 4 ; DESIGN.md, « Écrans du lot 5e ») :
// fourchette de charge pour aujourd'hui, équivalent en minutes, jauge (déjà fait + fourchette en
// pointillés) et, toujours, la phrase de prudence. Sans cible : la raison en une phrase, avec l'action.

import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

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
import { Card } from './Card';
import { Gauge } from './Controls';
import { RichText } from './RichText';
import { colors } from './theme';

export function EffortTargetCard({ target }: { target: EffortTarget | null }) {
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
        <SecondaryButton title={LOAD.openSettings} onPress={() => router.push('/reglages')} />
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
      <AppText variant="label">{EFFORT_TARGET.title}</AppText>
      {body}
      <AppText variant="small" style={styles.prudence}>
        {EFFORT_TARGET.prudence}
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  soft: { color: colors.textSoft },
  prudence: { fontSize: 12, color: colors.textMuted },
});
