// Textes de la semaine du programme et de l'analyse d'une séance (lot 7, étape 4 ; DESIGN.md, « Écrans du lot 7 »).

import { exerciseTypeLabel } from '../exerciseTypes';
import { SWAP } from './programSwap';
import type { CorrectedSession } from '../activityCorrection';
import type { EffortTarget } from '../effortTarget';
import type { SessionKind } from '../program';
import {
  isServed,
  type Match,
  type MatchVerdict,
  type PhaseTargets,
  type PlannedSession,
  type PlannedState,
  type ProgramVerdict,
  type ProgramWeekView,
  type SessionFacts,
  weekFocus,
  type WeekState,
} from '../programWeek';
import { sessionMinutes } from '../sessionEffort';
import { SETTINGS } from '../settings';
import { EXERCISE_LABEL } from '../strength';
import { countOf, frenchNumber, hoursMinutes, joinList } from './common';
import type { HomeRow } from './home';
import { PROGRAM, WEEKDAYS, paceText } from './program';
import { meters } from './suunto';

const p = SETTINGS.programWeek;

export const KIND_TEXT: Record<SessionKind, string> = {
  endurance: 'Endurance douce',
  climb: 'Montée',
  legs: 'Force des jambes',
  long: 'Sortie longue',
  run: 'Course facile',
  intensity: 'Séance intense',
  strength: 'Musculation',
};

export const PROGRAM_WEEK = {
  title: 'Ta séance',
  forProgram: 'Pour ton programme',
  planned: 'Prévu',
  notPlanned: 'Aucune séance prévue',
  duration: 'Durée',
  easy: 'En allure douce',
  climb: 'Montée',
  pack: 'Sac',
  how: 'Comment faire',
  counts: 'Compte aussi',
  extra: 'En plus',
  extraLegs: 'Tu as travaillé les jambes en plus, la veille de ta sortie longue : *change son jour* si tu peux.',
  extraIntense: 'Avec ta séance en plus, *plus d’un quart* de ton temps d’endurance est en intense : garde la suite douce.',
  attach: 'Rattacher à une autre séance',
  attachNone: 'Aucune séance prévue',
  attachAuto: 'Laisser Aube choisir',
  current: (name: string) => `Aujourd’hui : ${name}`,
  effort: 'Changer la note d’effort',
  noEffort: 'Pas encore notée',
  sets: 'Saisir mes séries',
  targets: 'Mes cibles de la phase',
  notFound: 'Séance introuvable.',
  loadError: 'Impossible de lire cette séance.',
  paused: 'Programme en pause pendant ta période : *rien n’est compté en retard*.',
  done: 'Ta semaine est faite. *Garde le reste pour récupérer.*',
  effortFirst: 'Ta cible d’effort du jour passe d’abord : allège ou décale si besoin.',
} as const;

export const VERDICT_TEXT: Record<ProgramVerdict, string> = { 'on-track': 'Dans les temps', late: 'Un peu en retard', review: 'À revoir' };
export const MATCH_TEXT: Record<MatchVerdict, string> = {
  equivalent: 'Équivalent',
  partial: 'En partie',
  other: 'Autre apport',
  incomplete: 'À compléter',
};

/** Durée courte : « 50 min », « 1 h 30 ». */
export const minutesText = (minutes: number): string => (Math.round(minutes) < 60 ? `${Math.round(minutes)} min` : hoursMinutes(Math.round(minutes)));

export const weekday = (day: string): string => {
  const [y, m, d] = day.split('-').map(Number);
  return WEEKDAYS[new Date(y, m - 1, d, 12).getDay()];
};
const typeName = (s: Pick<CorrectedSession, 'exerciseType'>): string => exerciseTypeLabel(s.exerciseType).toLowerCase();
export const plannedTitle = (s: Pick<PlannedSession, 'kind' | 'minutes'>): string => `${KIND_TEXT[s.kind]} · ${minutesText(s.minutes)}`;
/** « Endurance douce de mercredi ». */
export const plannedName = (s: Pick<PlannedSession, 'kind' | 'day'>): string => `${KIND_TEXT[s.kind]} de ${weekday(s.day).toLowerCase()}`;

