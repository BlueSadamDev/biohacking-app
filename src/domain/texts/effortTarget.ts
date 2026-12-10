// Textes de la cible d'effort du jour (lot 5e, F11 point 4 ; DESIGN.md, « Écrans du lot 5e »).
// Fiche L17 : un repère de prudence, jamais un objectif ; jamais « à atteindre » seul, ni risque de
// blessure, ni le mot « ratio ». Relief balisé par astérisques ; la notification utilise le texte nu.

import type { EffortTarget, ScoreBand } from '../effortTarget';

export const EFFORT_TARGET = {
  title: 'Cible d’effort du jour',
  /** Toujours en dernière ligne de la carte. */
  prudence: 'Un repère de prudence, pas un objectif à atteindre.',
  range: (low: number, high: number) => `Vise entre *${low} et ${high}* de charge aujourd’hui.`,
  atMost: (high: number) => `Vise *${high} au plus* de charge aujourd’hui.`,
  /** Plafond à 0 : la semaine est déjà très chargée. */
  rest: 'Ta semaine est déjà chargée : *repos ou effort très léger* aujourd’hui.',
  minutes: (low: number, high: number) => `Environ ${low} à ${high} min d’effort modéré.`,
  minutesAtMost: (high: number) => `Environ ${high} min d’effort modéré au plus.`,
  reason: {
    high: 'Ta récupération est bonne : un peu plus que ton rythme habituel reste raisonnable.',
    mid: 'Ta récupération est moyenne : reste autour de ton rythme habituel.',
    low: 'Ta récupération est basse : garde une journée légère.',
  } satisfies Record<ScoreBand, string>,
  capped: 'Ta semaine est déjà plus chargée que d’habitude : la cible évite une hausse brutale.',
  within: 'Tu es *dans ta fourchette* du jour.',
  above: 'Tu as dépassé le haut de ta fourchette : *repos* pour le reste de la journée.',
  done: (done: number) => `Déjà fait : ${done}`,
  doneOf: (done: number, low: number, high: number) => `Déjà fait : ${done} sur ${low} à ${high}`,
  notMeasured: 'Pas de cible aujourd’hui : ta charge n’est *pas assez mesurée*.',
  notMeasuredAction: 'Porte le bracelet pendant tes séances.',
  calibrating: (days: number, required: number) => `Pas de cible avant ${required} jours de données : ${days} / ${required}.`,
  noScore: 'Pas de cible tant que ta nuit n’est pas synchronisée.',
  profileMissing: (what: string) => `Pour calculer ta cible d’effort, indique ${what} dans Réglages.`,
} as const;

type OkTarget = Extract<EffortTarget, { state: 'ok' }>;

/** Constat de la carte (avec relief). */
export function effortTargetConstat(t: OkTarget): string {
  if (t.high === 0) return EFFORT_TARGET.rest;
  return t.low === 0 ? EFFORT_TARGET.atMost(t.high) : EFFORT_TARGET.range(t.low, t.high);
}

/** Équivalent en minutes et raison en mots (ligne en `textSoft`). */
export function effortTargetDetail(t: OkTarget): string {
  const parts: string[] = [];
  if (t.high > 0 && t.minutesHigh !== null && t.minutesLow !== null && t.minutesHigh > 0) {
    parts.push(t.low === 0 || t.minutesLow === 0 ? EFFORT_TARGET.minutesAtMost(t.minutesHigh) : EFFORT_TARGET.minutes(t.minutesLow, t.minutesHigh));
  }
  parts.push(t.capped ? EFFORT_TARGET.capped : EFFORT_TARGET.reason[t.band]);
  return parts.join(' ');
}

/** Phrase d'avancement de la journée (null : rien à dire en plus de la jauge). */
export function effortTargetProgress(t: OkTarget): string | null {
  if (t.progress === 'within') return EFFORT_TARGET.within;
  if (t.progress === 'above') return EFFORT_TARGET.above;
  return null;
}

/** Ligne du récap du matin (texte nu) ; null sans cible. */
export function effortTargetRecapLine(t: EffortTarget | null): string | null {
  if (!t || t.state !== 'ok') return null;
  if (t.high === 0) return 'Cible d’effort : repos ou effort très léger.';
  const range = t.low === 0 ? `${t.high} au plus` : `${t.low} à ${t.high}`;
  const minutes =
    t.minutesLow === null || t.minutesHigh === null || t.minutesHigh === 0
      ? ''
      : t.low === 0 || t.minutesLow === 0
        ? ` (environ ${t.minutesHigh} min d’effort modéré au plus)`
        : ` (environ ${t.minutesLow} à ${t.minutesHigh} min d’effort modéré)`;
  return `Cible d’effort : ${range}${minutes}.`;
}
