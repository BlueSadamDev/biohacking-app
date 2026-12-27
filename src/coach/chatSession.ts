// Coach IA : questions tapées de l'onglet Coach (lot 8 ; docs/BILAN_SEMAINE_TEXTES.md, partie 9).
// L'app reconnaît la question et écrit la réponse. Seulement quand elle ne la reconnaît pas, le modèle est chargé pour
// choisir un sujet dans une liste fermée : il ne rédige rien. Gardé tant que l'onglet est affiché, puis libéré.

import { loadExchanges, saveExchange } from '@/db/coachMessages';
import { recordCoachRun } from '@/db/coachRuns';
import { loadReviewData } from '@/db/sportReviewData';
import type { CoachExchange } from '@/domain/coachQuestions';
import { addDays, dayKey } from '@/domain/dates';
import { answerFromChoice, classifierPrompt, freeAnswer, unknownAnswer, type FreeAnswer, type FreeInput } from '@/domain/freeQuestions';
import { SETTINGS } from '@/domain/settings';

import { loadCoachContext } from './contextLoader';
import { LlamaCoachModel } from './llamaModel';
import { getInstalledModel } from './modelStore';

/** Version de développement : le choix brut du modèle pour la dernière question. */
export let lastChatRejections: string[] = [];

export class ChatSession {
  private model: LlamaCoachModel | null = null;
  private loaded = false;
  private running = false;
  private closing = false;

  /** Pose une question au coach, enregistre l'échange et le renvoie (null si une réponse est déjà en cours). */
  async ask(question: string, now: Date = new Date()): Promise<CoachExchange | null> {
    if (this.running) return null;
    this.running = true;
    this.closing = false;
    lastChatRejections = [];
    try {
      const today = dayKey(now);
      const [context, data, recent] = await Promise.all([
        loadCoachContext(now),
        loadReviewData(addDays(today, -SETTINGS.coach.questions.historyDays), now),
        loadExchanges(),
      ]);
      const previous = [...recent].reverse().find((e) => dayKey(e.createdMs) === today)?.question ?? null;
      const input: FreeInput = { context, data, previous, now };
      let answer: FreeAnswer | null = freeAnswer(question, input);
      let stopped = false;
      if (!answer) {
        const chosen = await this.classify(question);
        stopped = chosen === 'stopped';
        answer = chosen === null || chosen === 'stopped' ? unknownAnswer(question) : answerFromChoice(chosen.text, question, input);
      }
      const exchange: CoachExchange = {
        id: `${now.getTime()}`,
        createdMs: now.getTime(),
        question,
        answer: stopped ? '' : answer.text,
        facts: stopped ? [] : answer.facts,
        kind: stopped ? 'stopped' : answer.unknown ? 'unknown' : 'answer',
      };
      // Un modèle arrêté ne génère plus rien : on le libère, il sera rechargé à la prochaine question.
      if (stopped) await this.release();
      await saveExchange(exchange);
      return exchange;
    } finally {
      this.running = false;
      // Onglet quitté pendant la réponse : on libère maintenant que la génération est terminée.
      if (this.closing) await this.release();
    }
  }

  /** Le numéro choisi par le modèle ; null sans modèle installé ou s'il échoue. */
  private async classify(question: string): Promise<{ text: string } | 'stopped' | null> {
    const installed = getInstalledModel();
    if (!installed) return null;
    const startedMs = Date.now();
    try {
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
      const { system, user } = classifierPrompt(question);
      const res = await model.generate(system, user, SETTINGS.coach.questions.classifierTokens, () => undefined);
      if (res.stopped) return 'stopped';
      lastChatRejections = [`choix du modèle : ${res.text}`];
      await recordCoachRun({
        startedMs,
        model: installed.label,
        task: 'question',
        result: /[1-9]/.test(res.text) ? 'first-try' : 'fallback',
        attempts: 1,
        totalMs: Date.now() - startedMs,
      }).catch(() => undefined);
      return { text: res.text };
    } catch {
      await this.release();
      return null;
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
