// Lignes de l'accueil (refonte, étape 2 ; DESIGN.md, « Refonte des écrans ») : plan du jour et « À savoir ».
// Une ligne = un libellé, une valeur courte, au plus un détail. Texte nu ; l'explication est dans l'écran ouvert.

import { LEVEL_LABEL, THEME_LABEL, type AlertLevel, type AlertTheme } from '../alerts';
import { SETTINGS } from '../settings';
import { startedStep, weekLevel } from '../dayAdvice';
import type { EffortTarget } from '../effortTarget';
import type { HomeExperiment } from '../experimentView';
import type { NutritionDayView } from '../nutrition';
import type { SleepPrep } from '../sleepPrep';
import { clock, EXPERIMENTS, instruction, periodName } from './experiments';
import { plainText } from './markup';

export type HomeRow = {
  title: string;
  value?: string;
  detail?: string;
  /** Fait ou atteint : coche devant la valeur. */
  done?: boolean;
};

export const HOME_ROWS = {
  plan: 'Ton plan du jour',
  planEvening: 'Ton plan',
  night: 'Ta nuit',
  morning: 'Ce matin',
  know: 'À savoir',
  tonight: 'Ce soir',
  goToBed: (bedMinutes: number) => `Couche-toi vers ${clock(bedMinutes)}`,
  wakeTomorrow: (wakeMinutes: number) => `Tu te lèves vers ${clock(wakeMinutes)} demain.`,
  effort: 'Effort',
  advisedEffort: 'Effort conseillé',
  moderate: 'En effort modéré',
  leftFar: 'À faire encore',
  leftAlmost: 'Presque',
  leftBusy: 'Effort restant',
  doneSoFar: (done: number, low: number, high: number) => `Déjà fait : ${done} sur ${low} à ${high}`,
  effortDone: 'C’est fait',
  rest: 'Repos',
  veryLight: 'Très léger',
  weekLoaded: 'Derniers jours chargés',
  aboveTarget: 'Cible du jour dépassée',
  afterNight: 'Après ta nuit',
  notMeasured: 'Pas assez mesuré',
  toComplete: 'À compléter',
  paused: 'En pause',
  experiment: 'Expérience',
  startsTomorrow: 'Commence demain',
  waiting: 'Résultat après ta dernière nuit',
  resultReady: 'Résultat prêt',
  bed: 'Coucher',
  bedUnknown: 'Pas encore connu',
  protein: 'Protéines d’hier',
  noMeal: 'Aucun repas',
  journal: 'Journal du matin',
  journalDone: 'Rempli',
} as const;

/** « 25 à 40 min », « 30 min au plus », « 30 min ». */
function range(low: number, high: number, unit: string): string {
  if (low <= 0) return `${high}${unit} au plus`;
  return low === high ? `${high}${unit}` : `${low} à ${high}${unit}`;
}

/** Effort commencé, sous la cible : les minutes modérées qui restent ; null sinon. */
function startedRow(t: Extract<EffortTarget, { state: 'ok' }>): HomeRow | null {
  const step = startedStep(t);
  const perMinute = t.detail.perModerateMinute;
  if (!step || !perMinute) return null;
  const h = HOME_ROWS;
  const to = SETTINGS.effortTarget.roundTo;
  const left = (load: number) => Math.max(0, Math.round((load - t.detail.rawDone) / perMinute / to) * to);
  // Au moins un pas : « 0 min » n'aurait pas de sens tant que la cible n'est pas atteinte.
  const high = Math.max(to, left(t.detail.rawHigh));
  const title = weekLevel(t) !== 'heavy' ? h.leftBusy : step === 'far' ? h.leftFar : h.leftAlmost;
  return { title, value: range(left(t.detail.rawLow), high, ' min'), detail: h.doneSoFar(t.done, t.low, t.high) };
}

