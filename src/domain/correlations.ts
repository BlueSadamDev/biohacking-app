// Liens observés (lot 3, cahier des charges section 4 F4). Calcul pur, local, sur 90 jours.
//
// Méthode (simple et explicable) : pour chaque paire de la liste fixe ci-dessous, on range les jours
// en deux groupes (situation étudiée / situation de référence) et on compare la moyenne du résultat.
// - Force du lien : écart des deux moyennes ÷ écart-type commun (« d de Cohen ») ;
//   faible dès 0,3, modéré dès 0,5, fort dès 0,8 (settings.ts). En dessous : non affiché.
// - Assez de données : au moins 20 jours comparables, dont au moins 5 dans chaque groupe.
// - Régularité : l'écart va dans le même sens dans la première et la seconde moitié de la période.
// - Sens : « favorable » si la situation étudiée donne un meilleur résultat que la référence
//   (HRV plus haute, sommeil plus long, récupération plus haute).
// Un lien observé n'est pas une preuve de cause : l'écran le rappelle.
//
// Lot 5b (étape 4), corrections de calcul (affichage inchangé) :
// - liste fermée du référentiel (docs/PREUVES.md) : seuls les liens qui y figurent sont testés ;
// - on compare l'écart de chaque nuit à ma norme glissante (30 nuits précédentes), pas la valeur brute ;
// - plus de paires « comportement → score » (elles refont en partie « comportement → HRV ») ;
// - correction de Benjamini–Hochberg sur l'ensemble des paires testées (p-value par permutation) ;
// - séance du soir : « séance intense finie moins d'une heure avant le coucher » (L3).
// L'ancien calcul reste disponible (`legacy`) : les tests s'en servent pour vérifier les règles de base (la carte
// de comparaison de Contrôle des données a été retirée au lot 5c).

import { bedtimeMinutes } from './alerts';
import type { DailyWeight } from './daily';
import { addDays, dayKey } from './dates';
import type { ExerciseSession } from './load';
import type { NightValue } from './nightly';
import type { DayNutrition } from './nutrition';
import { behaviorStatus, type Behavior, type BehaviorLog } from './journal';
import { isTaggedDay, withoutTaggedNights, type Period } from './periods';
import { averageWeight, proteinTargetGrams } from './profile';
import { computeRecovery } from './recovery';
import { lateIntenseSession } from './analyses';
import { SETTINGS, type Settings } from './settings';
import { benjaminiHochberg, permutationTest } from './stats';
import { behaviorPhrase } from './texts/journal';
import { LINK_TEXT } from './texts/links';

/** `value` : valeur comparée (écart à la norme, lot 5b) ; `raw` : valeur brute, pour l'affichage. */
export type Observation = { date: string; study: boolean; value: number; raw?: number };
export type ValueKind = 'ms' | 'minutes' | 'score';

export type CorrelationInputs = {
  nights: NightValue[];
  sessions: ExerciseSession[];
  /** Charge (TRIMP) par jour ; null si le profil cardiaque est incomplet. */
  dailyLoad: Map<string, number> | null;
  steps: Map<string, number>;
  nutrition: Map<string, DayNutrition>;
  weights: Map<string, DailyWeight>;
  proteinGPerKg: number;
  /** Périodes (lot 5a) : jours étiquetés et nuits qui s'y terminent exclus de toutes les paires. */
  periods?: readonly Period[];
  /** Comportements affichés du journal (lot 5a) : chacun devient 3 paires testées. */
  behaviors?: readonly Pick<Behavior, 'id' | 'name' | 'phrase'>[];
  behaviorLog?: BehaviorLog;
  /** Fins des activités intenses (lot 5b, L3) ; null : FC max inconnue. */
  intenseEnds?: readonly number[] | null;
  today: string;
};

type Context = CorrelationInputs & {
  settings: Settings;
  /** Ancien calcul (avant le lot 5b), pour la comparaison. */
  legacy: boolean;
  nightByDate: Map<string, NightValue>;
  /** Jours de la période (du plus ancien à aujourd'hui). */
  days: string[];
};

