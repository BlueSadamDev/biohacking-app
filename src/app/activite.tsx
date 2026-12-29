// Écran « Corriger l'activité » (lot 7, étape 1 ; DESIGN.md, « Écrans du lot 7 ») : nature réelle d'une activité,
// montée et poids du sac facultatifs, « Toujours classer ainsi » après deux corrections identiques.

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { cancelEffortReminder } from '@/background/effortReminder';
import { AppText } from '@/components/AppText';
import { PrimaryButton, SecondaryButton } from '@/components/Buttons';
import { Card } from '@/components/Card';
import { ChoiceOption } from '@/components/ChoiceOption';
import { formatDateTime, formatDuration } from '@/components/format';
import { ListRow, RowGroup } from '@/components/ListRows';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { NumberField, SettingRow, SettingsGroup, Switch } from '@/components/SettingsControls';
import { colors, fonts, TOUCH } from '@/components/theme';
import { WorkZoneCard } from '@/components/WorkZoneCard';
import { reloadFromDb } from '@/components/useHealthData';
import { loadActivityRules, loadCorrections, saveActivityRule, saveCorrection } from '@/db/activityCorrection';
import { loadExercises } from '@/db/healthData';
import { loadStrengthHistory } from '@/db/strength';
import { loadZoneAnswers, saveWorkZone } from '@/db/workZones';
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
import { dayKey } from '@/domain/dates';
import { parseNumber } from '@/domain/profile';
import { exercisesOf } from '@/domain/programWeek';
import { sessionMinutes } from '@/domain/sessionEffort';
import { SETTINGS } from '@/domain/settings';
import { isStrengthSession } from '@/domain/strength';
import { ACTIVITY, DAILY_WALK } from '@/domain/texts/activities';
import { ERRORS, frenchNumber } from '@/domain/texts/common';
import { watchRow } from '@/domain/texts/suunto';
import { hasWorkZone, proposeZone, type WorkZone, type ZoneProposal } from '@/domain/workZone';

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
  // Zone travaillée (lot 9) : réponse gardée ou proposée ; `touched` : choisie ou retirée ici.
  const [zone, setZone] = useState<{ value: WorkZone | null; from: ZoneProposal['from'] | null; touched: boolean }>({
    value: null,
    from: null,
    touched: false,
  });
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Relu au retour de l'import Suunto ou de la séance de la montre.
  useFocusEffect(
    useCallback(() => {
    (async () => {
      const [sessions, corrections, rules, answers, entries] = await Promise.all([
        loadExercises(Date.now() - s.windowDays * DAY_MS),
        loadCorrections(),
        loadActivityRules(),
        loadZoneAnswers(),
        loadStrengthHistory(),
      ]);
      const session = sessions.find((x) => x.id === id);
      if (!session) return setData(null);
      setType(session.exerciseType);
      setElevation(session.elevationM ?? null);
      setPack(session.packKg ?? null);
      setData({ session, corrections, rules });
      const kept = answers.find((a) => a.sessionId === session.id);
      const proposal = kept ? null : proposeZone({ id: session.id, day: dayKey(session.start) }, exercisesOf(session, entries), answers);
      setZone({ value: kept ? kept.zone : (proposal?.zone ?? null), from: proposal?.from ?? null, touched: false });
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
      // Comme dans « Note ta séance » : la proposition affichée est gardée avec « Enregistrer ».
      if (hasWorkZone(newType) && (zone.touched || zone.value !== null)) await saveWorkZone(session, zone.value, Date.now());
      // La musculation a son propre rappel : la notification « Note ta séance » n'a plus lieu d'être.
      if (isStrengthSession({ exerciseType: newType })) await cancelEffortReminder(session.id);
      const [corrections, rules] = await Promise.all([loadCorrections(), loadActivityRules()]);
      setData({ session: { ...session, exerciseType: newType, originalType: from, daily: false, confirmed: true }, corrections, rules });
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
              {session.daily ? DAILY_WALK.name : exerciseTypeLabel(session.exerciseType)} · {formatDuration(sessionMinutes(session))}
            </AppText>
            <AppText variant="bodySmall" style={styles.soft}>
              {formatDateTime(session.start)}
            </AppText>
            <AppText variant="small">
              {ACTIVITY.source} : {exerciseTypeLabel(from)}
            </AppText>
          </Card>

          {hasWorkZone(type) && (
            <WorkZoneCard
              value={zone.value}
              from={zone.from}
              day={new Date(session.start)}
              onChange={(value) => edit(() => setZone({ value, from: null, touched: true }))}
            />
          )}

          <AppText variant="label" accessibilityRole="header">
            {ACTIVITY.choose}
          </AppText>
          <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={ACTIVITY.choose}>
            {(showAll ? ALL_TYPES : firstChoices(type)).map((t) => (
              <ChoiceOption key={t} label={exerciseTypeLabel(t)} selected={t === type} onPress={() => edit(() => setType(t))} />
            ))}
          </View>
          <Pressable accessibilityRole="button" onPress={() => setShowAll(!showAll)} style={styles.link}>
            <AppText style={styles.linkText}>{showAll ? ACTIVITY.fewerTypes : ACTIVITY.allTypes}</AppText>
          </Pressable>

          {climb && (
            <SettingsGroup title={ACTIVITY.optional}>
              <SettingRow label={ACTIVITY.elevation}>
                <NumberField
                  live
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
                  live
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

const styles = StyleSheet.create({
  head: { gap: 6 },
  soft: { color: colors.textSoft },
  list: { gap: 8 },
  link: { minHeight: TOUCH, justifyContent: 'center' },
  linkText: { fontFamily: fonts.body600, fontSize: 14, color: colors.infoText },
});
