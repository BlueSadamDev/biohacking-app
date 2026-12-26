// Questionnaire « Sommet » (lot 7, étape 3 ; DESIGN.md, « Écrans du lot 7 ») : une question par écran, avec ce à quoi
// sert la réponse. Chaque « Suivant » garde les réponses : on peut quitter et reprendre.

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { PrimaryButton, SecondaryButton } from '@/components/Buttons';
import { ChoiceOption } from '@/components/ChoiceOption';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { NumberField, SettingRow, SettingsGroup, TimeStepper } from '@/components/SettingsControls';
import { colors, fonts, radius, TOUCH } from '@/components/theme';
import { loadPrograms, saveDraft } from '@/db/program';
import { loadBaseline } from '@/db/programData';
import { addDays, dayKey } from '@/domain/dates';
import { exerciseTypeLabel } from '@/domain/exerciseTypes';
import { parseNumber } from '@/domain/profile';
import { completeAnswers, isHighAltitude, isValidGoalDate, planMondays, type Baseline, type ClimbPlace, type Pain, type Relief, type SummitDraft } from '@/domain/program';
import { SETTINGS } from '@/domain/settings';
import { frenchNumber } from '@/domain/texts/common';
import { fullDate, monthYear, PAIN_TEXT, PLACE_TEXT, PROGRAM, QUESTIONS, RELIEF_TEXT, shortDay, WEEKDAYS } from '@/domain/texts/program';

const Q = QUESTIONS;
const P = SETTINGS.program;
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

type Context = { draft: SummitDraft; set: (patch: SummitDraft) => void; today: string; baseline: Baseline };
type Question = {
  key: string;
  text: { q: string; why: string };
  /** « Suivant » n'est actif qu'avec une réponse. */
  ready: (d: SummitDraft, today: string) => boolean;
  /** Valeur prudente de « Je ne sais pas » ; absente : la question demande une réponse. */
  unknown?: SummitDraft;
  /** Question sans effet pour cet objectif : sautée. */
  skip?: (d: SummitDraft) => boolean;
  view: (props: Context) => React.ReactNode;
};

const list = <T,>(all: readonly T[] | undefined, item: T): T[] => (all?.includes(item) ? all.filter((x) => x !== item) : [...(all ?? []), item]);

/** Choix unique : une réponse par ligne. */
function Options<T extends string | boolean>({ options, value, onChange }: { options: readonly [T, string][]; value: T | undefined; onChange: (v: T) => void }) {
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {options.map(([v, label]) => (
        <ChoiceOption key={label} label={label} selected={v === value} onPress={() => onChange(v)} />
      ))}
    </View>
  );
}

function NumberAnswer(props: { label: string; unit: string; value: number | null | undefined; max: number; onChange: (v: number | undefined) => void }) {
  return (
    <SettingRow label={props.label}>
      <NumberField
        live
        label={props.label}
        value={props.value ?? null}
        unit={props.unit}
        parse={(t) => parseNumber(t, 0, props.max)}
        format={frenchNumber}
        onCommit={(v) => props.onChange(v ?? undefined)}
      />
    </SettingRow>
  );
}