/** Cible d'effort en une ligne ; null tant qu'elle n'est pas calculée. */
export function effortRow(t: EffortTarget | null): HomeRow | null {
  if (!t) return null;
  const h = HOME_ROWS;
  switch (t.state) {
    case 'period':
      return { title: h.effort, value: h.paused };
    case 'profile-missing':
      return { title: h.effort, value: h.toComplete };
    case 'calibrating':
      return { title: h.effort, value: `Calibration ${t.days} / ${t.required}` };
    case 'not-measured':
      return { title: h.effort, value: h.notMeasured };
    case 'no-score':
      return { title: h.effort, value: h.afterNight };
    case 'ok':
      if (t.high === 0) return { title: h.effort, value: h.rest, detail: h.weekLoaded };
      if (t.progress === 'above') return { title: h.effort, value: h.rest, detail: h.aboveTarget };
      if (t.progress === 'within') return { title: h.effort, value: h.effortDone, done: true };
      if (t.minutesHigh === 0) return { title: h.effort, value: h.veryLight };
      if (t.minutesLow === null || t.minutesHigh === null) return { title: h.effort, value: `Charge ${range(t.low, t.high, '')}` };
      return startedRow(t) ?? { title: h.advisedEffort, value: range(t.low === 0 ? 0 : t.minutesLow, t.minutesHigh, ' min'), detail: h.moderate };
  }
}

/** Espaces insécables dans les heures : « 15 h 30 » n'est jamais coupé en fin de ligne. */
function unbroken(text: string): string {
  return text.replace(/(\d) h\b/g, '$1\u00a0h').replace(/h (\d\d)\b/g, 'h\u00a0$1');
}

/** Consigne du jour en texte nu, sans « Aujourd'hui : », avec une majuscule. */
function todayInstruction(home: Extract<HomeExperiment, { state: 'today' }>): string {
  const text = plainText(instruction(home.experiment.kind, home.experiment.hour, home.arm, 'today'))
    .replace(/^Aujourd’hui : /, '')
    .replace(/\.$/, '');
  return unbroken(text.charAt(0).toUpperCase() + text.slice(1));
}

/** Expérience en une ligne. `reminder` : heure du rappel du jour, omise une fois passée (minutes depuis minuit). */
export function experimentRow(home: HomeExperiment | null, reminder: number | null, nowMinutes: number): HomeRow | null {
  if (!home) return null;
  const h = HOME_ROWS;
  switch (home.state) {
    case 'today': {
      const parts = [h.experiment, EXPERIMENTS.dayOf(home.day, home.total)];
      if (reminder !== null && reminder > nowMinutes) parts.push(unbroken(`rappel à ${clock(reminder)}`).replace('rappel ', 'rappel\u00a0').replace('à ', 'à\u00a0'));
      return { title: todayInstruction(home), detail: parts.join(' · ') };
    }
    case 'paused':
      return { title: h.experiment, value: h.paused, detail: `Période « ${periodName(home.period.type)} »` };
    case 'not-started':
      return { title: h.experiment, value: h.startsTomorrow };
    case 'waiting':
      return { title: h.experiment, detail: h.waiting };
    case 'finished':
      return { title: h.experiment, value: h.resultReady };
  }
}

/** Heure de coucher conseillée en une ligne. */
export function bedRow(prep: SleepPrep | null): HomeRow | null {
  if (!prep) return null;
  return { title: HOME_ROWS.bed, value: prep.advice.state === 'ok' ? clock(prep.advice.bedMinutes) : HOME_ROWS.bedUnknown };
}

/** Protéines d'hier en une ligne (cochées si la cible est atteinte). */
export function proteinRow(view: NutritionDayView | null): HomeRow | null {
  if (!view) return null;
  const { value, target, reached } = view.protein;
  const title = HOME_ROWS.protein;
  if (!view.day) return { title, value: HOME_ROWS.noMeal };
  if (value === null) return { title, value: '—' };
  const grams = Math.round(value);
  return target === null
    ? { title, value: `${grams} g` }
    : { title, value: `${grams} / ${Math.round(target)} g`, done: reached === true };
}

/** Alerte du jour en une ligne : le niveau reste écrit en toutes lettres. */
export function alertRow(alert: { title: string; level: AlertLevel; theme: AlertTheme }): HomeRow {
  return { title: alert.title, detail: `${LEVEL_LABEL[alert.level]} · ${THEME_LABEL[alert.theme]}` };
}
