// Réglages > Mon profil (refonte des écrans, étape 4) : cœur et ville.

import { useRouter } from 'expo-router';

import { BackHeader, Screen } from '@/components/Screen';
import { ChoiceChips, NumberField, SettingRow, SettingsGroup, TimeStepper } from '@/components/SettingsControls';
import { useUserSettings } from '@/components/useUserSettings';
import { cityById } from '@/domain/daylight';
import { effectiveHrMax, estimateHrMax, parseBirthYear, parseNumber, type Sex } from '@/domain/profile';
import { SETTINGS } from '@/domain/settings';
import { CITY_SETTING } from '@/domain/texts/daylight';
import { REGLAGES } from '@/domain/texts/reglages';
import { SETTINGS_ROWS } from '@/domain/texts/reglagesRows';

const SEX_OPTIONS = [
  { value: 'male', label: 'Homme' },
  { value: 'female', label: 'Femme' },
] as const;
const asInt = (v: number) => String(v);

export default function ProfileScreen() {
  const router = useRouter();
  const { user, save } = useUserSettings();

  /** Ville du soleil : on passe d'une ville à l'autre de la liste. */
  function shiftCity(delta: number) {
    if (!user) return;
    const list = SETTINGS.daylight.cities;
    const index = list.findIndex((c) => c.id === user.cityId);
    save('cityId', list[(index + delta + list.length) % list.length].id);
  }

  if (!user) {
    return (
      <Screen bottomInset>
        <BackHeader title={SETTINGS_ROWS.profile} onBack={() => router.back()} />
      </Screen>
    );
  }
  const now = new Date();
  const p = SETTINGS.profile;
  const estimated = estimateHrMax(user.birthYear, now);
  const hrMax = effectiveHrMax(user, now);

  return (
    <Screen bottomInset>
      <BackHeader title={SETTINGS_ROWS.profile} onBack={() => router.back()} />

      <SettingsGroup
        title="Profil cardiaque"
        footer="Sert au calcul de la charge. Laisse la valeur estimée si tu ne connais pas la tienne.">
        <SettingRow label="Année de naissance">
          <NumberField
            label="Année de naissance"
            value={user.birthYear}
            placeholder={REGLAGES.empty}
            unit=""
            parse={(s) => parseBirthYear(s, now)}
            format={asInt}
            onCommit={(v) => save('birthYear', v)}
          />
        </SettingRow>
        <SettingRow label="Sexe" hint={user.sex === null ? REGLAGES.choose : undefined}>
          <ChoiceChips<Sex> label="Sexe" options={SEX_OPTIONS} value={user.sex} onChange={(v) => save('sex', v)} />
        </SettingRow>
        <SettingRow
          label="FC max"
          hint={
            hrMax === null
              ? 'Renseigne ton année de naissance pour l’estimer.'
              : hrMax.source === 'estimated'
                ? 'estimée'
                : estimated !== null
                  ? `saisie (estimation : ${estimated} bpm)`
                  : 'saisie'
          }>
          <NumberField
            label="Fréquence cardiaque maximale"
            value={user.hrMaxBpm}
            placeholder={estimated === null ? REGLAGES.empty : String(estimated)}
            unit="bpm"
            parse={(s) => parseNumber(s, p.hrMaxMin, p.hrMaxMax)}
            format={asInt}
            onCommit={(v) => save('hrMaxBpm', v)}
          />
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup title="Ma ville">
        <SettingRow label={CITY_SETTING.label} hint={CITY_SETTING.hint}>
          <TimeStepper
            label={CITY_SETTING.a11y}
            text={cityById(user.cityId).name}
            minusLabel={CITY_SETTING.previous}
            plusLabel={CITY_SETTING.next}
            onMinus={() => shiftCity(-1)}
            onPlus={() => shiftCity(1)}
          />
        </SettingRow>
      </SettingsGroup>
    </Screen>
  );
}
