// Onglet Sport (DESIGN.md, « Écrans du lot 3 »).
// Ordre : « Semaine du … au … » + « Ta progression » → carte « Séances à noter » (lot 5d, s'il y en a)
// → carte « Cette semaine » → carte « Force · 1RM estimé »
// → carte « Composition corporelle » → carte suggestion (seulement s'il y a un manque)
// → bouton « Saisir ma séance de musculation ».

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { BodyCompositionCard } from '@/components/BodyCompositionCard';
import { EffortToRateCard } from '@/components/EffortToRateCard';
import { PrimaryButton } from '@/components/Buttons';
import { formatWeekRange } from '@/components/format';
import { Screen } from '@/components/Screen';
import { SportWeekCard } from '@/components/SportWeekCard';
import { StrengthCard } from '@/components/StrengthCard';
import { SuggestionCard } from '@/components/SuggestionCard';
import { colors } from '@/components/theme';
import { useHealthData } from '@/components/useHealthData';
import { loadSessionEfforts } from '@/db/sessionEffort';
import {
  inputsSince,
  loadBodyComposition,
  loadBodyExtras,
  type BodyExtras,
  loadSportInputs,
  loadSportWeek,
  loadSuggestions,
  sportInputsSince,
  type SportWeek,
} from '@/db/sportData';
import { loadStrengthHistory } from '@/db/strength';
import type { BodyComposition } from '@/domain/bodyComposition';
import { dayKey } from '@/domain/dates';
import type { ExerciseSession } from '@/domain/load';
import { sessionsToRate } from '@/domain/sessionEffort';
import { SETTINGS } from '@/domain/settings';
import { strengthProgress, type ExerciseProgress } from '@/domain/strength';
import type { WeeklySuggestions } from '@/domain/suggestions';
import { SPORT_SCREEN } from '@/domain/texts/sport';

const DAY_MS = 24 * 60 * 60 * 1000;

type SportView = {
  week: SportWeek;
  strength: ExerciseProgress[];
  body: BodyComposition;
  extras: BodyExtras | null;
  suggest: WeeklySuggestions;
  toRate: ExerciseSession[];
};

/** Lecture complète de l'onglet : toutes les lectures indépendantes partent en même temps. */
async function loadSportView(now: Date): Promise<SportView> {
  // Lot 5d : séances des 7 derniers jours sans note d'effort.
  const since = now.getTime() - (SETTINGS.evidence.sessionRpeListDays + 1) * DAY_MS;
  // Une seule lecture des séances et de leur FC pour toutes les cartes (16 décembre 2026).
  const [inputs, entries, efforts] = await Promise.all([
    sportInputsSince(now, since).then(loadSportInputs),
    loadStrengthHistory(now),
    loadSessionEfforts(since),
  ]);
  const [week, suggest] = await Promise.all([loadSportWeek(now, inputs), loadSuggestions(now, inputs)]);
  const { sessions } = inputsSince(inputs, since);
  const strength = strengthProgress(entries, dayKey(now));
  const [body, extras] = await Promise.all([loadBodyComposition(strength, now), loadBodyExtras(now).catch(() => null)]);
  const rated = new Set([...efforts.values()].filter((e) => e.rpe !== null).map((e) => e.sessionId));
  return { week, strength, body, extras, suggest, toRate: sessionsToRate(sessions, rated, now.getTime()) };
}

/**
 * Dernier affichage, gardé en mémoire tant que l'app est ouverte : au retour sur l'onglet, il
 * s'affiche tout de suite, puis il est remplacé par la relecture.
 */
let lastView: SportView | null = null;
/** Relecture en cours : un second appel (onglet + fin de synchro) la partage au lieu d'en lancer une autre. */
let reading: Promise<SportView> | null = null;

function readSportView(): Promise<SportView> {
  if (!reading) {
    reading = loadSportView(new Date())
      .then((view) => {
        lastView = view;
        return view;
      })
      .finally(() => {
        reading = null;
      });
  }
  return reading;
}

export default function SportScreen() {
  const router = useRouter();
  const { load, syncing, sync } = useHealthData();
  const [view, setView] = useState<SportView | null>(lastView);
  const [error, setError] = useState(false);

  const refresh = useCallback((fresh = false) => {
    let active = true;
    // Fin de synchro : une relecture déjà commencée a pu partir avant les nouvelles données ; on en relance une après.
    const read = fresh && reading ? reading.catch(() => undefined).then(readSportView) : readSportView();
    read
      .then((v) => {
        if (!active) return;
        setView(v);
        setError(false);
      })
      .catch(() => active && setError(true));
    return () => {
      active = false;
    };
  }, []);
  useFocusEffect(useCallback(() => refresh(), [refresh]));
  // Après une synchro (la charge est recalculée), on relit aussi la semaine. Pas au premier affichage :
  // la relecture de l'arrivée sur l'onglet suffit.
  const firstLoad = useRef(load);
  useEffect(() => {
    if (load === firstLoad.current) return;
    firstLoad.current = load;
    return refresh(true);
  }, [load, refresh]);

  const week = view?.week ?? null;
  return (
    <Screen refreshing={syncing} syncing={syncing} onRefresh={sync}>
      <View>
        <AppText variant="small">{week ? formatWeekRange(week.weekStart, week.weekEnd) : ' '}</AppText>
        <AppText variant="title">Ta progression</AppText>
      </View>
      {error && !view ? (
        <AppText variant="bodySmall">Impossible de lire tes séances. Tire vers le bas pour réessayer.</AppText>
      ) : !view ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.text} />
          <AppText variant="bodySmall" style={{ color: colors.textMuted }}>
            {SPORT_SCREEN.loading}
          </AppText>
        </View>
      ) : (
        <>
          <EffortToRateCard sessions={view.toRate} onOpen={(id) => router.push({ pathname: '/effort', params: { id } })} />
          <SportWeekCard week={view.week} load={load} />
          <StrengthCard progress={view.strength} />
          <BodyCompositionCard data={view.body} extras={view.extras} onWaistSaved={() => refresh(true)} />
          {view.suggest && <SuggestionCard primary={view.suggest.primary} secondary={view.suggest.secondary} />}
        </>
      )}
      <PrimaryButton title="Saisir ma séance de musculation" onPress={() => router.push('/seance')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 24 },
});
