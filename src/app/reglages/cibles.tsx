// Réglages > Mes cibles (refonte des écrans, étape 4).

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

import { formatDecimal } from '@/components/format';
import { BackHeader, Screen } from '@/components/Screen';
import { NumberField, SettingRow, SettingsGroup, TimeStepper } from '@/components/SettingsControls';
import { useUserSettings } from '@/components/useUserSettings';
import { WakeWeek } from '@/components/WakeViews';
import { loadWeights } from '@/db/healthData';
import { weightByDay } from '@/domain/daily';
import { dayKey } from '@/domain/dates';
import { averageWeight, parseNumber, proteinTargetGrams } from '@/domain/profile';
import { SETTINGS } from '@/domain/settings';
import { hoursMinutes } from '@/domain/texts/common';
import { REGLAGES } from '@/domain/texts/reglages';
import { SETTINGS_ROWS } from '@/domain/texts/reglagesRows';
import { SLEEP_NEED_SETTING } from '@/domain/texts/sleepPrep';

const DAY_MS = 24 * 60 * 60 * 1000;
const asInt = (v: number) => String(v);
const asDecimal = (v: number) => formatDecimal(v, 1);

export default function TargetsScreen() {
  const router = useRouter();
  const { user, save } = useUserSettings();
  const [weight, setWeight] = useState<number | null>(null);
  useFocusEffect(
    useCallback(() => {
      loadWeights(Date.now() - (SETTINGS.targets.weightAverageDays + 1) * DAY_MS)
        .then((w) => setWeight(averageWeight(weightByDay(w), dayKey(new Date()))))
        .catch(() => setWeight(null));
    }, []),
  );

  /** Sommeil visé : par quarts d'heure, de 6 h à 10 h. */
  function shiftSleepNeed(delta: number) {
    if (!user) return;
    const p = SETTINGS.sleepPrep;
    const next = Math.min(p.needMaxMinutes, Math.max(p.needMinMinutes, user.sleepNeedMinutes + delta * p.needStepMinutes));
    if (next !== user.sleepNeedMinutes) save('sleepNeedMinutes', next);
  }

  if (!user) {
    return (
      <Screen bottomInset>
        <BackHeader title={SETTINGS_ROWS.targets} onBack={() => router.back()} />
      </Screen>
    );
  }
  const t = SETTINGS.targets;
  const proteinGrams = proteinTargetGrams(user.proteinGPerKg, weight);

  return (
    <Screen bottomInset>
      <BackHeader title={SETTINGS_ROWS.targets} onBack={() => router.back()} />

      <SettingsGroup
        title="Chaque jour et chaque semaine"
        footer={
          proteinGrams === null
            ? 'Ajoute une pesée pour calculer ta cible de protéines en grammes.'
            : `Soit ${proteinGrams} g de protéines par jour avec ton poids actuel (moyenne 7 j).`
        }>
        <SettingRow label="Poids visé">
          <NumberField
            label={REGLAGES.targetWeightA11y}
            value={user.targetWeightKg}
            placeholder={REGLAGES.empty}
            unit="kg"
            parse={(s) => parseNumber(s, SETTINGS.entry.weightMinKg, SETTINGS.entry.weightMaxKg, 1)}
            format={asDecimal}
            onCommit={(v) => save('targetWeightKg', v)}
          />
        </SettingRow>
        <SettingRow label="Protéines">
          <NumberField
            label={REGLAGES.proteinA11y}
            value={user.proteinGPerKg}
            unit="g/kg"
            parse={(s) => parseNumber(s, t.proteinGPerKgMin, t.proteinGPerKgMax, 1)}
            format={asDecimal}
            onCommit={(v) => save('proteinGPerKg', v ?? t.proteinGPerKgDefault)}
          />
        </SettingRow>
        <SettingRow label="Calories par jour">
          <NumberField
            label="Calories par jour"
            value={user.caloriesKcal}
            placeholder={REGLAGES.empty}
            unit="kcal"
            parse={(s) => parseNumber(s, t.caloriesMin, t.caloriesMax)}
            format={asInt}
            onCommit={(v) => save('caloriesKcal', v)}
          />
        </SettingRow>
        <SettingRow label="Séances par semaine">
          <NumberField
            label="Séances par semaine"
            value={user.sessionsPerWeek}
            unit="/ sem."
            parse={(s) => parseNumber(s, 0, t.sessionsPerWeekMax)}
            format={asInt}
            onCommit={(v) => save('sessionsPerWeek', v ?? t.sessionsPerWeekDefault)}
          />
        </SettingRow>
        <SettingRow label={SLEEP_NEED_SETTING.label} hint={SLEEP_NEED_SETTING.hint}>
          <TimeStepper
            label={SLEEP_NEED_SETTING.a11y}
            text={hoursMinutes(user.sleepNeedMinutes)}
            onMinus={() => shiftSleepNeed(-1)}
            onPlus={() => shiftSleepNeed(1)}
          />
        </SettingRow>
        <SettingRow label="Zone 2 par semaine">
          <NumberField
            label="Minutes de zone 2 par semaine"
            value={user.zone2TargetMinutes}
            unit="min"
            parse={(s) => parseNumber(s, 0, t.zone2MinutesMax)}
            format={asInt}
            onCommit={(v) => save('zone2TargetMinutes', v ?? t.zone2MinutesDefault)}
          />
        </SettingRow>
      </SettingsGroup>

      <WakeWeek />
    </Screen>
  );
}
