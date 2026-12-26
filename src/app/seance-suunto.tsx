// « Séance Suunto » (lot 7, étape 2 ; DESIGN.md, « Écrans du lot 7 ») : totaux lus dans le fichier FIT, réunion avec
// l'activité du bracelet, poids du sac facultatif, séparation et suppression.

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { PrimaryButton, SecondaryButton } from '@/components/Buttons';
import { Card } from '@/components/Card';
import { formatDateTime, formatDuration } from '@/components/format';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { NumberField } from '@/components/SettingsControls';
import { colors } from '@/components/theme';
import { reloadFromDb } from '@/components/useHealthData';
import { loadExercises } from '@/db/healthData';
import { deleteWatchSession, loadWatchSession, saveWatchPack, setWatchSeparate } from '@/db/watchSessions';
import { parseNumber } from '@/domain/profile';
import { sessionMinutes } from '@/domain/sessionEffort';
import { SETTINGS } from '@/domain/settings';
import { ERRORS, frenchNumber } from '@/domain/texts/common';
import { SUUNTO, totalsRows, watchTypeLabel } from '@/domain/texts/suunto';
import { SUUNTO_ORIGIN, type WatchSession } from '@/domain/watchSessions';

type Data = { watch: WatchSession; joined: boolean };

export default function SuuntoSessionScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<Data | null | undefined>(undefined);
  const [packKg, setPack] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const read = useCallback(async () => {
    const watch = await loadWatchSession(id);
    if (!watch) return setData(null);
    const session = (await loadExercises(watch.start)).find((s) => s.watch?.ids.includes(id));
    setData({ watch, joined: !!session && session.origin !== SUUNTO_ORIGIN });
    setPack(watch.packKg);
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      read().catch(() => setError(SUUNTO.loadError));
    }, [read]),
  );

  async function run(action: () => Promise<void>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await action();
      await reloadFromDb();
      return true;
    } catch {
      setError(ERRORS.save);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const save = () => run(() => saveWatchPack(id, packKg)).then(setSaved);
  const changeSeparate = (separate: boolean) =>
    run(async () => {
      await setWatchSeparate(id, separate);
      await saveWatchPack(id, packKg);
      await read();
    });

  function confirmRemove() {
    Alert.alert(SUUNTO.removeTitle, SUUNTO.removeHelp, [
      { text: SUUNTO.cancel, style: 'cancel' },
      {
        text: SUUNTO.removeConfirm,
        style: 'destructive',
        onPress: () => void run(() => deleteWatchSession(id)).then((ok) => ok && router.back()),
      },
    ]);
  }

  return (
    <Screen bottomInset>
      <BackHeader title={SUUNTO.title} onBack={() => router.back()} />
      {data === null && <AppText variant="bodySmall">{SUUNTO.notFound}</AppText>}
      {data && (
        <>
          <Card style={styles.card}>
            <AppText variant="strong">{watchTypeLabel(data.watch)}</AppText>
            <AppText variant="small">
              {formatDateTime(data.watch.start)} · {formatDuration(sessionMinutes(data.watch))}
            </AppText>
            {totalsRows(data.watch).map((r) => (
              <Line key={r.label} label={r.label} value={r.value} />
            ))}
          </Card>
          <Card style={styles.card}>
            <AppText variant="label">{data.joined ? SUUNTO.joinedTitle : SUUNTO.aloneTitle}</AppText>
            <RichText variant="constat" text={data.joined ? SUUNTO.joined : data.watch.separate ? SUUNTO.separated : SUUNTO.alone} />
            {data.joined && <Line label={SUUNTO.watch} value={SUUNTO.watchGives} />}
            {data.joined && <Line label={SUUNTO.bracelet} value={SUUNTO.braceletGives} />}
          </Card>
          <View style={styles.pack}>
            <AppText variant="bodySmall">{SUUNTO.pack}</AppText>
            <NumberField
              live
              label={SUUNTO.packA11y}
              value={packKg}
              unit="kg"
              parse={(v) => parseNumber(v, 0, SETTINGS.activityCorrection.packMaxKg, 1)}
              format={frenchNumber}
              onCommit={(v) => {
                setSaved(false);
                setPack(v);
              }}
            />
          </View>
        </>
      )}
      {error && <RichText variant="bodySmall" text={error} style={{ color: colors.low }} />}
      {data && (
        <>
          <PrimaryButton title={saved ? SUUNTO.saved : SUUNTO.save} done={saved} busy={busy} onPress={save} />
          {data.joined && <SecondaryButton title={SUUNTO.separate} disabled={busy} onPress={() => changeSeparate(true)} />}
          {data.watch.separate && <SecondaryButton title={SUUNTO.join} disabled={busy} onPress={() => changeSeparate(false)} />}
          <SecondaryButton title={SUUNTO.remove} color={colors.low} disabled={busy} onPress={confirmRemove} />
          <AppText variant="small">{SUUNTO.footnote}</AppText>
        </>
      )}
    </Screen>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line} accessible accessibilityLabel={`${label}, ${value}`}>
      <AppText variant="bodySmall" style={styles.lineLabel}>
        {label}
      </AppText>
      <AppText variant="bodySmall" style={styles.lineValue}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  pack: { gap: 8 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  lineLabel: { flexShrink: 1, color: colors.textSoft },
  lineValue: { flexShrink: 1, textAlign: 'right' },
});
