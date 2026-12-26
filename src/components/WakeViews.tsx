// Semainier des levers (Réglages > Mes cibles) et exception « Demain » de l'écran « Ta nuit ».

import { Pressable, StyleSheet } from 'react-native';

import { addDays } from '@/domain/dates';
import { SETTINGS } from '@/domain/settings';
import { WAKE_SETTING } from '@/domain/texts/sleepPrep';
import { chosenWake, shiftWake, WEEK_ORDER } from '@/domain/wakePlan';

import { AppText } from './AppText';
import { SettingRow, SettingsGroup, TimeStepper } from './SettingsControls';
import { colors, fonts, TOUCH } from './theme';
import { useWakePlan } from './useWakePlan';

export function WakeWeek() {
  const { plan, setWeek } = useWakePlan();
  if (!plan) return null;
  const w = WAKE_SETTING;
  return (
    <SettingsGroup title={w.title} footer={w.footer}>
      {WEEK_ORDER.map((weekday) => {
        const day = w.days[weekday];
        const value = plan.week[weekday] ?? null;
        return (
          <SettingRow key={weekday} label={day}>
            {value !== null && (
              <Pressable accessibilityRole="button" accessibilityLabel={w.reset(day)} onPress={() => setWeek(weekday, null)} style={styles.auto}>
                <AppText style={styles.autoText}>{w.auto}</AppText>
              </Pressable>
            )}
            <TimeStepper
              label={w.a11y(day)}
              text={value === null ? w.auto : w.time(value)}
              onMinus={() => setWeek(weekday, shiftWake(value, -1, null))}
              onPlus={() => setWeek(weekday, shiftWake(value, 1, null))}
            />
          </SettingRow>
        );
      })}
    </SettingsGroup>
  );
}

/** `habit` : lever prévu d'après les habitudes (minutes), point de départ sans réglage. */
export function TomorrowWake({ today, habit }: { today: string; habit: number | null }) {
  const { plan, setDate } = useWakePlan();
  if (!plan) return null;
  const w = WAKE_SETTING;
  const tomorrow = addDays(today, 1);
  const own = plan.dates[tomorrow] ?? null;
  const planned = chosenWake(plan, tomorrow) ?? habit;
  const change = (delta: number) =>
    setDate(tomorrow, shiftWake(planned ?? SETTINGS.sleepPrep.wakeDefaultMinutes, delta, null));
  return (
    <SettingsGroup title={w.tomorrowA11y}>
      <SettingRow label={w.tomorrow} hint={w.tomorrowHelp}>
        <TimeStepper
          label={w.tomorrowA11y}
          text={planned === null ? w.auto : w.time(planned)}
          onMinus={() => change(-1)}
          onPlus={() => change(1)}
        />
      </SettingRow>
      {own !== null && (
        <Pressable accessibilityRole="button" onPress={() => setDate(tomorrow, null)} style={styles.reset}>
          <AppText style={styles.autoText}>{w.tomorrowReset}</AppText>
        </Pressable>
      )}
    </SettingsGroup>
  );
}

const styles = StyleSheet.create({
  auto: { minHeight: TOUCH, minWidth: TOUCH, alignItems: 'center', justifyContent: 'center' },
  autoText: { fontFamily: fonts.body600, fontSize: 13, color: colors.infoText },
  reset: { minHeight: TOUCH, justifyContent: 'center' },
});