type PairResult = { observations: Observation[]; studyLabel: string; refLabel: string; detail?: string };

type Metric = 'hrv' | 'sleep' | 'score';

type Pair = {
  id: string;
  kind: ValueKind;
  /** Résultat mesuré et nuit concernée (date de l'observation + `offset`), pour l'écart à la norme. */
  outcome: { metric: Metric; offset: 0 | 1 };
  /** Hors du référentiel (docs/PREUVES.md) : testé seulement par l'ancien calcul. */
  legacyOnly?: boolean;
  observe: (ctx: Context) => PairResult;
  /** Phrase : `higher` = la situation étudiée donne un résultat plus haut. */
  sentence: (higher: boolean, pct: number, detail?: string) => string;
  action: (favorable: boolean) => string;
  /**
   * Règles strictes contre les faux liens (paires de comportements, lot 5a) : lien au moins
   * `behaviorMinEffect` et au moins `behaviorMinPerGroupPerHalf` jours par groupe dans chaque moitié.
   */
  strict?: boolean;
};

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const hm = (minutesFrom18h: number) => {
  const total = (Math.round(minutesFrom18h) + 18 * 60) % 1440;
  return `${Math.floor(total / 60)} h ${String(total % 60).padStart(2, '0')}`;
};

/** Liste fixe des paires testées. */
export const PAIRS: readonly Pair[] = [
  {
    id: 'late-session-hrv',
    kind: 'ms',
    outcome: { metric: 'hrv', offset: 1 },
    observe: (ctx) => {
      const observations: Observation[] = [];
      if (ctx.legacy) {
        const hour = ctx.settings.correlations.lateSessionHour;
        for (const day of ctx.days) {
          const sessions = ctx.sessions.filter((s) => dayKey(s.start) === day);
          const hrv = ctx.nightByDate.get(addDays(day, 1))?.hrvMs;
          if (sessions.length === 0 || hrv == null) continue;
          observations.push({ date: day, study: sessions.some((s) => new Date(s.start).getHours() >= hour), value: hrv });
        }
        return { observations, studyLabel: `Séance après ${hour} h`, refLabel: `Séance avant ${hour} h` };
      }
      // Lot 5b (L3) : séance intense finie moins d'une heure avant le coucher, comparée aux autres jours de séance.
      if (!ctx.intenseEnds) return { observations, studyLabel: '', refLabel: '' };
      for (const day of ctx.days) {
        const night = ctx.nightByDate.get(addDays(day, 1));
        if (!night || night.hrvMs == null || !ctx.sessions.some((s) => dayKey(s.start) === day)) continue;
        observations.push({ date: day, study: lateIntenseSession(ctx.intenseEnds, night.sleep.start, ctx.settings), value: night.hrvMs });
      }
      return { observations, studyLabel: 'Séance intense tardive', refLabel: 'Autres jours de séance', detail: 'intense' };
    },
    sentence: (higher, pct, detail) =>
      detail === 'intense'
        ? LINK_TEXT.lateIntenseHrv(higher, pct)
        : LINK_TEXT.lateSessionHrv(SETTINGS.correlations.lateSessionHour, higher, pct),
    action: (fav) =>
      fav ? 'Tes séances du soir ne pèsent pas sur ta nuit : garde ce rythme.' : 'Quand c’est possible, termine tes séances intenses plus tôt dans la soirée.',
  },
  {
    id: 'bedtime-sleep',
    kind: 'minutes',
    outcome: { metric: 'sleep', offset: 0 },
    observe: (ctx) => {
      const nights = ctx.days.map((d) => ctx.nightByDate.get(d)).filter((n): n is NightValue => !!n);
      if (nights.length === 0) return { observations: [], studyLabel: '', refLabel: '' };
      const cut = median(nights.map((n) => bedtimeMinutes(n.sleep.start)));
      return {
        observations: nights.map((n) => ({ date: n.date, study: bedtimeMinutes(n.sleep.start) > cut, value: n.asleepMinutes })),
        studyLabel: `Coucher après ${hm(cut)}`,
        refLabel: `Coucher avant ${hm(cut)}`,
        detail: hm(cut),
      };
    },
    sentence: (higher, pct, cut) => LINK_TEXT.bedtimeSleep(cut ?? '', higher, pct),
    action: (fav) =>
      fav ? 'Tes couchers tardifs n’écourtent pas ta nuit : garde des horaires réguliers.' : 'Vise un coucher avant cette heure pour allonger tes nuits.',
  },
  {
    id: 'protein-recovery',
    kind: 'score',
    outcome: { metric: 'score', offset: 1 },
    observe: (ctx) => {
      const observations: Observation[] = [];
      for (const day of ctx.days) {
        const protein = ctx.nutrition.get(day)?.proteinG;
        const target = proteinTargetGrams(ctx.proteinGPerKg, averageWeight(ctx.weights, day, ctx.settings));
        const next = addDays(day, 1);
        if (protein == null || target === null || next > ctx.today) continue;
        const score = computeRecovery(ctx.nights, next, ctx.settings).score;
        if (score === null) continue;
        observations.push({ date: day, study: protein >= ctx.settings.nutrition.reachedFraction * target, value: score });
      }
      return { observations, studyLabel: 'Protéines atteintes', refLabel: 'Protéines sous la cible' };
    },
    sentence: (higher, pct) => LINK_TEXT.proteinRecovery(higher, pct),
    action: (fav) =>
      fav ? 'Garde tes protéines à la cible chaque jour, surtout les jours de séance.' : 'Atteindre tes protéines ne suffit pas : regarde aussi ton sommeil et ta charge.',
  },
  {
    id: 'load-hrv',
    kind: 'ms',
    outcome: { metric: 'hrv', offset: 0 },
    observe: (ctx) => {
      if (!ctx.dailyLoad) return { observations: [], studyLabel: '', refLabel: '' };
      const rows = ctx.days
        .map((day) => ({ day, load: ctx.dailyLoad!.get(addDays(day, -1)) ?? 0, hrv: ctx.nightByDate.get(day)?.hrvMs }))
        .filter((r): r is { day: string; load: number; hrv: number } => r.hrv != null);
      if (rows.length === 0) return { observations: [], studyLabel: '', refLabel: '' };
      const cut = median(rows.map((r) => r.load));
      return {
        observations: rows.map((r) => ({ date: r.day, study: r.load > cut, value: r.hrv })),
        studyLabel: 'Veille chargée',
        refLabel: 'Veille légère',
      };
    },
    sentence: (higher, pct) => LINK_TEXT.loadHrv(higher, pct),
    action: (fav) =>
      fav ? 'Tu absorbes bien tes grosses journées : continue à bien dormir après.' : 'Après une grosse séance, prévois une journée plus légère et un coucher tôt.',
  },
  {
    id: 'steps-sleep',
    kind: 'minutes',
    outcome: { metric: 'sleep', offset: 1 },
    // Pas → sommeil : absent du référentiel des preuves (lot 5b) ; gardé pour la comparaison seulement.
    legacyOnly: true,
    observe: (ctx) => {
      const rows = ctx.days
        .map((day) => ({ day, steps: ctx.steps.get(day), sleep: ctx.nightByDate.get(addDays(day, 1))?.asleepMinutes }))
        .filter((r): r is { day: string; steps: number; sleep: number } => !!r.steps && r.sleep != null);
      if (rows.length === 0) return { observations: [], studyLabel: '', refLabel: '' };
      const cut = median(rows.map((r) => r.steps));
      const rounded = `${Math.round(cut / 500) * 500}`.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
      return {
        observations: rows.map((r) => ({ date: r.day, study: r.steps > cut, value: r.sleep })),
        studyLabel: `Plus de ${rounded} pas`,
        refLabel: `Moins de ${rounded} pas`,
        detail: rounded,
      };
    },
    sentence: (higher, pct, cut) => LINK_TEXT.stepsSleep(cut ?? '', higher, pct),
    action: (fav) =>
      fav ? 'Bouger dans la journée t’aide à dormir : garde tes marches.' : 'Les journées très actives écourtent ta nuit : avance un peu ton coucher ces jours-là.',
  },
];

