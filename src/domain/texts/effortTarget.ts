// Textes de la cible d'effort du jour (lot 5e, F11 point 4 ; DESIGN.md, « Écrans du lot 5e »).
// Fiche L17 : un repère de prudence, jamais un objectif ; jamais « à atteindre » seul, ni risque de
// blessure, ni le mot « ratio ». Relief balisé par astérisques ; la notification utilise le texte nu.

import type { EffortTarget, ScoreBand } from '../effortTarget';

export const EFFORT_TARGET = {
  title: 'Cible d’effort du jour',
  /** Écran ouvert depuis le plan du jour de l'accueil. */
  screenTitle: 'Ton effort',
  /** Toujours en dernière ligne de la carte. */
  prudence: 'Un repère de prudence, pas un objectif à atteindre.',
  range: (low: number, high: number) => `Vise entre *${low} et ${high}* de charge aujourd’hui.`,
  atMost: (high: number) => `Vise *${high} au plus* de charge aujourd’hui.`,
  /** Plafond à 0 : la semaine est déjà très chargée. */
  rest: 'Tu as beaucoup forcé ces derniers jours : *repos ou effort très léger* aujourd’hui.',
  minutes: (low: number, high: number) => `Environ ${low} à ${high} min d’effort modéré.`,
  minutesAtMost: (high: number) => `Environ ${high} min d’effort modéré au plus.`,
  reason: {
    high: 'Ta récupération est bonne : un peu plus que ton rythme habituel reste raisonnable.',
    mid: 'Ta récupération est moyenne : reste autour de ton rythme habituel.',
    low: 'Ta récupération est basse : garde une journée légère.',
  } satisfies Record<ScoreBand, string>,
  capped: 'Tes derniers jours sont plus chargés que d’habitude : la cible évite une hausse brutale.',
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

/** Ligne du récap du matin (texte nu) ; null sans cible, ou à 0 : le conseil du jour dit déjà « repos ». */
export function effortTargetRecapLine(t: EffortTarget | null): string | null {
  if (!t || t.state !== 'ok' || t.high === 0) return null;
  const range = t.low === 0 ? `${t.high} au plus` : `${t.low} à ${t.high}`;
  const minutes =
    t.minutesLow === null || t.minutesHigh === null || t.minutesHigh === 0
      ? ''
      : t.low === 0 || t.minutesLow === 0
        ? ` (environ ${t.minutesHigh} min d’effort modéré au plus)`
        : ` (environ ${t.minutesLow} à ${t.minutesHigh} min d’effort modéré)`;
  return `Cible d’effort : ${range}${minutes}.`;
}

// ---------------------------------------------------------------------------------------------
// Contrôle des données (texte nu) : détail du calcul, ou la raison de l'absence de cible.

const n1 = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',');

export const EFFORT_TARGET_CHECK = {
  title: 'Cible d’effort du jour',
  base: (base: number) => `Charge habituelle par jour (hier) : ${n1(base)}.`,
  acute: (acute: number) => `Charge récente par jour (hier) : ${n1(acute)}.`,
  score: (score: number, band: ScoreBand, low: number, high: number) =>
    `Score ${score}, tranche ${band === 'high' ? 'haute' : band === 'mid' ? 'moyenne' : 'basse'} : coefficients ${n1(low)} à ${n1(high)}.`,
  cap: (cap: number, capped: boolean) => `Plafond : ${Number.isFinite(cap) ? n1(cap) : 'aucun'}${capped ? ' (appliqué)' : ''}.`,
  target: (rawLow: number, rawHigh: number, low: number, high: number) =>
    `Cible : ${n1(rawLow)} à ${n1(rawHigh)}, affichée ${low} à ${high}.`,
  done: (rawDone: number) => `Déjà fait aujourd’hui : ${n1(rawDone)}.`,
  perMinute: (v: number | null) => `Charge d’une minute d’effort modéré : ${v === null ? 'inconnue' : n1(v)}.`,
  period: 'Pas de cible : période en cours.',
  profileMissing: 'Pas de cible : profil incomplet (sexe ou fréquence cardiaque max).',
  calibrating: (days: number, required: number) => `Pas de cible : calibration ${days} / ${required}.`,
  notMeasured: 'Pas de cible : charge non fiable ou pas encore mesurée.',
  noScore: 'Pas de cible : pas de score de récupération ce matin.',
  none: 'Cible pas encore calculée.',
} as const;

/** Lignes de la carte de Contrôle des données. */
export function effortTargetCheckLines(t: EffortTarget | null): string[] {
  const c = EFFORT_TARGET_CHECK;
  if (!t) return [c.none];
  switch (t.state) {
    case 'period':
      return [c.period];
    case 'profile-missing':
      return [c.profileMissing];
    case 'calibrating':
      return [c.calibrating(t.days, t.required)];
    case 'not-measured':
      return [c.notMeasured];
    case 'no-score':
      return [c.noScore];
    case 'ok': {
      const d = t.detail;
      return [
        c.base(d.base),
        c.acute(d.acuteYesterday),
        c.score(t.score, t.band, d.factors[0], d.factors[1]),
        c.cap(d.cap, t.capped),
        c.target(d.rawLow, d.rawHigh, t.low, t.high),
        c.done(d.rawDone),
        c.perMinute(d.perModerateMinute),
      ];
    }
  }
}

/** Notification de cible atteinte et son interrupteur (Réglages > Notifications). */
export const EFFORT_REACHED = {
  title: 'Cible d’effort du jour atteinte',
  body: 'Tu as bien bougé aujourd’hui.',
  label: 'Cible d’effort atteinte',
  help: 'Une fois par jour au plus, à la synchro qui suit ta séance (jusqu’à 1 h 30 après).',
} as const;
