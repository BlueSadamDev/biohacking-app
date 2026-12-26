// Jours disponibles, week-end gardé pour l'endurance et jour de la sortie longue (lot 7) : questionnaire et
// « Organiser ma semaine ».

import { Pressable, StyleSheet, View } from 'react-native';

import { ORGANIZE } from '@/domain/texts/programAdjust';
import { WEEKDAYS } from '@/domain/texts/program';

import { AppText } from './AppText';
import { SettingRow, SettingsGroup, Switch } from './SettingsControls';
import { colors, fonts, radius, TOUCH } from './theme';

const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const WEEKEND = [6, 0];

export const toggled = <T,>(all: readonly T[] | undefined, item: T): T[] => (all?.includes(item) ? all.filter((x) => x !== item) : [...(all ?? []), item]);

export type WeekChoice = { weekdays: number[]; longDay: number | undefined; weekendEndurance: boolean };

/** `long` faux (objectif force) : seulement les jours disponibles. */
export function WeekPicker({ value, onChange, long = true }: { value: WeekChoice; onChange: (v: WeekChoice) => void; long?: boolean }) {
  const { weekdays, longDay, weekendEndurance } = value;
  const hasWeekend = WEEKEND.some((d) => weekdays.includes(d));
  // Week-end gardé pour l'endurance : la sortie longue y va aussi.
  const longChoices = WEEK_ORDER.filter((d) => weekdays.includes(d) && (!weekendEndurance || !hasWeekend || WEEKEND.includes(d)));
  const update = (patch: Partial<WeekChoice>) => {
    const next = { ...value, ...patch };
    const weekend = WEEKEND.filter((d) => next.weekdays.includes(d));
    if (weekend.length === 0) next.weekendEndurance = false;
    if (next.longDay !== undefined && !next.weekdays.includes(next.longDay)) next.longDay = undefined;
    if (next.weekendEndurance && (next.longDay === undefined || !WEEKEND.includes(next.longDay))) next.longDay = weekend[0];
    onChange(next);
  };
  const names = (days: readonly number[]) => days.map((d) => [d, WEEKDAYS[d]] as const);
  return (
    <>
      <AppText variant="label">{ORGANIZE.days}</AppText>
      <Chips items={names(WEEK_ORDER)} selected={weekdays} onToggle={(d) => update({ weekdays: toggled(weekdays, d) })} multiple />
      {!long ? null : hasWeekend ? (
        <SettingsGroup title="" footer={ORGANIZE.weekendHelp}>
          <SettingRow label={ORGANIZE.weekend}>
            <Switch label={ORGANIZE.weekend} value={weekendEndurance} onChange={(v) => update({ weekendEndurance: v })} />
          </SettingRow>
        </SettingsGroup>
      ) : (
        <AppText variant="small">{ORGANIZE.noWeekend}</AppText>
      )}
      {long && weekdays.length >= 2 && (
        <>
          <AppText variant="label">{ORGANIZE.long}</AppText>
          <Chips items={names(longChoices)} selected={longDay === undefined ? [] : [longDay]} onToggle={(d) => update({ longDay: d })} />
        </>
      )}
    </>
  );
}

export function Chips<T extends string | number>(props: { items: readonly (readonly [T, string])[]; selected: readonly T[]; onToggle: (v: T) => void; multiple?: boolean }) {
  return (
    <View style={styles.chips}>
      {props.items.map(([v, label]) => {
        const on = props.selected.includes(v);
        return (
          <Pressable
            key={v}
            accessibilityRole={props.multiple ? 'checkbox' : 'radio'}
            accessibilityState={props.multiple ? { checked: on } : { selected: on }}
            onPress={() => props.onToggle(v)}
            style={[styles.chip, on && styles.chipOn]}>
            <AppText style={[styles.chipText, on && { color: colors.bg }]}>{label}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: TOUCH, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, justifyContent: 'center' },
  chipOn: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { fontFamily: fonts.body600, fontSize: 13, color: colors.textSoft },
});