const QUESTION_LIST: Question[] = [
  {
    key: 'name',
    text: Q.name,
    ready: (d) => !!d.name?.trim(),
    view: ({ draft, set }) => (
      <TextInput
        value={draft.name ?? ''}
        onChangeText={(name) => set({ name })}
        maxLength={P.nameMax}
        placeholder={Q.name.placeholder}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={Q.name.placeholder}
        style={styles.input}
      />
    ),
  },
  { key: 'date', text: Q.date, ready: (d, today) => !!d.date && isValidGoalDate(today, d.date), view: (c) => <DateAnswer {...c} /> },
  {
    key: 'altitude',
    text: Q.altitude,
    // null : « Je ne sais pas » déjà répondu.
    ready: (d) => d.altitudeM !== undefined && d.altitudeM !== 0,
    unknown: { altitudeM: null },
    view: ({ draft, set }) => (
      <SettingsGroup title="">
        <NumberAnswer label={Q.altitude.label} unit="m" value={draft.altitudeM} max={P.altitudeMaxM} onChange={(altitudeM) => set({ altitudeM })} />
      </SettingsGroup>
    ),
  },
  {
    key: 'effort',
    text: Q.effort,
    ready: (d) => !!d.days && !!d.climbM,
    unknown: { days: 1, climbM: P.climbUnknownM },
    view: ({ draft, set }) => (
      <SettingsGroup title="">
        <NumberAnswer label={Q.effort.days} unit="j" value={draft.days} max={P.daysMax} onChange={(days) => set({ days })} />
        <NumberAnswer label={Q.effort.climb} unit="m" value={draft.climbM} max={P.climbMaxM} onChange={(climbM) => set({ climbM })} />
      </SettingsGroup>
    ),
  },
  {
    key: 'guide',
    text: Q.guide,
    ready: (d) => !!d.guide,
    view: ({ draft, set }) => (
      <Options options={[['yes', Q.guide.yes], ['no', Q.guide.no], ['undecided', Q.guide.undecided]]} value={draft.guide} onChange={(guide) => set({ guide })} />
    ),
  },
  {
    key: 'hours',
    text: Q.hours,
    ready: (d) => !!d.hours,
    view: ({ draft, set, baseline }) => {
      const hours = draft.hours ?? P.hoursUnknown;
      const change = (delta: number) => set({ hours: Math.min(P.hoursMax, Math.max(P.hoursMin, hours + delta)) });
      return (
        <SettingsGroup title="" footer={baseline.weeklyMinutes === null ? undefined : Q.hours.known}>
          <SettingRow label={Q.hours.label}>
            <TimeStepper label={Q.hours.label} text={Q.hours.value(hours)} onMinus={() => change(-1)} onPlus={() => change(1)} minusLabel="moins" plusLabel="plus" />
          </SettingRow>
        </SettingsGroup>
      );
    },
  },
  {
    key: 'days',
    text: Q.days,
    ready: (d) => (d.weekdays?.length ?? 0) >= 2 && d.longDay !== undefined,
    view: ({ draft, set }) => {
      const days = draft.weekdays ?? [];
      const toggle = (day: number) => {
        const weekdays = list(days, day);
        set({ weekdays, longDay: draft.longDay !== undefined && weekdays.includes(draft.longDay) ? draft.longDay : undefined });
      };
      return (
        <>
          <Chips items={WEEK_ORDER.map((d) => [d, WEEKDAYS[d]])} selected={days} onToggle={toggle} multiple />
          {days.length >= 2 && (
            <>
              <AppText variant="label">{Q.days.long}</AppText>
              <Chips
                items={WEEK_ORDER.filter((d) => days.includes(d)).map((d) => [d, WEEKDAYS[d]])}
                selected={draft.longDay === undefined ? [] : [draft.longDay]}
                onToggle={(longDay) => set({ longDay })}
              />
            </>
          )}
        </>
      );
    },
  },
  {
    key: 'kept',
    text: Q.kept,
    ready: () => true,
    view: ({ draft, set, baseline }) => {
      const types = [...new Set([...baseline.types, ...(draft.kept ?? [])])];
      if (types.length === 0) return <AppText variant="bodySmall">{Q.kept.none}</AppText>;
      return (
        <View style={styles.list}>
          {types.map((t) => (
            <ChoiceOption key={t} multiple label={exerciseTypeLabel(t)} selected={!!draft.kept?.includes(t)} onPress={() => set({ kept: list(draft.kept, t) })} />
          ))}
        </View>
      );
    },
  },
  {
    key: 'unavailable',
    text: Q.unavailable,
    ready: () => true,
    view: ({ draft, set, today }) => (
      <Chips
        items={(draft.date ? planMondays(today, draft.date) : []).map((m) => [m, shortDay(m)])}
        selected={draft.unavailable ?? []}
        onToggle={(m) => set({ unavailable: list(draft.unavailable, m) })}
        multiple
      />
    ),
  },
  {
    key: 'pain',
    text: Q.pain,
    ready: (d) => !!d.pain,
    view: ({ draft, set }) => <Options options={Object.entries(PAIN_TEXT) as [Pain, string][]} value={draft.pain} onChange={(pain) => set({ pain })} />,
  },
  // Toujours prête : sans accord confirmé, le résumé explique pourquoi il n'y a pas de plan.
  { key: 'medical', text: Q.medical, ready: (d) => d.medicalOk !== undefined, view: (c) => <MedicalAnswer {...c} /> },
  {
    key: 'longest',
    text: Q.longest,
    ready: (d) => d.longestMinutes !== undefined,
    unknown: { longestMinutes: null },
    view: ({ draft, set }) => (
      <SettingsGroup title="">
        <NumberAnswer
          label={Q.longest.label}
          unit="h"
          value={typeof draft.longestMinutes === 'number' ? draft.longestMinutes / 60 : null}
          max={P.walkMaxHours}
          onChange={(h) => set({ longestMinutes: h === undefined ? undefined : h * 60 })}
        />
      </SettingsGroup>
    ),
  },
  {
    key: 'experience',
    text: Q.experience,
    ready: (d) => !!d.altitudeExperience,
    skip: (d) => !isHighAltitude(d.altitudeM),
    view: ({ draft, set }) => (
      <Options
        options={[['never', Q.experience.never], ['once', Q.experience.once], ['several', Q.experience.several]]}
        value={draft.altitudeExperience}
        onChange={(altitudeExperience) => set({ altitudeExperience })}
      />
    ),
  },
  {
    key: 'gear',
    text: Q.gear,
    ready: (d) => d.gear !== undefined,
    skip: (d) => !isHighAltitude(d.altitudeM),
    view: ({ draft, set }) => <Options options={[[true, Q.gear.yes], [false, Q.gear.no]]} value={draft.gear} onChange={(gear) => set({ gear })} />,
  },
  {
    key: 'places',
    text: Q.places,
    ready: (d) => d.climbPlaces !== undefined,
    unknown: { climbPlaces: [] },
    view: ({ draft, set }) => (
      <View style={styles.list}>
        {(Object.entries(PLACE_TEXT) as [ClimbPlace, string][]).map(([p, label]) => (
          <ChoiceOption key={p} multiple label={label} selected={!!draft.climbPlaces?.includes(p)} onPress={() => set({ climbPlaces: list(draft.climbPlaces, p) })} />
        ))}
        <ChoiceOption label={Q.places.none} selected={draft.climbPlaces?.length === 0} onPress={() => set({ climbPlaces: [] })} />
      </View>
    ),
  },
  {
    key: 'relief',
    text: Q.relief,
    ready: (d) => !!d.relief,
    unknown: { relief: 'none' },
    view: ({ draft, set }) => <Options options={Object.entries(RELIEF_TEXT) as [Relief, string][]} value={draft.relief} onChange={(relief) => set({ relief })} />,
  },
  {
    key: 'pack',
    text: Q.pack,
    ready: (d) => d.packKg !== undefined,
    unknown: { packKg: null },
    view: ({ draft, set }) => (
      <SettingsGroup title="">
        <NumberAnswer label={Q.pack.label} unit="kg" value={draft.packKg} max={SETTINGS.activityCorrection.packMaxKg} onChange={(packKg) => set({ packKg })} />
      </SettingsGroup>
    ),
  },
];

