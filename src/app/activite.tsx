// Écran « Corriger l'activité » (lot 7, étape 1 ; DESIGN.md, « Écrans du lot 7 ») : nature réelle d'une activité,
// montée et poids du sac facultatifs, « Toujours classer ainsi » après deux corrections identiques.

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { cancelEffortReminder } from '@/background/effortReminder';
import { AppText } from '@/components/AppText';
import { PrimaryButton, SecondaryButton } from '@/components/Buttons';
import { Card } from '@/components/Card';
import { formatDateTime, formatDuration } from '@/components/format';
import { CheckIcon } from '@/components/Icons';
import { ListRow, RowGroup } from '@/components/ListRows';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { NumberField, SettingRow, SettingsGroup, Switch } from '@/components/SettingsControls';
import { colors, fonts, radius, tint, TOUCH } from '@/components/theme';
import { reloadFromDb } from '@/components/useHealthData';
import { loadActivityRules, loadCorrections, saveActivityRule, saveCorrection } from '@/db/activityCorrection';
import { loadExercises } from '@/db/healthData';
import {
  canOfferRule,
  correctionToSave,
  firstChoices,
  hasClimb,
  originalTypeOf,
  type ActivityCorrection,
  type ActivityRule,
  type CorrectedSession,
} from '@/domain/activityCorrection';
import { EXERCISE_TYPE_LABEL, exerciseTypeLabel } from '@/domain/exerciseTypes';
import { parseNumber } from '@/domain/profile';
import { sessionMinutes } from '@/domain/sessionEffort';
import { SETTINGS } from '@/domain/settings';
import { isStrengthSession } from '@/domain/strength';
import { ACTIVITY } from '@/domain/texts/activities';
import { ERRORS, frenchNumber } from '@/domain/texts/common';
import { watchRow } from '@/domain/texts/suunto';

const s = SETTINGS.activityCorrection;
const DAY_MS = 24 * 60 * 60 * 1000;
const ALL_TYPES = Object.keys(EXERCISE_TYPE_LABEL)
  .map(Number)
  .sort((a, b) => exerciseTypeLabel(a).localeCompare(exerciseTypeLabel(b), 'fr'));

type Data = { session: CorrectedSession; corrections: Map<string, ActivityCorrection>; rules: ActivityRule[] };