/** « squat 4 × 5 à 80 kg » ; sans charge connue, seulement les répétitions. */
export function setsText(s: Pick<PlannedSession, 'exercise' | 'sets'>): string {
  if (!s.exercise || !s.sets) return '';
  const { sets, reps, kg } = s.sets;
  return `${EXERCISE_LABEL[s.exercise].toLowerCase()} ${sets} × ${reps}${kg === null ? '' : ` à ${frenchNumber(kg)} kg`}`;
}

/** Ligne d'une séance prévue : jour et ce qui a été fait, ou ce qui est demandé. */
export function plannedDetail(s: PlannedState): string {
  if (s.activity) {
    const [y, m, d] = [new Date(s.activity.start)].flatMap((x) => [x.getFullYear(), x.getMonth(), x.getDate()]);
    return `${WEEKDAYS[new Date(y, m, d).getDay()]}, ${typeName(s.activity)}`;
  }
  if (s.replacement) return `${weekday(s.day)}, à la place : ${exerciseTypeLabel(s.replacement.type).toLowerCase()}`;
  return [
    weekday(s.day),
    s.fixed === 'relief' ? 'en relief' : '',
    s.climbM !== null ? `${meters(s.climbM)} de montée` : '',
    s.packKg !== null ? `sac de ${frenchNumber(s.packKg)} kg` : '',
    s.paceSec ? `allure visée ${paceText(s.paceSec)}` : '',
    s.exercise ? setsText(s) : '',
  ]
    .filter(Boolean)
    .join(', ');
}

export const plannedPill = (s: PlannedState): string => (s.match ? MATCH_TEXT[s.match.verdict] : s.passed ? 'Passée' : 'À faire');

/** « 1 faite, 1 en partie ». */
export function weekCount(state: WeekState): string {
  const count = (v: MatchVerdict) => state.sessions.filter((s) => s.match?.verdict === v).length;
  const done = count('equivalent') + count('incomplete');
  const partial = count('partial');
  const extra = state.others.length;
  return [done ? countOf(done, 'faite', 'faites') : '', partial ? `${partial} en partie` : '', extra ? `${extra} en plus` : ''].filter(Boolean).join(', ');
}

export const extraWarningText = (warning: 'legs-before-long' | 'too-intense' | null): string | null =>
  warning === 'legs-before-long' ? PROGRAM_WEEK.extraLegs : warning === 'too-intense' ? PROGRAM_WEEK.extraIntense : null;

/** Constat de la semaine : une seule chose à garder en tête. */
export function weekText(view: Pick<ProgramWeekView, 'current' | 'paused'>, today?: string): string {
  if (view.paused) return PROGRAM_WEEK.paused;
  const { week } = view.current;
  const focus = weekFocus(view.current);
  if (week.unavailable || focus.state === 'unavailable') return PROGRAM.unavailable;
  if (focus.state === 'done') return PROGRAM_WEEK.done;
  if (week.phase === 'taper') return PROGRAM.taper;
  if (week.light) return PROGRAM.light;
  const day = 'session' in focus ? weekday(focus.session.day).toLowerCase() : '';
  if (focus.state === 'long' && today !== undefined && focus.session.day < today) {
    return `Ta sortie longue de ${day} n’est pas faite : *change son jour*, ou laisse-la passer sans la rattraper.`;
  }
  if (focus.state === 'long') return `Garde ta *sortie longue de ${day}* : c’est la séance qui compte le plus.`;
  return 'session' in focus ? `Prochaine séance : *${KIND_TEXT[focus.session.kind].toLowerCase()}, ${day}*.` : '';
}

