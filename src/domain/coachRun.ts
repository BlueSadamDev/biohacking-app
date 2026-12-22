// Coach IA (lot 4, étape C3) : une demande au coach, avec ses garde-fous.
// Le constat chiffré est écrit par l'app (toujours juste) ; le modèle écrit le conseil.
// 1re génération → contrôle (les phrases fautives sont retirées) ; si refusée, seconde chance avec la raison du refus ;
// si encore refusée, conseil de repli (le constat reste affiché). Le bilan garde de côté le dernier essai refusé
// seulement pour son nombre d'actions : sa synthèse, contrôlée, peut encore servir (décembre 2026).
// Le modèle est passé en paramètre : llama.rn dans l'app, un modèle simulé dans les tests.

import type { CoachContext } from './coachContext';
import { checkAnswer, describeProblem, sanitize, type GuardProblem, type GuardRemoval } from './coachGuard';
import { nearestAnswer } from './coachAnswers';
import { appAnswer, buildUserMessage, COACH_SYSTEM_PROMPT, factLines, fallbackAdvice, questionTopics, type CoachTask } from './coachPrompt';
import { SETTINGS, type Settings } from './settings';

/** Ce que l'app attend d'un modèle de langage local. */
export interface CoachModel {
  generate(
    system: string,
    user: string,
    maxTokens: number,
    onText: (text: string) => void,
  ): Promise<{ text: string; stopped: boolean }>;
}

export type CoachOutcome = {
  /** 'answer' : conseil du modèle accepté ; 'fallback' : conseil de repli ; 'stopped' : arrêté par l'utilisateur. */
  kind: 'answer' | 'fallback' | 'stopped';
  /** Conseil affiché (explication et action). */
  text: string;
  /** Constat écrit par l'app (« Chiffres utilisés »), affiché sous le conseil. */
  facts: string[];
  /** Générations faites (0 à maxAttempts). */
  attempts: number;
  /** Raisons des refus, dans l'ordre des essais. */
  rejections: GuardProblem[][];
  /** Textes refusés, dans l'ordre des essais (affichés seulement dans la version de développement). */
  rejectedTexts: string[];
  /** Phrases retirées de la réponse acceptée (affichées seulement dans la version de développement). */
  removed: GuardRemoval[];
  /**
   * Bilan en repli : dernier essai refusé seulement parce qu'il manquait des actions, déjà réparé par le
   * contrôle (sa synthèse est utilisable avec les actions de l'app).
   */
  salvaged?: string;
};

export async function runCoach(
  model: CoachModel,
  context: CoachContext,
  task: CoachTask,
  onText: (text: string) => void = () => undefined,
  settings: Settings = SETTINGS,
): Promise<CoachOutcome> {
  const g = settings.coach.generation;
  // L'app répond elle-même quand elle sait que le modèle ne peut pas bien répondre (hors sujet, chiffre manquant).
  const direct = appAnswer(context, task, settings);
  if (direct) {
    return { kind: 'fallback', text: direct.text, facts: direct.facts, attempts: 0, rejections: [], rejectedTexts: [], removed: [] };
  }
  const facts = factLines(context, task, settings);
  const base = buildUserMessage(context, task, settings);
  const rejections: GuardProblem[][] = [];
  const rejectedTexts: string[] = [];
  let user = base;
  let salvaged: string | undefined;

  // Le bilan de la semaine (plus long, une fois par semaine) a droit à un essai de plus.
  const maxAttempts = task.kind === 'weekly' ? g.weeklyMaxAttempts : g.maxAttempts;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    onText('');
    const res = await model.generate(COACH_SYSTEM_PROMPT, user, g.maxTokens, onText);
    const check = checkAnswer(res.text, context, task, settings);
    if (res.stopped) {
      // Arrêt demandé : on garde le début de réponse seulement s'il passe le contrôle (une réponse coupée
      // n'a pas encore sa ligne « Action : », ce manque seul ne la fait pas refuser).
      const problems = check.problems.filter((p) => p.kind !== 'no-action');
      const ok = problems.length === 0;
      return {
        kind: 'stopped',
        text: ok ? check.text : '',
        facts,
        attempts: attempt,
        rejections: ok ? rejections : [...rejections, problems],
        rejectedTexts: ok ? rejectedTexts : [...rejectedTexts, sanitize(res.text)],
        removed: ok ? check.removed : [],
      };
    }
    if (check.ok) {
      return { kind: 'answer', text: check.text, facts, attempts: attempt, rejections, rejectedTexts, removed: check.removed };
    }
    if (task.kind === 'weekly' && check.problems.every((p) => p.kind === 'action-count')) salvaged = check.text;
    rejections.push(check.problems);
    rejectedTexts.push(sanitize(res.text));
    user = `${base}\n\nTa réponse précédente a été refusée : ${check.problems
      .map(describeProblem)
      .join(' ; ')}. Réécris-la en respectant strictement les consignes, sans aucun chiffre.`;
  }

  // Question tapée : la réponse écrite la plus proche du sujet, annoncée comme telle, plutôt qu'un aveu d'échec.
  const nearest = task.kind === 'question' ? nearestAnswer(context, questionTopics(task, settings), settings) : null;
  if (nearest) {
    return { kind: 'fallback', text: nearest.text, facts: nearest.facts, attempts: maxAttempts, rejections, rejectedTexts, removed: [] };
  }
  return { kind: 'fallback', text: fallbackAdvice(task), facts, attempts: maxAttempts, rejections, rejectedTexts, removed: [], salvaged };
}
