// Questionnaire « Sommet », « Course » ou « Force » (lot 7, étapes 3 et 6 ; DESIGN.md, « Écrans du lot 7 ») : une question par écran, avec ce à quoi
// sert la réponse. Chaque « Suivant » garde les réponses : on peut quitter et reprendre.

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { PrimaryButton, SecondaryButton } from '@/components/Buttons';
import { ChoiceOption } from '@/components/ChoiceOption';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { NumberField, SettingRow, SettingsGroup, TimeStepper } from '@/components/SettingsControls';
import { colors, fonts, radius } from '@/components/theme';
import { Chips, toggled, WeekPicker } from '@/components/WeekPicker';
import { loadPrograms, saveDraft } from '@/db/program';
import { loadBaseline } from '@/db/programData';
import { addDays, dayKey } from '@/domain/dates';
import { exerciseTypeLabel } from '@/domain/exerciseTypes';
import { parseNumber } from '@/domain/profile';
import {
  completeAnswers,
  goalOf,
  isHighAltitude,
  isValidGoalDate,
  planMondays,
  type Baseline,
  type ClimbPlace,
  type Goal,
  type Pain,
  type ProgramDraft,
  type RaceAnswers,
  type RaceDistance,
  type Relief,
  type StrengthAnswers,
} from '@/domain/program';
import { SETTINGS } from '@/domain/settings';
import { EXERCISE_LABEL, EXERCISES, type Exercise } from '@/domain/strength';
import { frenchNumber } from '@/domain/texts/common';
import { AIM_TEXT, DISTANCE_TEXT, EQUIPMENT_TEXT, EXPERIENCE_TEXT, fullDate, GOAL_TEXT, monthYear, PAIN_TEXT, PLACE_TEXT, PROGRAM, QUESTIONS, RELIEF_TEXT, shortDay } from '@/domain/texts/program';

const Q = QUESTIONS;
const P = SETTINGS.program;

type Context = { draft: ProgramDraft; set: (patch: ProgramDraft) => void; today: string; baseline: Baseline };
type Question = {
  key: string;
  /** Objectifs concernés ; absent : tous. */
  goals?: readonly Goal[];
  text: { q: string; why: string };
  /** « Suivant » n'est actif qu'avec une réponse. */
  ready: (d: ProgramDraft, today: string) => boolean;
  /** Valeur prudente de « Je ne sais pas » ; absente : la question demande une réponse. */
  unknown?: ProgramDraft;
  /** Question sans effet pour cet objectif : sautée. */
  skip?: (d: ProgramDraft) => boolean;
  view: (props: Context) => React.ReactNode;
};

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

function NumberAnswer(props: { label: string; unit: string; value: number | null | undefined; max: number; decimals?: number; onChange: (v: number | undefined) => void }) {
  return (
    <SettingRow label={props.label}>
      <NumberField
        live
        label={props.label}
        value={props.value ?? null}
        unit={props.unit}
        parse={(t) => parseNumber(t, 0, props.max, props.decimals)}
        format={frenchNumber}
        onCommit={(v) => props.onChange(v ?? undefined)}
      />
    </SettingRow>
  );
}

function NameAnswer({ draft, set, placeholder }: Context & { placeholder: string }) {
  return (
    <TextInput
      value={draft.name ?? ''}
      onChangeText={(name) => set({ name })}
      maxLength={P.nameMax}
      placeholder={placeholder}
      placeholderTextColor={colors.textMuted}
      accessibilityLabel={placeholder}
      style={styles.input}
    />
  );
}

/** Nombre choisi par pas de un. */
function CountAnswer(props: { label: string; value: number; min: number; max: number; text?: (n: number) => string; onChange: (n: number) => void }) {
  const change = (delta: number) => props.onChange(Math.min(props.max, Math.max(props.min, props.value + delta)));
  return (
    <SettingRow label={props.label}>
      <TimeStepper label={props.label} text={props.text?.(props.value) ?? String(props.value)} onMinus={() => change(-1)} onPlus={() => change(1)} minusLabel="moins" plusLabel="plus" />
    </SettingRow>
  );
}

