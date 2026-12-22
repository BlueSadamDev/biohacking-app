// Lignes de l'onglet Sport (refonte, étape 3 ; DESIGN.md, « Refonte des écrans ») : une ligne par mesure, texte nu.
// L'explication et les courbes sont dans l'écran ouvert.

import type { BodyComposition } from '../bodyComposition';
import type { FatTrend, WaistTrend } from '../bodyMeasures';
import type { LoadSummary } from '../load';
import { EXERCISE_LABEL, type ExerciseProgress, type StrengthTrend } from '../strength';
import type { WeeklySuggestions } from '../suggestions';
import { weightDirection } from '../trends';
import type { WeekActivity } from '../zones';
import { BODY_MEASURES, fatNotEnough, shortDate } from './bodyMeasures';
import { frenchNumber } from './common';
import type { HomeRow } from './home';
import { capitalize } from './journal';
import { plainText } from './markup';
import { SPORT } from './sport';
import { LOAD, loadSentence } from './today';
import { DIRECTION_LABEL } from './trends';

export const SPORT_ROWS = {
  title: 'Sport',
  sessions: 'Séances',
  zone2: 'Zone 2',
  strength: 'Force',
  strengthNote: 'Force estimée (1RM)',
  body: 'Corps',
  measure: 'Mesurer',
  noWeighing: 'Pas de pesée récente',
  idea: 'Idée de la semaine',
  /** Écrans de détail. */
  weekTitle: 'Ta semaine',
  noIdea: 'Pas d’idée cette semaine : il ne manque rien à ton entraînement.',
  readError: 'Impossible de lire tes données. Reviens en arrière et réessaie.',
  strengthHelp: 'Ta meilleure 1RM des 6 dernières semaines, estimée d’après tes meilleures séries.',
  strengthChart: 'Meilleure 1RM de chaque semaine',
  strengthEmpty: 'Saisis ta meilleure série après chaque séance pour suivre ta force.',
  firstWeek: 'Il y a 12 semaines',
  thisWeek: 'Cette semaine',
  curve: 'Poids lissé, 8 semaines',
  curveTarget: '- - Cible',
} as const;

export const STRENGTH_TREND: Record<StrengthTrend, string> = {
  rising: 'En hausse',
  stagnant: 'Stable depuis 6 semaines',
  steady: 'Stable',
  falling: 'En baisse',
  insufficient: 'Pas encore assez de séances',
};

/** Charge en une phrase, sans conseil : le conseil du jour est à l'accueil, et lui seul tient compte de la nuit. */
export function loadLine(load: LoadSummary | null): string | null {
  switch (load?.state) {
    case 'ok':
      return plainText(loadSentence(load.status === 'high' ? 'rising' : load.status, load.ratio));
    case 'calibrating':
      return `Charge en calibration : ${load.days} / ${load.required} jours.`;
    case 'profile-missing':
      return SPORT.loadProfileMissing;
    case 'no-load':
      return SPORT.loadNoSession;
    case 'unreliable':
      return plainText(LOAD.unreliable(load.unmeasured, load.total));
    default:
      return null;
  }
}

/** Minutes de zone 2 de la semaine ; null si elles ne sont pas mesurables (FC max inconnue, aucune séance avec FC). */
export function zone2Shown(week: Pick<WeekActivity, 'zone2Minutes' | 'sessions' | 'sessionsWithoutHr'>): number | null {
  if (week.zone2Minutes === null) return null;
  if (week.zone2Minutes === 0 && week.sessions > 0 && week.sessions === week.sessionsWithoutHr) return null;
  return Math.round(week.zone2Minutes);
}

export function strengthRow(p: ExerciseProgress): HomeRow {
  return {
    title: EXERCISE_LABEL[p.exercise],
    detail: STRENGTH_TREND[p.trend],
    value: p.current === null ? '—' : `${Math.round(p.current)} kg`,
  };
}

export function weightRow(b: Pick<BodyComposition, 'average7d' | 'trend'>): HomeRow {
  const title = BODY_MEASURES.weightTitle;
  if (b.average7d === null) return { title, detail: SPORT_ROWS.noWeighing };
  const direction = weightDirection(b.trend);
  return { title, detail: direction ? DIRECTION_LABEL[direction] : undefined, value: `${b.average7d.toFixed(1).replace('.', ',')} kg` };
}

/** Masse grasse : toujours signalée comme une estimation. */
export function fatRow(t: FatTrend): HomeRow {
  const title = BODY_MEASURES.fatTitle;
  if (t.state !== 'ok') return { title, detail: fatNotEnough(t.count, t.required) };
  const estimate = capitalize(BODY_MEASURES.fatEstimate);
  return {
    title,
    detail: t.direction ? `${estimate} · ${DIRECTION_LABEL[t.direction].toLowerCase()}` : estimate,
    value: `environ ${Math.round(t.average)} %`,
  };
}

export function waistRow(w: WaistTrend): HomeRow {
  const title = BODY_MEASURES.waistTitle;
  if (!w.last) return { title, value: SPORT_ROWS.measure };
  return { title, detail: shortDate(w.last.date), value: `${frenchNumber(Math.round(w.last.value * 10) / 10)} cm` };
}

export function ideaRow(s: WeeklySuggestions): HomeRow | null {
  return s ? { title: SPORT_ROWS.idea, detail: s.primary.activity.title } : null;
}