export default function CorrectActivityScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<Data | null | undefined>(undefined);
  const [type, setType] = useState(0);
  const [elevationM, setElevation] = useState<number | null>(null);
  const [packKg, setPack] = useState<number | null>(null);
  const [always, setAlways] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Relu au retour de l'import Suunto ou de la séance de la montre.
  useFocusEffect(
    useCallback(() => {
    (async () => {
      const [sessions, corrections, rules] = await Promise.all([
        loadExercises(Date.now() - s.windowDays * DAY_MS),
        loadCorrections(),
        loadActivityRules(),
      ]);
      const session = sessions.find((x) => x.id === id);
      if (!session) return setData(null);
      setType(session.exerciseType);
      setElevation(session.elevationM ?? null);
      setPack(session.packKg ?? null);
      setData({ session, corrections, rules });
    })().catch(() => setError(ACTIVITY.loadError));
    }, [id]),
  );

  function edit(change: () => void) {
    setSaved(false);
    change();
  }

  async function store(newType: number, details: { elevationM: number | null; packKg: number | null }) {
    if (!data) return;
    setBusy(true);
    setError(null);
    try {
      const { session } = data;
      const from = originalTypeOf(session);
      const offered = !session.watch && canOfferRule(session.id, from, newType, data.corrections.values(), data.rules);
      await saveCorrection(session.id, correctionToSave(session, newType, details, data.rules), Date.now());
      if (always && offered) await saveActivityRule({ fromType: from, toType: newType, sinceMs: session.start });
      // La musculation a son propre rappel : la notification « Note ta séance » n'a plus lieu d'être.
      if (isStrengthSession({ exerciseType: newType })) await cancelEffortReminder(session.id);
      const [corrections, rules] = await Promise.all([loadCorrections(), loadActivityRules()]);
      setData({ session: { ...session, exerciseType: newType, originalType: from }, corrections, rules });
      setType(newType);
      setElevation(details.elevationM);
      setPack(details.packKg);
      setAlways(false);
      setSaved(true);
      await reloadFromDb();
    } catch {
      setSaved(false);
      setError(ERRORS.save);
    } finally {
      setBusy(false);
    }
  }

  const session = data?.session;
  const from = session ? originalTypeOf(session) : 0;
  // Type donné par la montre : une règle sur le type du bracelet n'aurait pas d'effet.
  const offerRule = !!data && !data.session.watch && canOfferRule(data.session.id, from, type, data.corrections.values(), data.rules);
  const climb = hasClimb(type);

  return (
    <Screen bottomInset>
      <BackHeader title={ACTIVITY.title} onBack={() => router.back()} />
      {data === null && (
        <Card>
          <AppText variant="bodySmall" style={styles.soft}>
            {ACTIVITY.notFound}
          </AppText>
        </Card>
      )}
      {session && (
        <>
          <Card style={styles.head}>
            <AppText variant="strong">
              {exerciseTypeLabel(session.exerciseType)} · {formatDuration(sessionMinutes(session))}
            </AppText>
            <AppText variant="bodySmall" style={styles.soft}>
              {formatDateTime(session.start)}
            </AppText>
            <AppText variant="small">
              {ACTIVITY.source} : {exerciseTypeLabel(from)}
            </AppText>
          </Card>

          <AppText variant="label" accessibilityRole="header">
            {ACTIVITY.choose}
          </AppText>
          <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={ACTIVITY.choose}>
            {(showAll ? ALL_TYPES : firstChoices(type)).map((t) => (
              <TypeOption key={t} label={exerciseTypeLabel(t)} selected={t === type} onPress={() => edit(() => setType(t))} />
            ))}
          </View>
          <Pressable accessibilityRole="button" onPress={() => setShowAll(!showAll)} style={styles.link}>
            <AppText style={styles.linkText}>{showAll ? ACTIVITY.fewerTypes : ACTIVITY.allTypes}</AppText>
          </Pressable>

          {climb && (
            <SettingsGroup title={ACTIVITY.optional}>
              <SettingRow label={ACTIVITY.elevation}>
                <NumberField
                  label={ACTIVITY.elevationA11y}
                  value={elevationM}
                  unit="m"
                  parse={(v) => parseNumber(v, 0, s.elevationMaxM)}
                  format={frenchNumber}
                  onCommit={(v) => edit(() => setElevation(v))}
                />
              </SettingRow>
              <SettingRow label={ACTIVITY.pack}>
                <NumberField
                  label={ACTIVITY.packA11y}
                  value={packKg}
                  unit="kg"
                  parse={(v) => parseNumber(v, 0, s.packMaxKg, 1)}
                  format={frenchNumber}
                  onCommit={(v) => edit(() => setPack(v))}
                />
              </SettingRow>
            </SettingsGroup>
          )}

          {(session.watch || climb) && (
            <RowGroup>
              <ListRow
                row={watchRow(session.watch)}
                onPress={() =>
                  session.watch ? router.push({ pathname: '/seance-suunto', params: { id: session.watch.ids[0] } }) : router.push('/suunto')
                }
              />
            </RowGroup>
          )}

          {offerRule && (
            <SettingsGroup title={ACTIVITY.next} footer={ACTIVITY.alwaysHint}>
              <SettingRow label={ACTIVITY.always(from)}>
                <Switch label={ACTIVITY.always(from)} value={always} onChange={(v) => edit(() => setAlways(v))} />
              </SettingRow>
            </SettingsGroup>
          )}
        </>
      )}

      {error && <RichText variant="bodySmall" text={error} style={{ color: colors.low }} />}
      {session && (
        <>
          <PrimaryButton
            title={saved ? ACTIVITY.saved : ACTIVITY.save}
            done={saved}
            busy={busy}
            onPress={() => store(type, climb ? { elevationM, packKg } : { elevationM: null, packKg: null })}
          />
          {session.exerciseType !== from && (
            <SecondaryButton
              title={ACTIVITY.restore}
              disabled={busy}
              onPress={() => store(from, hasClimb(from) ? { elevationM, packKg } : { elevationM: null, packKg: null })}
            />
          )}
          <AppText variant="small">{ACTIVITY.footnote}</AppText>
        </>
      )}
    </Screen>
  );
}

function TypeOption({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.option, selected && styles.optionOn, pressed && { opacity: 0.7 }]}>
      <AppText style={styles.optionText}>{label}</AppText>
      {selected && <CheckIcon size={20} color={colors.infoText} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  soft: { color: colors.textSoft },
  list: { gap: 8 },
  option: {
    minHeight: 56,
    paddingHorizontal: 16,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  optionOn: { borderColor: colors.info, backgroundColor: tint(colors.info) },
  optionText: { flex: 1, fontFamily: fonts.body500, fontSize: 15 },
  link: { minHeight: TOUCH, justifyContent: 'center' },
  linkText: { fontFamily: fonts.body600, fontSize: 14, color: colors.infoText },
});