/** Cibles de la phase : libellé, valeur sur cible. */
export function targetRows(t: PhaseTargets): { label: string; text: string; value: number; target: number }[] {
  const rows: [string, PhaseTargets['longest'], (n: number) => string][] = [
    ['Endurance cette semaine', t.endurance, minutesText],
    ['Sortie la plus longue', t.longest, minutesText],
    ['Montée en une sortie', t.climb, meters],
    ['Force des jambes', t.legs, frenchNumber],
    ['Musculation cette semaine', t.strength, frenchNumber],
    ['1RM estimé', t.lift, (n) => `${frenchNumber(n)} kg`],
    ['Semaines régulières', t.regular, frenchNumber],
  ];
  return rows.flatMap(([label, x, format]) => (x ? [{ label, ...x, text: `${format(x.value)} sur ${format(x.target)}` }] : []));
}

const MOBILITY = [33, 48, 71, 83];
/** Ce que l'activité apporte, quel que soit le but prévu. */
function benefit(type: number): string {
  if (type === 1001 || type === 10 || type === 36) return 'Bon pour ton cœur et ta force';
  if (p.goals.legs.full.includes(type) || type === 13) return 'Bon pour ta force';
  if (MOBILITY.includes(type)) return 'Bon pour ta mobilité';
  const { full, partial } = p.goals.endurance;
  return full.includes(type) || partial.includes(type) ? 'Bon pour ton endurance' : 'Cette séance compte dans ta fatigue';
}

const AS_GOAL: Record<SessionKind, string> = {
  endurance: 'une endurance douce',
  climb: 'une séance de montée',
  legs: 'une séance de force des jambes',
  long: 'une sortie longue',
  run: 'une course facile',
  intensity: 'une séance intense',
  strength: 'ta séance de musculation',
};

/** Une phrase : ce que la séance apporte, et pourquoi elle sert ou non le but prévu. */
export function matchText(s: CorrectedSession, planned: Pick<PlannedSession, 'kind'> | null, match: Match | null): string {
  const good = benefit(s.exerciseType);
  if (!planned || !match) return `${good}. Elle ne remplace *aucune séance prévue*.`;
  const goal = AS_GOAL[planned.kind];
  switch (match.reason) {
    case 'served':
      return `Elle compte comme *${goal}* : c’est ce qui était prévu.`;
    case 'short':
      return `${good}, mais *plus courte que prévu* pour ${goal}.`;
    case 'too-short':
      return `${good}, mais *trop courte* pour compter comme ${goal}.`;
    case 'intense':
      return `${good}, mais *trop intense* pour compter comme ${goal}.`;
    case 'too-easy':
      return `${good}, mais *trop douce* pour compter comme ${goal}.`;
    case 'near-type':
      return `${good}, mais elle ne remplace *qu’en partie* ${goal}.`;
    case 'relief-only':
      return `${good}, mais cette sortie *ne se remplace pas* : il faut marcher dehors, avec de la montée.`;
    case 'low-climb':
      return `Bonne durée, mais *moins de montée que prévu*.`;
    case 'no-climb':
      return 'Il manque *la montée* pour savoir ce que cette sortie apporte.';
    case 'no-effort':
      return `Il manque *ta note d’effort* pour savoir si ${planned.kind === 'intensity' ? 'la séance était intense' : 'l’allure était douce'}.`;
    case 'no-sets':
      return `Il manque *tes séries* pour savoir si ${planned.kind === 'strength' ? 'tu as fait l’exercice visé' : 'tes jambes ont travaillé'}.`;
    default:
      return `${good}, mais elle ne remplace pas *${goal}*.`;
  }
}