/** « Alcool » → « alcool » (sauf sigle, « HRV »). */
const lowerFirst = (text: string) => (/^[A-ZÀ-Ý]{2}/.test(text) ? text : text.charAt(0).toLocaleLowerCase('fr') + text.slice(1));

type Outcome = { key: 'hrv' | 'sleep' | 'score'; kind: ValueKind; value: (ctx: Context, nextDay: string) => number | null | undefined };

const BEHAVIOR_OUTCOMES: readonly Outcome[] = [
  { key: 'hrv', kind: 'ms', value: (ctx, next) => ctx.nightByDate.get(next)?.hrvMs },
  { key: 'sleep', kind: 'minutes', value: (ctx, next) => ctx.nightByDate.get(next)?.asleepMinutes },
  { key: 'score', kind: 'score', value: (ctx, next) => computeRecovery(ctx.nights, next, ctx.settings).score },
];

/**
 * Paires d'un comportement du journal (lot 5a) : comportement du jour J → HRV et durée du sommeil
 * de la nuit suivante (celle qui porte la date J+1), score de récupération de J+1.
 * Jours « inconnus » (sans journal) et jours étiquetés exclus. Règles strictes (`strict`).
 */
export function behaviorPairs(behaviors: readonly Pick<Behavior, 'id' | 'name' | 'phrase'>[]): Pair[] {
  return behaviors.flatMap((b) => {
    const name = lowerFirst(b.name.trim());
    // Forme « en phrase » (lot 5a.1) : « les soirs où tu bois de l’alcool ».
    const phrase = behaviorPhrase({ ...b, name: b.name.trim() });
    return BEHAVIOR_OUTCOMES.map(
      (o): Pair => ({
        id: `behavior:${b.id}:${o.key}`,
        kind: o.kind,
        outcome: { metric: o.key, offset: 1 },
        // Lot 5b : plus de paire « comportement → score » (elle refait en partie « comportement → HRV »).
        legacyOnly: o.key === 'score',
        strict: true,
        observe: (ctx) => {
          const log = ctx.behaviorLog ?? new Map();
          const observations: Observation[] = [];
          for (const day of ctx.days) {
            const status = behaviorStatus(log, day, b.id);
            const next = addDays(day, 1);
            if (status === 'unknown' || next > ctx.today) continue;
            const value = o.value(ctx, next);
            if (value == null) continue;
            observations.push({ date: day, study: status === 'yes', value });
          }
          return { observations, studyLabel: `Avec ${name}`, refLabel: `Sans ${name}` };
        },
        sentence: (higher, pct) => {
          if (o.key === 'hrv') return LINK_TEXT.behaviorHrv(phrase, higher, pct);
          if (o.key === 'sleep') return LINK_TEXT.behaviorSleep(phrase, higher, pct);
          return LINK_TEXT.behaviorScore(phrase, higher, pct);
        },
        action: (fav) => LINK_TEXT.behaviorAction(b.name.trim(), fav),
      }),
    );
  });
}

