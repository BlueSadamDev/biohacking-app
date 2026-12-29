// Journal du matin (DESIGN.md, « Écrans du lot 5a ») : remplace l'écran Saisie du matin.
// Comportements de la veille (pastilles), puis poids, ressenti et note libre.
// Sélecteur du jour : aujourd'hui et les 7 jours précédents, pour corriger un jour passé.
// Les comportements cochés sont enregistrés pour la veille du jour choisi.
// Lot 5d : « Écran après 21 h » (4 pastilles, choix unique), pré-rempli d'après le téléphone.
// Lot 5e : « Consigne d'hier suivie ? » en haut, si la veille avait une consigne d'expérience ; pré-remplie
// d'après le journal à l'écran (et Suivi macro, le téléphone, la séance). La saisie prime toujours.

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { scheduleMorningNotifications } from '@/background/morningNotification';
import { runExperimentEngine } from '@/background/experimentEngine';
import { captureEveningScreenTime } from '@/background/screenTimeCapture';
import { AppText } from '@/components/AppText';
import { PrimaryButton } from '@/components/Buttons';
import { RatingSelector } from '@/components/Controls';
import { ExperimentQuestion } from '@/components/ExperimentViews';
import { dateFromKey, formatDecimal } from '@/components/format';
import { PainCard, type PainAnswers } from '@/components/PainCard';
import { BehaviorChips, ChoiceChips, DayPicker, journalDayLabel } from '@/components/JournalViews';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { colors, fonts, radius } from '@/components/theme';
import { reloadFromDb } from '@/components/useHealthData';
import { retryOnce } from '@/db/database';
import { recordWriteError } from '@/db/writeErrors';
import { loadBehaviors } from '@/db/behaviors';
import { loadPrefillData, type PrefillData } from '@/db/experimentData';
import { loadExperimentDays, loadExperiments, saveExperimentAnswer } from '@/db/experiments';
import { loadPainEntries, savePainDay } from '@/db/pain';
import { loadPeriods } from '@/db/periods';
import { parseBodyFat } from '@/domain/bodyMeasures';
import { parseWeight } from '@/domain/daily';
import { addDays, dayKey } from '@/domain/dates';
import type { Arm, DayAnswer, Experiment } from '@/domain/experiments';
import { armOn, deduceFromJournal, runningExperiment } from '@/domain/experimentView';
import { behaviorDayOf, editableJournalDates, type Behavior } from '@/domain/journal';
import { activePains, type ActivePain } from '@/domain/pain';
import { SETTINGS } from '@/domain/settings';
import { ERRORS } from '@/domain/texts/common';
import { JOURNAL_EXPERIMENT, type PrefillSource } from '@/domain/texts/experiments';
import { JOURNAL } from '@/domain/texts/journal';
import { loadJournal, saveJournal } from '@/sources/manualEntry';

type Ratings = { energy: number | null; soreness: number | null; mood: number | null };

const FEELINGS: { key: keyof Ratings; label: string; ends: { low: string; high: string }; hint: string }[] = [
  { key: 'energy', ...JOURNAL.feelings.energy },
  { key: 'soreness', ...JOURNAL.feelings.soreness },
  { key: 'mood', ...JOURNAL.feelings.mood },
];

/** Consigne d'expérience de la veille du jour choisi (lot 5e) : expérience, consigne, réponse enregistrée. */
type ExperimentDay = { experiment: Experiment; arm: Arm; day: string; stored: DayAnswer | null; prefill: PrefillData };

async function loadExperimentDay(day: string, today: string): Promise<ExperimentDay | null> {
  const experiment = runningExperiment(await loadExperiments());
  if (!experiment) return null;
  const arm = armOn(experiment, await loadPeriods(), day, today);
  if (arm === null || day >= today) return null;
  const [days, prefill] = await Promise.all([loadExperimentDays(experiment.id), loadPrefillData(experiment, day)]);
  const stored = days.get(day);
  return { experiment, arm, day, stored: stored ? { followed: stored.followed, source: stored.source } : null, prefill };
}

