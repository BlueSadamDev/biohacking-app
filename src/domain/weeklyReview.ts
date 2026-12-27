// Coach IA (lot 4, étape C4) : bilan de la semaine.
// L'app décide ce qui a marché et ce qui coince (règles `coach.weekly` de settings.ts) et écrit les
// chiffres utilisés (repliés sur la carte) ; le modèle écrit la phrase de synthèse et 2 actions ciblées
// sur ce qui coince, contrôlées comme tout conseil. Si seules ses actions manquent ou sont refusées : sa
// synthèse avec les actions de l'app (décembre 2026). En cas d'échec complet : synthèse et actions de l'app.

import { fr, type CoachContext, type CoachSection } from './coachContext';
import { weeklyActionCount, type CoachTask } from './coachPrompt';
import { WEEKLY_ACTION } from './coachGuard';
import { runCoach, type CoachModel, type CoachOutcome } from './coachRun';
import { addDays, startOfWeek } from './dates';
import { SETTINGS, type Settings, type WeeklyRule } from './settings';
import type { SportWeek } from './sportWeek';
import { weeklySynthesis } from './texts/coach';
import { countOf, joinList } from './texts/common';
import { plainText } from './texts/markup';
import { loadComparison } from './texts/today';

export type WeeklyItem = { section: string; text: string; action: string; why: string; question?: string; followUp?: string };

export type WeeklyReview = {
  /** Lundi et dimanche de la semaine couverte. */
  weekStart: string;
  weekEnd: string;
  synthesis: string;
  /** Lot 8 : titre du bilan écrit par l'app ; absent des anciens bilans, rédigés par le modèle. */
  headline?: string;
  /** Remarque dite, pour ne pas la répéter le dimanche suivant. */
  remark?: { key: string; value: number } | null;
  actions: string[];
  worked: string[];
  stuck: string[];
  /** Chiffres utilisés, écrits par l'app (repliés sur la carte). */
  facts: string[];
  /**
   * 'model' : synthèse écrite par le modèle (contrôlée), avec ses actions ou, si elles manquent, celles de
   * l'app ; 'app' : repli complet de l'app.
   */
  source: 'model' | 'app';
  createdMs: number;
  /**
   * Lot 5b : 'week' : bilan du dimanche (référence) ; 'on-demand' : « Relancer le bilan », sur les 7 jours
   * jusqu'au moment de la rédaction (weekStart / weekEnd = période couverte), provisoire.
   */
  kind?: 'week' | 'on-demand';
  /** Lot 8 : partie « Sport », écrite par l'app ; son action est la première de `actions` (relief balisé). */
  sport?: SportWeek | null;
};

/** Semaine à faire : la semaine en cours le dimanche, sinon la dernière semaine terminée. */
export function weekToReview(today: string): { weekStart: string; weekEnd: string } {
  const monday = startOfWeek(today);
  const sunday = addDays(monday, 6);
  if (today === sunday) return { weekStart: monday, weekEnd: sunday };
  return { weekStart: addDays(monday, -7), weekEnd: addDays(monday, -1) };
}

/** Un bilan est dû s'il n'existe pas encore pour la semaine à faire. */
export function isReviewDue(today: string, latestWeekStart: string | null): boolean {
  return latestWeekStart === null || latestWeekStart < weekToReview(today).weekStart;
}

function matches(rule: WeeklyRule, section: CoachSection | undefined): boolean {
  if (!section?.available) return false;
  const v = section.values[rule.field];
  if (v === undefined || v === null) return false;
  switch (rule.op) {
    case 'eq':
      return v === rule.value;
    case 'in':
      return Array.isArray(rule.value) && rule.value.includes(v as string | number | boolean);
    case 'gt':
      return typeof v === 'number' && v > (rule.value as number);
    case 'lte':
      return typeof v === 'number' && v <= (rule.value as number);
  }
}

/** Ce qui a marché et ce qui coince, d'après les verdicts du résumé (une règle par rubrique et valeur). */
export function weekStatus(context: CoachContext, settings: Settings = SETTINGS): { worked: WeeklyItem[]; stuck: WeeklyItem[] } {
  const w = settings.coach.weekly;
  const seen = new Set<string>();
  const worked: WeeklyItem[] = [];
  const stuck: WeeklyItem[] = [];
  for (const rule of w.rules) {
    const key = `${rule.section}.${rule.field}`;
    if (seen.has(key)) continue;
    if (!matches(rule, context.sections.find((s) => s.key === rule.section))) continue;
    seen.add(key);
    const item = { section: rule.section, text: rule.text, action: rule.action, why: rule.why, question: rule.question, followUp: rule.followUp };
    (rule.kind === 'worked' ? worked : stuck).push(item);
  }
  return { worked: worked.slice(0, w.maxItems), stuck: stuck.slice(0, w.maxItems) };
}