export type Strength = 'strong' | 'moderate' | 'weak';

export type Link = {
  id: string;
  strength: Strength;
  favorable: boolean;
  /** Jours comparés. */
  days: number;
  /** d de Cohen (signé : > 0 si la situation étudiée donne un résultat plus haut). */
  effect: number;
  sentence: string;
  action: string;
  kind: ValueKind;
  study: { label: string; mean: number; count: number };
  reference: { label: string; mean: number; count: number };
};

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

/** Écart-type commun des deux groupes (variances pondérées). */
function pooledSd(a: number[], b: number[]): number {
  const ss = (v: number[]) => {
    const m = mean(v);
    return v.reduce((s, x) => s + (x - m) ** 2, 0);
  };
  const dof = a.length + b.length - 2;
  return dof > 0 ? Math.sqrt((ss(a) + ss(b)) / dof) : 0;
}

/** d de Cohen : (moyenne étudiée − moyenne de référence) ÷ écart-type commun ; null si non calculable. */
export function cohenD(study: number[], reference: number[]): number | null {
  if (study.length < 2 || reference.length < 2) return null;
  const sd = pooledSd(study, reference);
  return sd === 0 ? null : (mean(study) - mean(reference)) / sd;
}

export function strengthOf(effect: number, settings: Settings = SETTINGS): Strength | null {
  const c = settings.correlations;
  const e = Math.abs(effect);
  if (e >= c.strong) return 'strong';
  if (e >= c.moderate) return 'moderate';
  if (e >= c.weak) return 'weak';
  return null;
}