export default function JournalScreen() {
  const router = useRouter();
  const today = dayKey(new Date());
  const [date, setDate] = useState(today);
  const [behaviors, setBehaviors] = useState<Behavior[]>([]);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  /** Lot 5b : « repas tardif » rempli d'après Suivi macro (mention sous les pastilles). */
  const [lateMealPrefilled, setLateMealPrefilled] = useState(false);
  /** Lot 5d : temps d'écran (minutes), pré-rempli d'après le téléphone ou choisi à la main. */
  const [screen, setScreen] = useState<number | null>(null);
  const [screenMeasured, setScreenMeasured] = useState(false);
  const [screenTouched, setScreenTouched] = useState(false);
  const [weight, setWeight] = useState('');
  const [bodyFat, setBodyFat] = useState('');
  const [ratings, setRatings] = useState<Ratings>({ energy: null, soreness: null, mood: null });
  const [note, setNote] = useState('');
  /** Lot 11 : gênes en cours avant le jour choisi, et réponses de ce jour ; null tant que non relues. */
  const [pain, setPain] = useState<{ date: string; carried: ActivePain[]; answers: PainAnswers } | null>(null);
  /** Lot 5e : consigne de la veille, et réponse choisie à la main (null : pas touchée). */
  const [experimentDay, setExperimentDay] = useState<ExperimentDay | null>(null);
  const [manualAnswer, setManualAnswer] = useState<{ value: boolean | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Formulaire affiché seulement une fois le journal et la liste relus : un appui n'est jamais écrasé. */
  const [journalLoaded, setJournalLoaded] = useState(false);
  const [behaviorsLoaded, setBehaviorsLoaded] = useState(false);
  /** Temps d'écran choisi à la main : la mesure du téléphone, arrivée après, ne le remplace pas. */
  const screenTouchedRef = useRef(false);

  // Liste des comportements : relue au retour de « Gérer la liste ».
  useFocusEffect(
    useCallback(() => {
      loadBehaviors()
        .then(setBehaviors)
        .catch(() => setBehaviors([]))
        .finally(() => setBehaviorsLoaded(true));
    }, []),
  );

  // Journal du jour choisi : on reprend ce qui est déjà enregistré pour le corriger.
  useEffect(() => {
    let active = true;
    screenTouchedRef.current = false;
    loadJournal(date)
      .then((j) => {
        if (!active) return;
        setWeight(j.weightKg !== null ? formatDecimal(j.weightKg) : '');
        setBodyFat(j.bodyFatPct !== null ? formatDecimal(j.bodyFatPct) : '');
        setRatings({ energy: j.energy, soreness: j.soreness, mood: j.mood });
        setNote(j.note);
        setChecked(j.checked);
        setSaved(j.saved);
        setLateMealPrefilled(j.lateMealPrefilled);
        setScreen(j.screen?.minutes ?? null);
        setScreenMeasured(j.screen?.measured ?? false);
        setScreenTouched(false);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setJournalLoaded(true);
      });
    loadPainEntries(date)
      .then((entries) => {
        if (!active) return;
        setPain({
          date,
          carried: activePains(entries.filter((e) => e.day < date), date),
          answers: Object.fromEntries(entries.filter((e) => e.day === date).map((e) => [e.zone, e.level])),
        });
      })
      .catch(() => undefined);
    // Lot 5d : mesure du temps d'écran des derniers soirs, en parallèle ; le formulaire ne l'attend pas.
    captureEveningScreenTime()
      .catch(() => undefined)
      .then(() => loadJournal(date))
      .then((j) => {
        if (!active || screenTouchedRef.current) return;
        setScreen(j.screen?.minutes ?? null);
        setScreenMeasured(j.screen?.measured ?? false);
      })
      .catch(() => undefined);
    loadExperimentDay(behaviorDayOf(date), today)
      .catch(() => null)
      .then((d) => {
        if (!active) return;
        setExperimentDay(d);
        setManualAnswer(null);
      });
    return () => {
      active = false;
    };
  }, [date, today]);

  const touched = () => setSaved(false);
  const edit = <T,>(setter: (v: T) => void) => (v: T) => {
    touched();
    setter(v);
  };

  const toggle = (id: string) => {
    touched();
    setChecked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  async function save() {
    const kg = parseWeight(weight);
    if (kg === 'invalid') {
      setError(JOURNAL.weightInvalid(SETTINGS.entry.weightMinKg, SETTINGS.entry.weightMaxKg));
      return;
    }
    const fat = parseBodyFat(bodyFat);
    if (fat === 'invalid') {
      setError(JOURNAL.fatInvalid(SETTINGS.bodyMeasures.fatMinPct, SETTINGS.bodyMeasures.fatMaxPct));
      return;
    }
    setError(null);
    setSaving(true);
    // Écritures du journal ; toutes remplacent la ligne du jour, on peut donc les relancer sans doublon.
    const write = async () => {
      const visible = behaviors.filter((b) => b.visible);
      await saveJournal({ date, weightKg: kg, bodyFatPct: fat, ...ratings, note }, visible, checked, screenTouched ? screen : undefined);
      // Lot 11 : seulement si les gênes du jour ont été relues (sinon on effacerait une saisie).
      if (pain && pain.date === date) await savePainDay(date, pain.answers, Date.now());
      // Réponse effacée à la main : enregistrée vide (le jour compte alors comme « pas de réponse »).
      if (experimentDay && (answer.value !== null || answer.manual)) {
        await saveExperimentAnswer(experimentDay.experiment.id, experimentDay.day, experimentDay.arm, answer.value, answer.manual ? 'manual' : 'deduced');
      }
    };
    try {
      // Un échec passager (base occupée…) : un seul nouvel essai, un peu plus tard.
      await retryOnce(write, SETTINGS.database.saveRetryDelayMs);
    } catch (e) {
      // Le bouton redevient « Enregistrer » : il ne dit jamais « Enregistré » après un échec.
      setSaved(false);
      setError(ERRORS.save);
      setSaving(false);
      recordWriteError('journal', e).catch(() => undefined);
      return;
    }
    // Lot 5e : la réponse du dernier jour peut terminer l'expérience.
    if (experimentDay) await runExperimentEngine().catch(() => undefined);
    await reloadFromDb();
    setSaved(true);
    setSaving(false);
    // Le rappel « Pense à ton journal » disparaît de la notification du matin.
    scheduleMorningNotifications().catch(() => undefined);
    // Journal enregistré : retour à l'accueil.
    router.dismissTo('/');
  }

  const visible = behaviors.filter((b) => b.visible);
  const yesterday = addDays(today, -1);

  // Lot 5e : réponse affichée. La saisie à la main (maintenant ou enregistrée) prime ; sinon, déduite du journal
  // tel qu'il est à l'écran.
  const answer = ((): { value: boolean | null; manual: boolean; source: PrefillSource } => {
    if (!experimentDay) return { value: null, manual: false, source: null };
    if (manualAnswer) return { value: manualAnswer.value, manual: true, source: null };
    const { stored } = experimentDay;
    if (stored?.source === 'manual' && stored.followed !== null) return { value: stored.followed, manual: true, source: null };
    const { experiment, arm, day, prefill } = experimentDay;
    const value = deduceFromJournal(experiment.kind, experiment.hour, arm, day, prefill, {
      checked,
      visible: new Set(visible.map((b) => b.id)),
      screenMinutes: screen,
    });
    return { value, manual: false, source: value === null ? null : prefillSource(experiment.kind) };
  })();

  function prefillSource(kind: Experiment['kind']): PrefillSource {
    switch (kind) {
      case 'caffeine':
      case 'alcohol': {
        const b = visible.find((x) => x.id === kind);
        return b ? { kind: 'behavior', name: b.name, checked: checked.has(kind) } : null;
      }
      case 'late-meal': {
        const b = visible.find((x) => x.id === SETTINGS.journal.lateMealBehaviorId);
        if (lateMealPrefilled) return { kind: 'meals' };
        return b ? { kind: 'behavior', name: b.name, checked: checked.has(b.id) } : null;
      }
      case 'screen':
        return screenMeasured ? { kind: 'phone' } : { kind: 'journal-screen' };
      case 'late-session':
        return { kind: 'session' };
    }
  }
  const eve = behaviorDayOf(date);
  const eveLabel =
    date === today
      ? JOURNAL.eveToday
      : JOURNAL.eveOther(dateFromKey(eve).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }));

  return (
    <Screen bottomInset>
      <BackHeader title={JOURNAL.title} onBack={() => router.back()} />
      <AppText variant="bodySmall" style={styles.muted}>
        {JOURNAL.subtitle}
      </AppText>

      <DayPicker
        dates={editableJournalDates(today)}
        value={date}
        label={(d) => journalDayLabel(d, today, yesterday)}
        onChange={(d) => {
          // Autre jour : formulaire masqué jusqu'à la relecture de ce jour.
          if (d !== date) setJournalLoaded(false);
          setDate(d);
        }}
      />

      {!journalLoaded || !behaviorsLoaded ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.text} />
          <AppText variant="bodySmall" style={styles.muted}>
            {JOURNAL.loading}
          </AppText>
        </View>
      ) : (
        <>
        {experimentDay && (
          <ExperimentQuestion
            kind={experimentDay.experiment.kind}
            hour={experimentDay.experiment.hour}
            arm={experimentDay.arm}
            title={
              date === today
                ? JOURNAL_EXPERIMENT.question
                : JOURNAL_EXPERIMENT.questionOn(dateFromKey(eve).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }))
            }
            value={answer.value}
            source={answer.source}
            onChange={(v) => {
              touched();
              setManualAnswer({ value: v });
            }}
          />
        )}

        <View style={styles.field}>
          <View style={styles.rowBetween}>
            <AppText style={styles.question}>{eveLabel}</AppText>
            <Pressable accessibilityRole="link" hitSlop={10} onPress={() => router.push('/comportements')}>
              <AppText style={styles.link}>{JOURNAL.manageList}</AppText>
            </Pressable>
          </View>
          {visible.length > 0 ? (
            <BehaviorChips items={visible} checked={checked} onToggle={toggle} />
          ) : (
            <AppText variant="bodySmall" style={styles.muted}>
              {JOURNAL.noBehavior}
            </AppText>
          )}
          <AppText variant="small">{JOURNAL.nothingChecked}</AppText>
          {lateMealPrefilled && visible.some((b) => b.id === SETTINGS.journal.lateMealBehaviorId) ? (
            <AppText variant="small">{JOURNAL.lateMealPrefilled}</AppText>
          ) : null}
        </View>

        <View style={styles.field}>
          <AppText style={styles.question}>{JOURNAL.screenQuestion}</AppText>
          <ChoiceChips
            label={JOURNAL.screenQuestion}
            items={SETTINGS.evidence.screenTime.choices.map((value, i) => ({ value, name: JOURNAL.screenChoices[i] }))}
            value={screen}
            onChange={(v) => {
              touched();
              setScreen(v);
              setScreenTouched(true);
              screenTouchedRef.current = true;
              setScreenMeasured(false);
            }}
          />
          <AppText variant="small">{screenMeasured ? JOURNAL.screenMeasured : JOURNAL.screenHelp}</AppText>
        </View>

        <View style={styles.field}>
          <AppText variant="label">{JOURNAL.weighingTitle}</AppText>
          <View style={styles.pair}>
            <View style={styles.pairItem}>
              <AppText variant="small">{JOURNAL.weightLabel}</AppText>
              <TextInput
                value={weight}
                onChangeText={edit(setWeight)}
                keyboardType="decimal-pad"
                placeholder={JOURNAL.weightPlaceholder}
                placeholderTextColor={colors.textMuted}
                style={[styles.input, styles.pairInput]}
                accessibilityLabel={JOURNAL.weightA11y}
              />
            </View>
            <View style={styles.pairItem}>
              <AppText variant="small">{JOURNAL.fatLabel}</AppText>
              <TextInput
                value={bodyFat}
                onChangeText={edit(setBodyFat)}
                keyboardType="decimal-pad"
                placeholder={JOURNAL.fatPlaceholder}
                placeholderTextColor={colors.textMuted}
                style={[styles.input, styles.pairInput]}
                accessibilityLabel={JOURNAL.fatA11y}
              />
            </View>
          </View>
          <RichText variant="bodySmall" text={JOURNAL.weightHelp} style={{ color: colors.textSoft }} />
          <AppText variant="small">{JOURNAL.fatHelp}</AppText>
        </View>

        {FEELINGS.map((f) => (
          <View key={f.key} style={styles.field}>
            <AppText variant="label">{f.label}</AppText>
            <RatingSelector
              label={f.label}
              value={ratings[f.key]}
              ends={f.ends}
              onChange={edit((v: number | null) => setRatings((r) => ({ ...r, [f.key]: v })))}
            />
            {f.hint ? <AppText variant="small">{f.hint}</AppText> : null}
          </View>
        ))}

        {pain && pain.date === date && (
          <PainCard
            carried={pain.carried}
            answers={pain.answers}
            onChange={edit((answers: PainAnswers) => setPain({ ...pain, answers }))}
          />
        )}

        <View style={styles.field}>
          <AppText variant="label">{JOURNAL.noteLabel}</AppText>
          <TextInput
            value={note}
            onChangeText={edit(setNote)}
            multiline
            placeholder={JOURNAL.notePlaceholder}
            placeholderTextColor={colors.textMuted}
            style={[styles.input, styles.note]}
            accessibilityLabel={JOURNAL.noteA11y}
          />
        </View>

        {error && <RichText variant="bodySmall" text={error} style={{ color: colors.low }} />}

        <PrimaryButton
          title={saved ? JOURNAL.saved : JOURNAL.save}
          done={saved}
          disabled={saved}
          busy={saving}
          onPress={save}
        />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 24 },
  muted: { color: colors.textMuted },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  question: { fontFamily: fonts.body600, fontSize: 16, color: colors.text, flex: 1 },
  link: { fontFamily: fonts.body600, fontSize: 13, color: colors.infoText },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    paddingHorizontal: 14,
    color: colors.text,
    fontFamily: fonts.body400,
    fontSize: 16,
    backgroundColor: colors.surface,
  },
  pair: { flexDirection: 'row', gap: 12 },
  pairItem: { flex: 1, gap: 6 },
  pairInput: { minHeight: 48, fontFamily: fonts.display600, fontSize: 18 },
  note: { minHeight: 88, paddingTop: 12, textAlignVertical: 'top' },
});
