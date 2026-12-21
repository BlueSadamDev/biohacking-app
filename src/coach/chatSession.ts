// Coach IA (lot 4, étape C6) : questions libres de l'onglet Coach.
// Le modèle est chargé à la première question, gardé tant que l'onglet est affiché, puis libéré
// (release) quand on le quitte. Chaque question est traitée à part (pas de mémoire des précédentes).

import { saveExchange } from '@/db/coachMessages';
import { recordCoachRun } from '@/db/coachRuns';
import { describeProblem } from '@/domain/coachGuard';
import { questionTask, type CoachExchange } from '@/domain/coachQuestions';
import { coachRunResult } from '@/domain/coachRuns';
import { appAnswer } from '@/domain/coachPrompt';
import { runCoach, type CoachOutcome } from '@/domain/coachRun';

import { loadCoachContext } from './contextLoader';
import { LlamaCoachModel } from './llamaModel';
import { getInstalledModel } from './modelStore';

/**
 * Raisons des refus de la dernière question (affichées seulement dans la version de développement),
 * sans les chiffres écrits par le modèle : ils pourraient reprendre une vraie valeur de santé.
 */
export let lastChatRejections: string[] = [];

export class ChatSession {
  private model: LlamaCoachModel | null = null;
  private loaded = false;
  private running = false;
  private closing = false;

  /** Pose une question au coach, enregistre l'échange et le renvoie (null sans modèle installé). */
  async ask(question: string, onText: (text: string) => void, now: Date = new Date()): Promise<CoachExchange | null> {
    const installed = getInstalledModel();
    if (!installed || this.running) return null;
    this.running = true;
    this.closing = false;
    try {
      // Attente vue par l'utilisateur, chargement du modèle compris (première question).
      const startedMs = Date.now();
      const context = await loadCoachContext(now);
      const task = questionTask(context, question);
      // Réponse écrite par l'app (hors sujet, chiffre manquant) : inutile de charger le modèle.
      const direct = appAnswer(context, task);
      let out: Pick<CoachOutcome, 'kind' | 'text' | 'facts' | 'rejections' | 'rejectedTexts' | 'removed'>;
      if (direct) {
        out = { kind: 'fallback', text: direct.text, facts: direct.facts, rejections: [], rejectedTexts: [], removed: [] };
      } else {
        // Modèle libéré par l'app entre deux questions (app passée en arrière-plan) : on en recharge un.
        if (this.model?.interrupted) await this.release();
        if (!this.model) {
          // Référence gardée avant le chargement : « Arrêter » pendant le chargement est pris en compte.
          this.model = new LlamaCoachModel(installed.uri);
          this.loaded = false;
        }
        const model = this.model;
        if (!this.loaded) {
          await model.load();
          this.loaded = true;
        }
        const outcome = await runCoach(model, context, task, onText);
        out = outcome;
        if (outcome.attempts > 0) {
          await recordCoachRun({
            startedMs,
            model: installed.label,
            task: 'question',
            result: coachRunResult(outcome),
            attempts: outcome.attempts,
            totalMs: Date.now() - startedMs,
          });
        }
      }
      // Version de développement : raisons et textes refusés, chaque chiffre masqué.
      lastChatRejections = out.rejections.map((r, i) => {
        const reasons = r.map((p) => (p.kind === 'number' ? 'chiffre écrit par le modèle' : describeProblem(p))).join(' ; ');
        const refused = (out.rejectedTexts[i] ?? '').replace(/\d/g, '•');
        return `essai ${i + 1} : ${reasons}\n« ${refused} »`;
      });
      // Phrases retirées de la réponse affichée (chiffres masqués).
      for (const r of out.removed) {
        const reason = r.problem.kind === 'number' ? 'chiffre écrit par le modèle' : describeProblem(r.problem);
        lastChatRejections.push(`phrase retirée (${reason}) :\n« ${r.sentence.replace(/\d/g, '•')} »`);
      }
      const exchange: CoachExchange = {
        id: `${now.getTime()}`,
        createdMs: now.getTime(),
        question,
        answer: out.text,
        facts: out.facts,
        kind: out.kind,
      };
      if (out.kind === 'stopped') {
        // Un modèle arrêté ne génère plus rien : on le libère, il sera rechargé à la prochaine question.
        await this.release();
      }
      await saveExchange(exchange);
      return exchange;
    } finally {
      this.running = false;
      // Onglet quitté pendant la réponse : on libère maintenant que la génération est terminée.
      if (this.closing) await this.release();
    }
  }

  /** Sortie de l'onglet : arrête la génération en cours, puis libère le modèle (après l'arrêt). */
  async close(): Promise<void> {
    if (this.running) {
      this.closing = true;
      await this.stop();
    } else {
      await this.release();
    }
  }

  async stop(): Promise<void> {
    await this.model?.stop();
  }

  /** Libère le modèle (à la sortie de l'onglet Coach). */
  async release(): Promise<void> {
    const model = this.model;
    this.model = null;
    this.loaded = false;
    await model?.release().catch(() => undefined);
  }
}
