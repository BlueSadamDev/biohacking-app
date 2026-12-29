// Textes des ajustements du programme, de l'organisation de la semaine et des heures en plus (lot 7, étape 5).

import type { Plan, ProgramAnswers } from '../program';
import { changedMilestones, longestOuting, type Adjustment } from '../programAdjust';
import { hardInARow, legsBeforeLong, type PlannedSession, type PlannedState } from '../programWeek';
import { countOf, hoursMinutes } from './common';
import { dayMonth, milestoneText, WEEKDAYS } from './program';
import { KIND_TEXT } from './programWeek';

export const ADJUST = {
  screenTitle: 'Ajuster ton programme',
  see: 'Voir la proposition',
  apply: 'Appliquer',
  keep: 'Garder le plan',
  none: 'Aucun ajustement à proposer pour l’instant.',
  dateKept: 'Ta date ne change pas. Rien n’est appliqué sans ton accord.',
  volume: 'Volume de la semaine',
  long: 'Sortie longue',
  limit: 'Limite par semaine',
  longest: 'Plus longue sortie du plan',
  otherChoices: 'Autres choix',
  changeDate: 'Décaler la date',
  addTime: 'Ajouter du temps',
  shorter: 'Viser des étapes plus courtes',
  title: {
    resume: 'Reprendre en douceur ?',
    lighten: 'Semaine plus légère ?',
    late: 'Revoir la suite du plan ?',
    'more-hours': 'Augmenter ton volume ?',
  },
} as const;

export const ORGANIZE = {
  title: 'Organiser ma semaine',
  weekend: 'Garder le week-end pour l’endurance',
  weekendHelp: 'Sortie longue et endurance le week-end ; montée et force en semaine, si tes jours le permettent.',
  noWeekend: 'Ajoute samedi ou dimanche à tes jours pour utiliser cette option.',
  days: 'Mes jours disponibles',
  long: 'Mon jour pour la sortie longue',
  save: 'Enregistrer',
  from: (monday: string) => `S’applique à partir du ${dayMonth(monday)}. Pour cette semaine, ouvre une séance et change son jour.`,
  move: 'Changer de jour',
  moveHelp: 'Pour cette semaine seulement. Si le jour est pris, les deux séances s’échangent.',
  free: 'libre',
  swap: (s: Pick<PlannedSession, 'kind'>) => `échange avec ${KIND_TEXT[s.kind].toLowerCase()}`,
  row: 'Mes jours, week-end, sortie longue',
  rowDays: 'Mes jours d’entraînement',
} as const;

const weekday = (day: string): string => {
  const [y, m, d] = day.split('-').map(Number);
  return WEEKDAYS[new Date(y, m - 1, d, 12).getDay()];
};

export const moveLabel = (day: string, swapWith: PlannedState | null): string => `${weekday(day)} · ${swapWith ? ORGANIZE.swap(swapWith) : ORGANIZE.free}`;

/** Prévient, sans interdire, quand deux séances exigeantes se suivent. */
export const hardText = (sessions: readonly PlannedSession[]): string | null =>
  legsBeforeLong(sessions)
    ? 'Ta force des jambes tombe la veille de ta sortie longue : *change l’un des deux jours* si tu peux.'
    : hardInARow(sessions)
      ? 'Deux séances exigeantes se suivent cette semaine : *garde la seconde facile* si tu es fatigué.'
      : null;

const LIGHTEN: Record<string, string> = {
  overload: 'Ta charge est *au-dessus de ton habitude* et ta récupération baisse.',
  'illness-or-stress': 'Ta récupération est *nettement sous ta norme*.',
  'load-high': 'Ta charge est *bien au-dessus de ton habitude*.',
  'hrv-low': 'Ta variabilité cardiaque est *sous ta norme depuis plusieurs jours*.',
  'resting-hr-high': 'Ta fréquence cardiaque au repos est *au-dessus de ta norme*.',
};

/** Raison de la proposition, en un ou deux faits. */
export function adjustReason(a: Adjustment, currentHours: number): string {
  switch (a.kind) {
    case 'resume':
      return `Ta période a duré ${countOf(a.days ?? 0, 'jour')}. *Reprends plus bas*, puis remonte peu à peu : rien n’est à rattraper.`;
    case 'lighten':
      return `${LIGHTEN[a.rule ?? ''] ?? LIGHTEN['hrv-low']} La semaine du ${dayMonth(a.from)} peut passer en *semaine légère*.`;
    case 'late':
      return 'Moins de séances que prévu ces dernières semaines. La suite peut *repartir de ce que tu fais vraiment*.';
    case 'more-hours':
      return `Tu tiens ton plan, et il plafonne à ta limite de ${currentHours} h par semaine. *Monter à ${a.answers.hours} h* te laisserait allonger tes sorties.`;
  }
}

export type Change = { label: string; before: string; after: string };
const change = (label: string, before: string, after: string): Change[] => (before === after ? [] : [{ label, before, after }]);

/** Avant et après : seulement ce qui change. */
export function adjustChanges(a: Adjustment, current: { plan: Plan; answers: ProgramAnswers }): Change[] {
  return [
    ...change(ADJUST.limit, `${current.answers.hours} h`, `${a.answers.hours} h`),
    ...change(ADJUST.volume, hoursMinutes(a.before.minutes), hoursMinutes(a.after.minutes)),
    ...change(ADJUST.long, hoursMinutes(a.before.longMinutes), hoursMinutes(a.after.longMinutes)),
    ...change(ADJUST.longest, hoursMinutes(longestOuting(current.plan)), hoursMinutes(longestOuting(a.plan))),
  ];
}

/** Étapes de contrôle qui changent, en une phrase chacune. */
export function stepChanges(before: Plan, after: Plan): string[] {
  const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
  return changedMilestones(before, after).map(({ before: old, after: next }) => {
    if (!next) return `Étape retirée : ${lower(milestoneText(old!))}`;
    const step = `${lower(milestoneText(next))}, avant le ${dayMonth(next.by)}`;
    if (!old) return `Nouvelle étape : ${step}`;
    const moved = milestoneText(old) === milestoneText(next);
    return `Étape : ${step} (au lieu ${moved ? `du ${dayMonth(old.by)}` : `de ${lower(milestoneText(old))}`})`;
  });
}

/** Résumé du questionnaire : le plan aurait besoin de plus d'heures que ma limite. */
export const HOURS = {
  title: 'Augmenter ton volume ?',
  text: (hours: number, limit: number) =>
    `Ton plan aurait besoin de monter à *${hours} h par semaine*, au-dessus de ta limite de ${limit} h. La hausse reste progressive, d’au plus 10 % par semaine.`,
  accept: (hours: number) => `Passer à ${hours} h`,
  keep: (limit: number) => `Sinon, garde ${limit} h : le plan reste dans ta limite, avec des sorties plus courtes.`,
} as const;