/** Chiffre court d'une rubrique, pour les « Chiffres utilisés » (écrit par l'app, depuis les valeurs du résumé). */
function shortFact(s: CoachSection): string | null {
  const v = s.values;
  switch (s.key) {
    case 'sleep':
      return typeof v.hours7d === 'number' ? `sommeil ${fr(v.hours7d)} h par nuit` : null;
    case 'hrv':
      return typeof v.ms7d === 'number' ? `HRV ${v.ms7d} ms` : null;
    case 'recovery':
      return typeof v.mean7d === 'number' ? `récupération ${v.mean7d} sur 100 en moyenne` : null;
    case 'load':
      return typeof v.ratio === 'number' ? `charge de la semaine : ${plainText(loadComparison(v.ratio))}` : null;
    case 'zone2':
      return typeof v.zone2Minutes === 'number' ? `endurance douce (zone 2) : ${v.zone2Minutes} min sur les ${v.zone2Target} visées` : null;
    case 'nutrition': {
      if (typeof v.proteinDaysBelow7d !== 'number' || typeof v.proteinDaysKnown7d !== 'number') return null;
      const reached = v.proteinDaysKnown7d - v.proteinDaysBelow7d;
      return `protéines dans la cible ${reached} jour${reached > 1 ? 's' : ''} sur ${v.proteinDaysKnown7d} avec repas`;
    }
    case 'strength': {
      const parts = (['squat', 'bench', 'deadlift'] as const)
        .filter((e) => typeof v[`${e}Kg`] === 'number')
        .map((e) => `${{ squat: 'squat', bench: 'développé couché', deadlift: 'soulevé de terre' }[e]} ${v[`${e}Kg`]} kg`);
      return parts.length ? parts.join(', ') : null;
    }
    default:
      return null;
  }
}

/** Chiffres utilisés : ceux des rubriques citées dans ce qui a marché ou ce qui coince. */
export function weeklyFacts(context: CoachContext, items: WeeklyItem[]): string[] {
  const keys = [...new Set(items.map((i) => i.section))];
  return keys
    .map((k) => context.sections.find((s) => s.key === k))
    .map((s) => (s ? shortFact(s) : null))
    .filter((f): f is string => !!f);
}

/**
 * Points de « Ce qui a marché » / « Ce qui coince » à afficher sous la synthèse : ceux qu'elle ne dit pas
 * déjà mot pour mot (le bilan écrit par l'app reprend exactement ces points ; audit de décembre 2026).
 */
export function itemsNotInSynthesis(items: readonly string[], synthesis: string): string[] {
  const said = synthesis.toLocaleLowerCase('fr-FR');
  return items.filter((i) => !said.includes(i.trim().toLocaleLowerCase('fr-FR')));
}


/**
 * Sépare le conseil du modèle en synthèse et actions numérotées. Synthèse : les premières phrases
 * hors actions (au plus `weeklySynthesisSentences`), sans les phrases d'annonce (« Voici… », « … : »).
 */
export function parseWeeklyAnswer(text: string, settings: Settings = SETTINGS): { synthesis: string; actions: string[] } {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const actions = lines.filter((l) => WEEKLY_ACTION.test(l)).map((l) => l.replace(WEEKLY_ACTION, '').trim());
  // Points de suspension au milieu d'une phrase (« Ta semaine… a été ») : retirés, ils couperaient la phrase.
  const prose = lines
    .filter((l) => !WEEKLY_ACTION.test(l) && !/^voici\b/i.test(l))
    .join(' ')
    .replace(/\s*(\.\.\.|…)\s*(?=\p{Ll})/gu, ' ');
  // Phrases (terminées par . ! ? ou :) ; les phrases d'annonce finissent par « : ».
  const sentences = (prose.match(/[^.!?:]+[.!?:]+/g) ?? []).map((s) => s.trim()).filter((s) => !s.endsWith(':'));
  const synthesis = sentences.slice(0, settings.coach.generation.weeklySynthesisSentences).join(' ');
  return { synthesis, actions };
}

/**
 * Repli écrit par l'app : des phrases (ce qui a marché, puis « En revanche, » ce qui coince) et deux
 * actions (corriger ce qui coince d'abord, puis garder ce qui a marché). Les textes des règles sont
 * des propositions en minuscules (« ton sommeil atteint la durée visée », lot 5a.1).
 */