/** Lignes « libellé, valeur » : fait sur prévu. */
export function matchFacts(s: CorrectedSession, planned: PlannedSession, facts: SessionFacts): { label: string; value: string }[] {
  const minutes = sessionMinutes(s);
  const rows: { label: string; value: string }[] = [{ label: PROGRAM_WEEK.duration, value: `${minutesText(minutes)} sur ${minutesText(planned.minutes)}` }];
  if ((planned.kind === 'endurance' || planned.kind === 'run') && facts.zones) {
    rows.push({ label: PROGRAM_WEEK.easy, value: minutesText(facts.zones[0] + facts.zones[1]) });
  }
  if (planned.sets) rows.push({ label: 'Séries prévues', value: setsText(planned) });
  if (planned.climbM !== null) {
    rows.push({ label: PROGRAM_WEEK.climb, value: s.elevationM === undefined ? 'Non renseignée' : `${meters(s.elevationM)} sur ${meters(planned.climbM)}` });
  }
  return rows;
}

/** Quoi garder dans la semaine après cette séance : jamais de séance en plus. */
export function keepText(state: WeekState): string {
  const focus = weekFocus(state);
  if (!('session' in focus)) return 'Rien à ajouter cette semaine : *pense à récupérer*.';
  const name = plannedName(focus.session);
  return `Garde *${focus.session.kind === 'endurance' ? 'ton' : 'ta'} ${name.charAt(0).toLowerCase()}${name.slice(1)}* : pas besoin d’ajouter une séance.`;
}

const HOW: Record<SessionKind, string> = {
  endurance: 'Reste à une allure où tu peux *parler sans t’essouffler*.',
  climb: 'Monte d’un *pas régulier*, sans courir. Redescends doucement.',
  legs: 'Squat, presse, soulevé de terre ou hip thrust d’abord, avec une charge que tu *maîtrises jusqu’au bout*.',
  long: 'Pars doucement : *la durée compte plus que l’allure*. Bois et mange en route.',
  run: 'Cours à une allure où tu peux *parler sans t’essouffler*, quitte à marcher un peu.',
  intensity: 'Échauffe-toi 10 minutes, alterne *efforts soutenus et récupération douce*, puis termine tranquillement.',
  strength: 'Garde *une ou deux répétitions en réserve* à chaque série. Baisse la charge si le geste se dégrade.',
};
export function howText(s: Pick<PlannedSession, 'kind' | 'paceSec' | 'exercise'>): string {
  if (s.kind === 'intensity' && s.paceSec) return `Après 10 minutes d’échauffement, cours *des morceaux à ${paceText(s.paceSec)}*, séparés par un trot facile.`;
  if (s.kind === 'strength' && s.exercise) return `${EXERCISE_LABEL[s.exercise]} d’abord. ${HOW.strength}`;
  return HOW[s.kind];
}

/** Activités qui comptent pour ce but : « course, vélo… ». */
export function countsText(s: Pick<PlannedSession, 'kind' | 'fixed' | 'run'>): string {
  const program = SETTINGS.program;
  const types = s.fixed === 'relief' ? program.reliefTypes : s.fixed === 'walk' ? program.walkTypes : p.goals[s.run ? 'longRun' : s.kind].full;
  return joinList(types.map((t) => exerciseTypeLabel(t).toLowerCase()));
}

/** Accueil : la séance prévue aujourd'hui, une seule ligne. La cible d'effort garde le dernier mot. */
export function todayRow(view: ProgramWeekView, today: string, target: EffortTarget | null, offer = false): HomeRow | null {
  const session = view.paused ? undefined : view.current.sessions.find((s) => s.day === today);
  if (!session) return null;
  const done = isServed(session);
  const careful = !done && target?.state === 'ok' && (target.band === 'low' || target.progress === 'above');
  return {
    title: KIND_TEXT[session.kind],
    value: minutesText(session.minutes),
    done,
    detail: offer
      ? SWAP.home
      : careful
      ? PROGRAM_WEEK.effortFirst
      : session.replacement && !done
        ? `À la place : ${exerciseTypeLabel(session.replacement.type).toLowerCase()}`
        : 'Prévue par ton programme',
  };
}