export default function QuestionsScreen() {
  const router = useRouter();
  const [data, setData] = useState<{ draft: SummitDraft; baseline: Baseline; today: string } | null>(null);
  /** Question ouverte directement depuis le résumé. */
  const { question: wanted } = useLocalSearchParams<{ question?: string }>();
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const today = dayKey(new Date());
      const [programs, baseline] = await Promise.all([loadPrograms(today), loadBaseline()]);
      const draft = programs.draft ?? {};
      setIndex(Math.max(0, QUESTION_LIST.filter((q) => !q.skip?.(draft)).findIndex((q) => q.key === wanted)));
      setData({ draft, baseline, today });
    })().catch(() => setError(PROGRAM.loadError));
  }, [wanted]);

  const goBack = useCallback(() => {
    if (index === 0) return false;
    setIndex(index - 1);
    return true;
  }, [index]);
  // Bouton retour d'Android : question précédente.
  useFocusEffect(
    useCallback(() => {
      const listener = BackHandler.addEventListener('hardwareBackPress', goBack);
      return () => listener.remove();
    }, [goBack]),
  );

  if (!data) {
    return (
      <Screen bottomInset>
        <BackHeader title={Q.title} onBack={() => router.back()} />
        {error ? <AppText>{error}</AppText> : <ActivityIndicator color={colors.text} />}
      </Screen>
    );
  }

  const { draft, today, baseline } = data;
  const questions = QUESTION_LIST.filter((q) => !q.skip?.(draft));
  const question = questions[Math.min(index, questions.length - 1)];
  const last = index >= questions.length - 1;
  const set = (patch: SummitDraft) => setData((d) => d && { ...d, draft: { ...d.draft, ...patch } });

  async function next(patch: SummitDraft = {}, toSummary = last) {
    const updated = { ...draft, ...patch };
    set(patch);
    setError(null);
    try {
      await saveDraft(updated);
      if (toSummary) router.replace('/programme-resume');
      else setIndex(index + 1);
    } catch {
      setError(Q.saveError);
    }
  }

  return (
    <Screen bottomInset>
      <BackHeader title={Q.title} onBack={() => goBack() || router.back()} />
      <View style={styles.progress}>
        <AppText variant="small">{Q.progress(index, questions.length)}</AppText>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${(100 * (index + 1)) / questions.length}%` }]} />
        </View>
      </View>
      <AppText variant="title" accessibilityRole="header">
        {question.text.q}
      </AppText>
      <AppText variant="bodySmall" style={styles.soft}>
        {question.text.why}
      </AppText>
      <View key={question.key} style={styles.answer}>
        {question.view({ draft, set, today, baseline })}
      </View>
      {error && <RichText variant="bodySmall" text={error} style={{ color: colors.low }} />}
      <PrimaryButton title={last ? Q.finish : Q.next} disabled={!question.ready(draft, today)} onPress={() => next()} />
      {!last && question.ready(draft, today) && completeAnswers(draft) && (
        <SecondaryButton title={Q.finish} onPress={() => next({}, true)} />
      )}
      {question.unknown && <SecondaryButton title={Q.unknown} onPress={() => next(question.unknown)} />}
      <AppText variant="small">{Q.later}</AppText>
    </Screen>
  );
}

/** Mois par pas, jour tapé ; le 1er du mois par défaut. */
function DateAnswer({ draft, set, today }: Context) {
  const D = Q.date;
  const fallback = `${addDays(today, 7 * 26).slice(0, 7)}-01`;
  const date = draft.date ?? fallback;
  // Première ouverture : la date affichée est la réponse par défaut.
  useEffect(() => {
    if (!draft.date) set({ date: fallback });
  }, [draft.date, fallback, set]);
  const [y, m, d] = date.split('-').map(Number);
  const lastDay = (year: number, month: number) => new Date(year, month, 0).getDate();
  const shift = (delta: number) => {
    const target = new Date(y, m - 1 + delta, 1);
    const day = Math.min(d, lastDay(target.getFullYear(), target.getMonth() + 1));
    set({ date: dayKey(new Date(target.getFullYear(), target.getMonth(), day)) });
  };
  return (
    <>
      <SettingsGroup title={fullDate(date)}>
        <SettingRow label={D.month}>
          <TimeStepper label={D.month} text={monthYear(date)} onMinus={() => shift(-1)} onPlus={() => shift(1)} minusLabel={D.earlier} plusLabel={D.later} />
        </SettingRow>
        <SettingRow label={D.day}>
          <NumberField
            live
            label={D.day}
            value={d}
            unit=""
            parse={(t) => parseNumber(t, 1, lastDay(y, m)) ?? 'invalid'}
            format={String}
            onCommit={(v) => v !== null && set({ date: dayKey(new Date(y, m - 1, v)) })}
          />
        </SettingRow>
      </SettingsGroup>
      {!isValidGoalDate(today, date) && <AppText variant="bodySmall">{D.invalid}</AppText>}
    </>
  );
}

/** Seul l'accord est gardé : ni la raison, ni le fait d'avoir répondu « Oui ». */
function MedicalAnswer({ draft, set }: Context) {
  const M = Q.medical;
  const [answer, setAnswer] = useState<boolean>();
  return (
    <>
      <Options
        options={[[false, M.no], [true, M.yes]]}
        value={answer}
        onChange={(yes) => {
          setAnswer(yes);
          set({ medicalOk: !yes });
        }}
      />
      {answer && <ChoiceOption multiple label={M.confirm} selected={!!draft.medicalOk} onPress={() => set({ medicalOk: !draft.medicalOk })} />}
      {answer && !draft.medicalOk && <AppText variant="bodySmall">{M.wait}</AppText>}
      {answer === undefined && draft.medicalOk && <AppText variant="bodySmall">{M.known}</AppText>}
    </>
  );
}

function Chips<T extends string | number>(props: { items: readonly (readonly [T, string])[]; selected: readonly T[]; onToggle: (v: T) => void; multiple?: boolean }) {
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
  soft: { color: colors.textSoft },
  progress: { gap: 8 },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.track },
  fill: { height: 4, borderRadius: 2, backgroundColor: colors.info },
  answer: { gap: 12 },
  list: { gap: 10 },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    color: colors.text,
    fontFamily: fonts.body500,
    fontSize: 16,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: TOUCH, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, justifyContent: 'center' },
  chipOn: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { fontFamily: fonts.body600, fontSize: 13, color: colors.textSoft },
});