const between = (n: number | undefined, unknown: number, min: number, max: number) => Math.min(max, Math.max(min, n || unknown));
/** Ce qu'Aube connaît déjà pour cet objectif, sans remplacer une réponse donnée. */
function prefill(goal: Goal, draft: ProgramDraft, b: Baseline): ProgramDraft {
  if (goal === 'race') {
    return {
      goal,
      runs: draft.runs ?? between(b.runsPerWeek, P.race.runsUnknown, P.race.runsMin, P.race.runsMax),
      longestRunMinutes: draft.longestRunMinutes ?? (b.longestRecentRun ? Math.round(b.longestRecentRun) : undefined),
    };
  }
  if (goal === 'strength') return { goal, sessions: draft.sessions ?? between(b.strengthPerWeek, P.strength.sessionsUnknown, P.strength.sessionsMin, P.strength.sessionsMax) };
  return { goal };
}
const goalIs = (d: ProgramDraft, goal: Goal) => goalOf(d) === goal;
const knownOneRm = (b: Baseline, e: Exercise) => (b.oneRm?.[e] ? Math.round(b.oneRm[e] * 2) / 2 : undefined);

const QUESTION_LIST: Question[] = [
  {
    key: 'goal',
    text: Q.goal,
    ready: (d) => !!d.goal,
    view: ({ draft, set, baseline }) => (
      <Options options={Object.entries(GOAL_TEXT) as [Goal, string][]} value={draft.goal} onChange={(goal) => set(prefill(goal, draft, baseline))} />
    ),
  },
  { key: 'name', goals: ['summit'], text: Q.name, ready: (d) => !!d.name?.trim(), view: (c) => <NameAnswer {...c} placeholder={Q.name.placeholder} /> },
  { key: 'raceName', goals: ['race'], text: Q.raceName, ready: (d) => !!d.name?.trim(), view: (c) => <NameAnswer {...c} placeholder={Q.raceName.placeholder} /> },
  {
    key: 'exercise',
    goals: ['strength'],
    text: Q.exercise,
    ready: (d) => !!d.exercise,
    view: ({ draft, set, baseline }) => (
      <Options
        options={EXERCISES.map((e) => [e, EXERCISE_LABEL[e]] as const)}
        value={draft.exercise}
        onChange={(exercise) => exercise !== draft.exercise && set({ exercise, currentKg: knownOneRm(baseline, exercise), targetKg: undefined })}
      />
    ),
  },
  {
    key: 'loads',
    goals: ['strength'],
    text: Q.loads,
    ready: (d) => !!d.currentKg && !!d.targetKg && d.targetKg > d.currentKg,
    view: ({ draft, set, baseline }) => (
      <>
        <SettingsGroup title="" footer={draft.exercise && knownOneRm(baseline, draft.exercise) ? Q.loads.known : undefined}>
          <NumberAnswer label={Q.loads.current} unit="kg" decimals={1} value={draft.currentKg} max={P.strength.maxKg} onChange={(currentKg) => set({ currentKg })} />
          <NumberAnswer label={Q.loads.target} unit="kg" decimals={1} value={draft.targetKg} max={P.strength.maxKg} onChange={(targetKg) => set({ targetKg })} />
        </SettingsGroup>
        {!!draft.currentKg && !!draft.targetKg && draft.targetKg <= draft.currentKg && <AppText variant="bodySmall">{Q.loads.higher}</AppText>}
      </>
    ),
  },
  {
    key: 'distance',
    goals: ['race'],
    text: Q.distance,
    ready: (d) => !!d.distance && (d.distance !== 'trail' || (!!d.trailKm && d.trailClimbM !== undefined)),
    view: ({ draft, set }) => (
      <>
        <Options options={Object.entries(DISTANCE_TEXT) as [RaceDistance, string][]} value={draft.distance} onChange={(distance) => set({ distance })} />
        {draft.distance === 'trail' && (
          <SettingsGroup title="">
            <NumberAnswer label={Q.distance.km} unit="km" value={draft.trailKm} max={P.race.trailMaxKm} onChange={(trailKm) => set({ trailKm })} />
            <NumberAnswer label={Q.distance.climb} unit="m" value={draft.trailClimbM} max={P.race.trailMaxClimbM} onChange={(trailClimbM) => set({ trailClimbM })} />
          </SettingsGroup>
        )}
      </>
    ),
  },
  { key: 'date', text: Q.date, ready: (d, today) => !!d.date && isValidGoalDate(today, d.date), view: (c) => <DateAnswer {...c} /> },
  { key: 'aim', goals: ['race'], text: Q.aim, ready: (d) => !!d.aim && !(d.aim === 'time' && (d.distance === 'trail' || !d.targetMinutes)), view: (c) => <AimAnswer {...c} /> },
  {
    key: 'runs',
    goals: ['race'],
    text: Q.runs,
    ready: (d) => !!d.runs,
    view: ({ draft, set }) => (
      <SettingsGroup title="">
        <CountAnswer label={Q.runs.label} value={draft.runs ?? P.race.runsUnknown} min={P.race.runsMin} max={P.race.runsMax} onChange={(runs) => set({ runs })} />
      </SettingsGroup>
    ),
  },
  {
    key: 'longestRun',
    goals: ['race'],
    text: Q.longestRun,
    ready: (d) => d.longestRunMinutes !== undefined,
    unknown: { longestRunMinutes: null },
    view: ({ draft, set }) => (
      <SettingsGroup title="">
        <NumberAnswer label={Q.longestRun.label} unit="min" value={draft.longestRunMinutes} max={P.walkMaxHours * 60} onChange={(longestRunMinutes) => set({ longestRunMinutes })} />
      </SettingsGroup>
    ),
  },
  {
    key: 'alreadyDone',
    goals: ['race'],
    text: Q.alreadyDone,
    ready: (d) => d.alreadyDone !== undefined,
    view: ({ draft, set }) => (
      <Options options={[[true, Q.alreadyDone.yes], [false, Q.alreadyDone.no]]} value={draft.alreadyDone} onChange={(alreadyDone) => set({ alreadyDone })} />
    ),
  },
  {
    key: 'experience2',
    goals: ['strength'],
    text: Q.experience2,
    ready: (d) => !!d.experience,
    view: ({ draft, set }) => (
      <Options options={Object.entries(EXPERIENCE_TEXT) as [StrengthAnswers['experience'], string][]} value={draft.experience} onChange={(experience) => set({ experience })} />
    ),
  },
  {
    key: 'sessions',
    goals: ['strength'],
    text: Q.sessions,
    ready: (d) => !!d.sessions,
    view: ({ draft, set }) => (
      <SettingsGroup title="">
        <CountAnswer label={Q.sessions.label} value={draft.sessions ?? P.strength.sessionsUnknown} min={P.strength.sessionsMin} max={P.strength.sessionsMax} onChange={(sessions) => set({ sessions })} />
      </SettingsGroup>
    ),
  },
  {
    key: 'equipment',
    goals: ['strength'],
    text: Q.equipment,
    ready: (d) => !!d.equipment,
    view: ({ draft, set }) => (
      <Options options={Object.entries(EQUIPMENT_TEXT) as [StrengthAnswers['equipment'], string][]} value={draft.equipment} onChange={(equipment) => set({ equipment })} />
    ),
  },
  {
    key: 'altitude',
    goals: ['summit'],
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
    goals: ['summit'],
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
    goals: ['summit'],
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
      return (
        <SettingsGroup title="" footer={baseline.weeklyMinutes === null ? undefined : Q.hours.known}>
          <CountAnswer label={Q.hours.label} value={draft.hours ?? P.hoursUnknown} min={P.hoursMin} max={P.hoursMax} text={Q.hours.value} onChange={(hours) => set({ hours })} />
        </SettingsGroup>
      );
    },
  },
  {
    key: 'days',
    text: Q.days,
    ready: (d) => (d.weekdays?.length ?? 0) >= 2 && (goalIs(d, 'strength') || d.longDay !== undefined),
    view: ({ draft, set }) => (
      <WeekPicker value={{ weekdays: draft.weekdays ?? [], longDay: draft.longDay, weekendEndurance: !!draft.weekendEndurance }} onChange={set} long={!goalIs(draft, 'strength')} />
    ),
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
            <ChoiceOption key={t} multiple label={exerciseTypeLabel(t)} selected={!!draft.kept?.includes(t)} onPress={() => set({ kept: toggled(draft.kept, t) })} />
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
        onToggle={(m) => set({ unavailable: toggled(draft.unavailable, m) })}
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
    goals: ['summit'],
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
    goals: ['summit'],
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
    goals: ['summit'],
    text: Q.gear,
    ready: (d) => d.gear !== undefined,
    skip: (d) => !isHighAltitude(d.altitudeM),
    view: ({ draft, set }) => <Options options={[[true, Q.gear.yes], [false, Q.gear.no]]} value={draft.gear} onChange={(gear) => set({ gear })} />,
  },
  {
    key: 'places',
    goals: ['summit'],
    text: Q.places,
    ready: (d) => d.climbPlaces !== undefined,
    unknown: { climbPlaces: [] },
    view: ({ draft, set }) => (
      <View style={styles.list}>
        {(Object.entries(PLACE_TEXT) as [ClimbPlace, string][]).map(([p, label]) => (
          <ChoiceOption key={p} multiple label={label} selected={!!draft.climbPlaces?.includes(p)} onPress={() => set({ climbPlaces: toggled(draft.climbPlaces, p) })} />
        ))}
        <ChoiceOption label={Q.places.none} selected={draft.climbPlaces?.length === 0} onPress={() => set({ climbPlaces: [] })} />
      </View>
    ),
  },
  {
    key: 'relief',
    goals: ['summit'],
    text: Q.relief,
    ready: (d) => !!d.relief,
    unknown: { relief: 'none' },
    view: ({ draft, set }) => <Options options={Object.entries(RELIEF_TEXT) as [Relief, string][]} value={draft.relief} onChange={(relief) => set({ relief })} />,
  },
  {
    key: 'pack',
    goals: ['summit'],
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

const questionsFor = (d: ProgramDraft) => QUESTION_LIST.filter((q) => (!q.goals || q.goals.includes(goalOf(d))) && !q.skip?.(d));

export default function QuestionsScreen() {
  const router = useRouter();
  const [data, setData] = useState<{ draft: ProgramDraft; baseline: Baseline; today: string } | null>(null);
  /** Question ouverte directement depuis le résumé. */
  const { question: wanted } = useLocalSearchParams<{ question?: string }>();
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const today = dayKey(new Date());
      const [programs, baseline] = await Promise.all([loadPrograms(today), loadBaseline()]);
      const draft = programs.draft ?? {};
      setIndex(Math.max(0, questionsFor(draft).findIndex((q) => q.key === wanted)));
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
  const questions = questionsFor(draft);
  const question = questions[Math.min(index, questions.length - 1)];
  const last = index >= questions.length - 1;
  const set = (patch: ProgramDraft) => setData((d) => d && { ...d, draft: { ...d.draft, ...patch } });

  async function next(patch: ProgramDraft = {}, toSummary = last) {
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

/** But de la course ; un temps visé seulement sur une distance plate. */
function AimAnswer({ draft, set }: Context) {
  const A = Q.aim;
  const minutes = draft.targetMinutes;
  const [h, setH] = useState(minutes === undefined ? undefined : Math.floor(minutes / 60));
  const [m, setM] = useState(minutes === undefined ? undefined : minutes % 60);
  const update = (hours: number | undefined, mins: number | undefined) => {
    setH(hours);
    setM(mins);
    const total = (hours ?? 0) * 60 + (mins ?? 0);
    set({ targetMinutes: total > 0 ? total : undefined });
  };
  const options = (Object.entries(AIM_TEXT) as [RaceAnswers['aim'], string][]).filter(([k]) => k !== 'time' || draft.distance !== 'trail');
  return (
    <>
      <Options options={options} value={draft.aim} onChange={(aim) => set({ aim })} />
      {draft.aim === 'time' && draft.distance !== 'trail' && (
        <SettingsGroup title="" footer={A.note}>
          <NumberAnswer label={A.hours} unit="h" value={h} max={9} onChange={(v) => update(v, m)} />
          <NumberAnswer label={A.minutes} unit="min" value={m} max={59} onChange={(v) => update(h, v)} />
        </SettingsGroup>
      )}
    </>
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
});