/** Même sens dans la 1re et la 2e moitié de la période (assez de jours par groupe dans chaque moitié) ? */
export function isRegular(
  observations: Observation[],
  overallSign: number,
  settings: Settings = SETTINGS,
  min: number = settings.correlations.minPerGroupPerHalf,
): boolean {
  const sorted = [...observations].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const half = Math.floor(sorted.length / 2);
  return [sorted.slice(0, half), sorted.slice(half)].every((part) => {
    const s = part.filter((o) => o.study).map((o) => o.value);
    const r = part.filter((o) => !o.study).map((o) => o.value);
    if (s.length < min || r.length < min) return false;
    return Math.sign(mean(s) - mean(r)) === overallSign;
  });
}

/** 'not-significant' (lot 5b) : lien retenu d'abord, mais écarté par la correction de Benjamini–Hochberg. */
export type PairStatus = 'shown' | 'not-enough-days' | 'too-weak' | 'irregular' | 'not-significant';

/** Évalue une paire à partir de ses observations ; renvoie le lien s'il est affichable, sinon la raison. */
export function evaluatePair(
  pair: Pick<Pair, 'id' | 'kind' | 'sentence' | 'action' | 'strict'>,
  result: PairResult,
  settings: Settings = SETTINGS,
): { status: PairStatus; link: Link | null } {
  const c = settings.correlations;
  const study = result.observations.filter((o) => o.study).map((o) => o.value);
  const reference = result.observations.filter((o) => !o.study).map((o) => o.value);
  if (result.observations.length < c.minDays || study.length < c.minPerGroup || reference.length < c.minPerGroup) {
    return { status: 'not-enough-days', link: null };
  }
  const effect = cohenD(study, reference);
  const strength = effect === null ? null : strengthOf(effect, settings);
  if (effect === null || strength === null) return { status: 'too-weak', link: null };
  // Comportements : seuil plus strict (beaucoup de paires testées → plus de liens dus au hasard).
  if (pair.strict && Math.abs(effect) < c.behaviorMinEffect) return { status: 'too-weak', link: null };
  const perHalf = pair.strict ? c.behaviorMinPerGroupPerHalf : c.minPerGroupPerHalf;
  if (!isRegular(result.observations, Math.sign(effect), settings, perHalf)) return { status: 'irregular', link: null };

  // Affichage inchangé : moyennes des valeurs brutes (les calculs ci-dessus portent sur l'écart à la norme).
  const rawOf = (o: Observation) => o.raw ?? o.value;
  const ms = mean(result.observations.filter((o) => o.study).map(rawOf));
  const mr = mean(result.observations.filter((o) => !o.study).map(rawOf));
  const higher = ms > mr;
  const pct = mr === 0 ? 0 : Math.round((Math.abs(ms - mr) / Math.abs(mr)) * 100);
  return {
    status: 'shown',
    link: {
      id: pair.id,
      strength,
      favorable: higher,
      days: result.observations.length,
      effect,
      sentence: pair.sentence(higher, pct, result.detail),
      action: pair.action(higher),
      kind: pair.kind,
      study: { label: result.studyLabel, mean: ms, count: study.length },
      reference: { label: result.refLabel, mean: mr, count: reference.length },
    },
  };
}

export type CorrelationReport = {
  /** Liens affichés, du plus fort au plus faible (au plus `maxShown`). */
  links: Link[];
  /** Raison par paire (pour comprendre pourquoi rien ne s'affiche). */
  statuses: Record<string, PairStatus>;
};

/** Petit nombre tiré du nom d'une paire : graine fixe du test de permutation. */
function seedOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Norme glissante de chaque nuit (lot 5b) : moyenne des `normDays` nuits précédentes (au moins
 * `normMinNights`), pour la HRV et la durée du sommeil.
 */