export function fallbackWeekly(worked: WeeklyItem[], stuck: WeeklyItem[], settings: Settings = SETTINGS): { synthesis: string; actions: string[] } {
  const max = settings.coach.generation.weeklyMaxActions;
  const synthesis = weeklySynthesis(
    worked.map((w) => w.text),
    stuck.map((s) => s.text),
    joinList,
  );
  const actions = [...stuck, ...worked].map((i) => i.action).filter(Boolean).slice(0, max);
  return { synthesis, actions: actions.length ? actions : ['Garde ton rythme actuel la semaine prochaine.'] };
}

/**
 * Période particulière de la semaine (lot 5a) : mentionnée à part, dans « Ce qui coince », mais jamais
 * comptée comme un échec (ni dans la synthèse de repli, ni dans les actions demandées au modèle).
 */
export function periodNote(context: CoachContext, settings: Settings = SETTINGS): string | null {
  const v = context.sections.find((s) => s.key === 'period')?.values;
  const days = v?.excludedDays7d;
  if (typeof days !== 'number' || days === 0) return null;
  const type = typeof v?.current === 'string' ? v.current : null;
  const label =
    type && type in settings.periods.labels ? ` (${settings.periods.labels[type as keyof Settings['periods']['labels']].toLowerCase()})` : '';
  return `une période particulière${label} a mis ${countOf(days, 'jour')} à part, sans compter comme un échec`;
}

/** Rédige le bilan de la semaine `week` à partir du résumé (construit pour le dimanche de cette semaine). */
export async function runWeeklyReview(
  model: CoachModel,
  context: CoachContext,
  week: { weekStart: string; weekEnd: string },
  onText: (text: string) => void = () => undefined,
  nowMs: number = Date.now(),
  settings: Settings = SETTINGS,
  sport: SportWeek | null = null,
): Promise<{ review: WeeklyReview; outcome: CoachOutcome }> {
  const { worked, stuck } = weekStatus(context, settings);
  // Une action pour le sport (app), une pour le reste (modèle) ; sans action sport, deux actions du modèle.
  const rest = [...stuck, ...worked].find((i) => settings.coach.weekly.restSections.includes(i.section) && i.section !== sport?.covers);
  const task: CoachTask = {
    kind: 'weekly',
    worked: worked.map((w) => w.text),
    stuck: stuck.map((s) => s.text),
    sections: [...new Set([...stuck, ...worked].map((i) => i.section))],
    // Une raison par point (sans doublon : les trois exercices qui progressent partagent la même).
    reasons: [...new Set([...worked, ...stuck].map((i) => i.why))],
    ...(sport?.action && { rest: rest?.text ?? null }),
  };
  const outcome = await runCoach(model, context, task, onText, settings);
  // Réponse acceptée, ou (repli) dernier essai refusé seulement pour ses actions : sa synthèse est gardée.
  const modelText = outcome.kind === 'answer' ? outcome.text : outcome.kind === 'fallback' ? outcome.salvaged : undefined;
  const parsed = modelText ? parseWeeklyAnswer(modelText, settings) : null;
  const app = fallbackWeekly(worked, stuck, settings);
  const usable = !!parsed?.synthesis;
  const wanted = weeklyActionCount(task, settings);
  const fullActions = usable && parsed.actions.length === wanted;
  let actions = fullActions ? parsed.actions : app.actions;
  if (sport?.action) {
    const written = fullActions ? parsed.actions[0] : undefined;
    const safe = written && !new RegExp(settings.coach.weekly.sportWords, 'i').test(written);
    actions = [sport.action, ...(rest ? [safe ? written : rest.action] : [])];
  }
  const note = periodNote(context, settings);
  return {
    outcome,
    review: {
      ...week,
      synthesis: usable ? parsed.synthesis : app.synthesis,
      actions,
      worked: worked.map((w) => w.text),
      stuck: [...stuck.map((s) => s.text), ...(note ? [note] : [])],
      facts: weeklyFacts(context, [...stuck, ...worked]),
      source: usable ? 'model' : 'app',
      createdMs: nowMs,
      kind: 'week',
      // La rubrique de la deuxième action est gardée avec la partie Sport, pour le bilan suivant.
      sport: sport?.action && sport.follow ? { ...sport, follow: { ...sport.follow, rest: rest ? (rest.section as 'sleep' | 'nutrition') : null } } : sport,
    },
  };
}
