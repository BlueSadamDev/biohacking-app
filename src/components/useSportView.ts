// Données de l'onglet Sport et de ses écrans de détail (semaine, force, masse grasse, tour de taille, idée) : une
// seule lecture, partagée. Ouvrir un détail affiche donc tout de suite ce que l'onglet vient de lire.

import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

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
import type { CorrectedSession } from '@/domain/activityCorrection';
import type { BodyComposition } from '@/domain/bodyComposition';
import { dayKey } from '@/domain/dates';
import type { ExerciseSession } from '@/domain/load';
import { sessionsToRate } from '@/domain/sessionEffort';
import { SETTINGS } from '@/domain/settings';
import { strengthProgress, type ExerciseProgress } from '@/domain/strength';
import type { WeeklySuggestions } from '@/domain/suggestions';

import { useHealthData } from './useHealthData';

const DAY_MS = 24 * 60 * 60 * 1000;

export type SportView = {
  week: SportWeek;
  strength: ExerciseProgress[];
  body: BodyComposition;
  extras: BodyExtras | null;
  suggest: WeeklySuggestions;
  toRate: ExerciseSession[];
  /** Activités des derniers jours, la plus récente d'abord (« Ta semaine »). */
  recent: CorrectedSession[];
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
  const from = now.getTime() - SETTINGS.activityCorrection.listDays * DAY_MS;
  const recent = sessions.filter((s) => s.end >= from).sort((a, b) => b.start - a.start);
  return { week, strength, body, extras, suggest, toRate: sessionsToRate(sessions, rated, now.getTime()), recent };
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

export function useSportView() {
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

  return { view, error, load, syncing, sync, refresh };
}