function nightNorms(nights: readonly NightValue[], settings: Settings): Record<'hrv' | 'sleep', Map<string, number>> {
  const c = settings.correlations;
  const sorted = [...nights].sort((a, b) => a.date.localeCompare(b.date));
  const result = { hrv: new Map<string, number>(), sleep: new Map<string, number>() };
  for (const night of sorted) {
    const from = addDays(night.date, -c.normDays);
    const previous = sorted.filter((n) => n.date >= from && n.date < night.date);
    const hrv = previous.map((n) => n.hrvMs).filter((v): v is number => v !== null);
    const sleep = previous.map((n) => n.asleepMinutes);
    if (hrv.length >= c.normMinNights) result.hrv.set(night.date, mean(hrv));
    if (sleep.length >= c.normMinNights) result.sleep.set(night.date, mean(sleep));
  }
  return result;
}

/**
 * Teste toutes les paires sur les 90 derniers jours. `legacy` : ancien calcul (avant le lot 5b : valeurs
 * brutes, toutes les paires, pas de correction des tests multiples), gardé pour la comparaison.
 */
export function findLinks(input: CorrelationInputs, settings: Settings = SETTINGS, options: { legacy?: boolean } = {}): CorrelationReport {
  const c = settings.correlations;
  const legacy = options.legacy ?? false;
  const periods = input.periods ?? [];
  // Jours étiquetés retirés avant tout calcul : ni comme jour J, ni comme nuit suivante.
  const nights = withoutTaggedNights(input.nights, periods);
  const ctx: Context = {
    ...input,
    nights,
    settings,
    legacy,
    nightByDate: new Map(nights.map((n) => [n.date, n])),
    days: Array.from({ length: c.windowDays }, (_, i) => addDays(input.today, -(c.windowDays - 1 - i))).filter(
      (day) => !isTaggedDay(day, periods),
    ),
  };
  // Liste fermée du référentiel : seuls les comportements qui ont une fiche dans docs/PREUVES.md.
  const behaviors = legacy ? (input.behaviors ?? []) : (input.behaviors ?? []).filter((b) => c.evidenceBehaviors.includes(b.id));
  const pairs = [...PAIRS, ...behaviorPairs(behaviors)].filter((p) => legacy || !p.legacyOnly);
  const norms = legacy ? null : nightNorms(nights, settings);

  const statuses: Record<string, PairStatus> = {};
  const tested: { pair: Pair; link: Link | null; p: number }[] = [];
  for (const pair of pairs) {
    let result = pair.observe(ctx);
    // Écart à la norme glissante (HRV, sommeil) ; une nuit sans norme est écartée.
    const metric = pair.outcome.metric;
    if (norms && metric !== 'score') {
      const observations = result.observations.flatMap((o) => {
        const norm = norms[metric].get(addDays(o.date, pair.outcome.offset));
        return norm === undefined ? [] : [{ ...o, raw: o.value, value: o.value - norm }];
      });
      result = { ...result, observations };
    }
    const { status, link } = evaluatePair(pair, result, settings);
    statuses[pair.id] = status;
    if (legacy || status === 'not-enough-days') {
      if (link) tested.push({ pair, link, p: 0 });
      continue;
    }
    const study = result.observations.filter((o) => o.study).map((o) => o.value);
    const reference = result.observations.filter((o) => !o.study).map((o) => o.value);
    tested.push({ pair, link, p: permutationTest(study, reference, { permutations: c.permutations, seed: seedOf(pair.id) }) });
  }
  // Correction de Benjamini–Hochberg sur l'ensemble des paires testées (lot 5b).
  const keep = legacy ? tested.map(() => true) : benjaminiHochberg(tested.map((t) => t.p), c.fdrQ);
  const links: Link[] = [];
  tested.forEach((t, i) => {
    if (!t.link) return;
    if (keep[i]) links.push(t.link);
    else statuses[t.pair.id] = 'not-significant';
  });
  links.sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));
  return { links: links.slice(0, c.maxShown), statuses };
}
