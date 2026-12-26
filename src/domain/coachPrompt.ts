// Coach IA (lot 4, étape C3) : partage des rôles entre l'app et le modèle.
// - L'app écrit le CONSTAT : les lignes du résumé chiffré utiles à la demande, toujours justes
//   (affichées sous la réponse, « Chiffres utilisés »).
// - Le modèle n'écrit que l'EXPLICATION et l'ACTION, sans aucun chiffre, à partir de ce constat.

import type { AlertTheme } from './alerts';
import type { CoachContext, CoachSection, SectionKey } from './coachContext';
import { SETTINGS, type Settings } from './settings';
import { answerFor, answerIdFor, missingAnswer, type AppAnswer } from './coachAnswers';
import { COACH_TOPICS } from './coachResearch';

/** Ce qu'on demande au coach. */
export type CoachTask =
  /** Bilan : `worked` / `stuck` = ce qui a marché et ce qui coince, décidés par l'app (étape C4). */
  | {
      kind: 'weekly';
      worked?: string[];
      stuck?: string[];
      sections?: string[];
      reasons?: string[];
      /** Lot 8 : l'app a déjà écrit l'action sport. Point visé par l'action du modèle ; null : aucune action à écrire. */
      rest?: string | null;
    }
  | { kind: 'why-alert'; title: string; theme: AlertTheme }
  | { kind: 'why-link'; sentence: string }
  /**
   * Carte de « Ce que tes données montrent » (lot 5c) : `facts` = constat, fourchette et certitude écrits
   * par l'app ; `research` = « Ce que dit la recherche » de la fiche, sans chiffre (coachResearch.ts).
   * Lot 5e : `experiment` = résultat d'une expérience tirée au sort (rappel adapté : pas une preuve).
   */
  | { kind: 'why-insight'; facts: string[]; research: string; experiment?: boolean }
  | {
      kind: 'question';
      text: string;
      /** Décembre 2026 : verdicts de l'app sur les rubriques de la question, et leurs raisons (comme le bilan). */
      worked?: string[];
      stuck?: string[];
      reasons?: string[];
    };

export const COACH_SYSTEM_PROMPT = [
  "Tu es le coach de l'application Aube. Tu réponds en français, en tutoyant, avec des phrases courtes.",
  "L'utilisateur voit déjà ses chiffres dans l'app : tu ne les recopies pas et tu n'écris AUCUN chiffre.",
  'Tu expliques simplement ce que veulent dire ses chiffres, en respectant les verdicts (« sous la cible » reste « sous la cible »), puis tu proposes une action concrète.',
  'Tu ne parles que du sujet de la demande, en t’adressant directement à lui.',
  "Tu ne poses jamais de diagnostic médical. Tu ne conseilles de consulter que s'il est écrit qu'une alerte revient souvent.",
  "Si ses chiffres ne permettent pas de répondre, tu dis « je ne sais pas ».",
  "Tu ne parles que de ce que l'app mesure : sommeil (durée), récupération, HRV, fréquence cardiaque au repos, entraînement, nutrition, force, poids, masse grasse, tour de taille, écran du soir, heure de coucher, durée du jour, expériences de l'utilisateur, cible d'effort du jour, programme en cours.",
  "La masse grasse d'une balance est une estimation, et le tour de taille une mesure mensuelle : tu ne conclus jamais à du muscle ou de la graisse d'après une seule mesure, et tu ne parles de changement que si le résumé en signale un.",
  "Un lien observé n'est jamais une preuve de cause : tu écris « semble », « d'après tes données », jamais « prouve » ni « à cause de ».",
  "Tu parles à l'utilisateur en le tutoyant (« tu », « ton », « ta »), jamais à la première personne (« je dors », « ma récupération »).",
  "Pas d'emoji, pas de formule de politesse à la fin.",
].join('\n');

/** Actions que le modèle doit écrire dans le bilan. */
export const weeklyActionCount = (task: CoachTask, settings: Settings = SETTINGS): number =>
  task.kind !== 'weekly' || task.rest === undefined ? settings.coach.generation.weeklyMaxActions : task.rest === null ? 0 : 1;

/** Demande et format attendu, pour chaque tâche. */
function request(task: CoachTask, settings: Settings): string {
  switch (task.kind) {
    case 'weekly': {
      const n = settings.coach.generation.weeklyMaxActions;
      const sentences = settings.coach.generation.weeklySynthesisSentences;
      const stuck = task.stuck?.length ?? 0;
      const target =
        stuck >= n
          ? 'Elles visent ce qui coince.'
          : stuck > 0
            ? 'La première vise ce qui coince, la seconde aide à garder ce qui a marché.'
            : 'Elles aident à garder ce qui a marché.';
      // Décembre 2026 : l'exemple « Ta semaine… » était recopié tel quel, et les actions écrites en phrases
      // libres au futur, sans numéro (bilan refusé) : format montré ligne par ligne, verbe à l'impératif.
      const format = Array.from({ length: n }, (_, i) => `${i + 1}. …`).join('\n');
      const concrete =
        "Elle commence par un verbe à l'impératif, jamais au futur. N'écris aucun chiffre, même pour une durée ou une quantité : écris par exemple « Couche-toi un peu plus tôt », pas « Couche-toi 30 minutes plus tôt ».";
      const actions =
        task.rest === null
          ? ["N'écris aucune action : l'app l'a déjà écrite."]
          : task.rest !== undefined
            ? [
                `Puis écris une seule action pour la semaine prochaine, sur une ligne qui commence par « 1. ». Elle porte seulement sur ce point : « ${task.rest} ». Ne parle pas d'entraînement dans cette action : l'app a déjà écrit celle du sport.`,
                `L'action est concrète : elle dit quoi faire et à quel moment de la semaine. ${concrete}`,
              ]
            : [
                `Puis écris exactement ${n} actions pour la semaine prochaine, une par ligne, numérotées comme ceci :\n${format}\n${target}`,
                `Chaque action est concrète : elle dit quoi faire et à quel moment de la semaine. ${concrete}`,
              ];
      return [
        // Décembre 2026 (banc d'essai avec Gemma 4 E2B et LFM2.5) : avec deux phrases, synthèse trop courte et
        // creuse (« Cela impacte ta récupération ») ; sans rien qui ait marché, « d'abord ce qui a marché » faisait
        // inventer une réussite. Une phrase par point, avec sa raison écrite par l'app, dans la même phrase.
        `Fais le bilan de ma semaine. Commence directement par une synthèse d'au plus ${sentences} phrases bien rédigées, qui s'adressent à moi en me tutoyant, au présent ou au passé composé : une phrase par point, qui dit le point et, dans la même phrase, pourquoi il compte, en t'appuyant seulement sur les raisons données plus haut. ${
          task.worked?.length
            ? "Commence par ce qui a marché, puis chaque point de ce qui coince."
            : "Rien n'a été jugé réussi cette semaine : n'invente aucune réussite et parle de chaque point de ce qui coince."
        } Respecte les verdicts : ce qui coince n'est jamais présenté comme positif.`,
        ...actions,
      ].join(' ');
    }
    case 'why-alert':
      return `Explique simplement pourquoi j'ai reçu l'alerte « ${task.title} », en 2 phrases au plus, puis une ligne « Action : … ».`;
    case 'why-link':
      return `Explique simplement ce lien observé : « ${task.sentence} », en 2 phrases au plus, en rappelant qu'un lien n'est pas une preuve de cause, puis une ligne « Action : … ».`;
    case 'why-insight':
      if (task.experiment) {
        return "Explique simplement ce résultat de mon expérience, en 2 phrases au plus, en t'appuyant seulement sur ce que dit la recherche, sans inventer d'autre explication, et en rappelant qu'un résultat d'expérience vaut pour moi, sur cette période, et n'est pas une preuve, puis une ligne « Action : … ».";
      }
      return "Explique simplement ce résultat de mes données, en 2 phrases au plus, en t'appuyant seulement sur ce que dit la recherche, sans inventer d'autre explication, et en rappelant qu'un lien n'est pas une preuve de cause, puis une ligne « Action : … ».";
    case 'question':
      // Décembre 2026 : « Oui. » répondait à « Comment… ? », une baisse de charge était dite bénéfique, et
      // l'action manquait ou parlait d'autre chose.
      return [
        `« ${task.text.trim()} »`,
        'Réponds uniquement sur le sujet de cette question, sans titre ni numéro, en trois lignes :',
        isOpenQuestion(task.text, settings)
          ? 'd’abord une réponse directe à la question, sans commencer par oui ni non, qui respecte les verdicts donnés plus haut ;'
          : 'd’abord une réponse directe (oui, non ou en partie) qui respecte les verdicts donnés plus haut ;',
        'ensuite pourquoi c’est important, en t’appuyant sur les raisons données plus haut s’il y en a ;',
        'enfin une ligne « Action : … » qui répond à la question et commence par un verbe à l’impératif.',
        'Ce qui coince n’est jamais présenté comme positif.',
      ].join(' ');
  }
}

/** Question ouverte (« Comment… ? », « Pourquoi… ? ») : sa réponse ne commence pas par oui ou non. */
export function isOpenQuestion(text: string, settings: Settings = SETTINGS): boolean {
  // Apostrophe droite tapée au clavier ramenée à l'apostrophe typographique des réglages.
  const clean = text.trim().toLowerCase().replace(/'/g, '’');
  const first = clean.split(/[\s’-]+/)[0] ?? '';
  const words = settings.coach.questions.openWords;
  return words.includes(first) || words.some((w) => w.includes('’') && clean.startsWith(w));
}

/** Rubriques mises en avant pour une tâche (vide = aucune rubrique particulière). */
export function focusSections(task: CoachTask, settings: Settings = SETTINGS): SectionKey[] {
  const keys: string[] = [];
  if (task.kind === 'why-alert') keys.push('alerts', ...(settings.coach.alertFocus[task.theme] ?? []));
  if (task.kind === 'why-link') keys.push('links');
  if (task.kind === 'question') {
    const text = task.text.toLowerCase();
    for (const f of settings.coach.focus) if (new RegExp(f.pattern).test(text)) keys.push(...f.sections);
  }
  return [...new Set(keys)] as SectionKey[];
}

const pick = (context: CoachContext, keys: readonly string[]) =>
  keys.map((k) => context.sections.find((s) => s.key === k)).filter((s): s is CoachSection => !!s && s.available);

/**
 * Constat écrit par l'app : les rubriques chiffrées utiles à la demande.
 * Bilan : les rubriques principales disponibles. Autres demandes : les rubriques mises en avant
 * (hors alertes et liens, déjà affichés sur leur carte), au plus `factSections`.
 */
export function factsFor(context: CoachContext, task: CoachTask, settings: Settings = SETTINGS): CoachSection[] {
  const g = settings.coach.generation;
  if (task.kind === 'weekly') return pick(context, task.sections?.length ? task.sections : g.weeklySections);
  // Lien observé : le constat est le lien lui-même (voir factLines), pas d'autres rubriques.
  if (task.kind === 'why-link' || task.kind === 'why-insight') return [];
  const focus = focusSections(task, settings).filter((k) => k !== 'alerts' && k !== 'links');
  return pick(context, focus.length ? focus : ['recovery', 'sleep', 'load']).slice(0, g.factSections);
}

/** Lignes « Chiffres utilisés » affichées sous le conseil (écrites par l'app). */
export function factLines(context: CoachContext, task: CoachTask, settings: Settings = SETTINGS): string[] {
  if (task.kind === 'why-link') return [`Lien observé : ${task.sentence}`];
  if (task.kind === 'why-insight') return task.facts;
  return factsFor(context, task, settings).map((s) => s.line);
}

/** Message utilisateur : le constat (et l'alerte ou le lien concerné), puis la demande. */
export function buildUserMessage(context: CoachContext, task: CoachTask, settings: Settings = SETTINGS): string {
  const lines = (sections: CoachSection[]) => sections.map((s) => `- ${s.line}`).join('\n');
  const extra = task.kind === 'why-alert' ? pick(context, ['alerts']) : task.kind === 'why-link' ? pick(context, ['links']) : [];
  const parts = [
    `Mes chiffres, calculés par l'app Aube (au ${context.date}) :`,
    task.kind === 'why-insight' ? task.facts.map((l) => `- ${l}`).join('\n') : lines([...extra, ...factsFor(context, task, settings)]),
  ];
  if (task.kind === 'why-insight') parts.push(`Ce que dit la recherche : ${task.research}`);
  const verdicts = (task.kind === 'weekly' && (task.worked || task.stuck)) || (task.kind === 'question' && (task.worked?.length || task.stuck?.length));
  if ((task.kind === 'weekly' || task.kind === 'question') && verdicts) {
    parts.push(`Ce qui a marché (décidé par l'app) : ${task.worked?.length ? task.worked.join(' ; ') : 'rien de particulier'}.`);
    parts.push(`Ce qui coince (décidé par l'app) : ${task.stuck?.length ? task.stuck.join(' ; ') : 'rien de particulier'}.`);
    if (task.reasons?.length) parts.push(`Pourquoi c'est important (écrit par l'app) : ${task.reasons.join(' ; ')}.`);
  }
  // Question tapée : une courte fiche par sujet, pour que le modèle reformule au lieu d'inventer (22 décembre 2026).
  if (task.kind === 'question') {
    const notes = questionTopics(task, settings).map((k) => COACH_TOPICS[k]).filter((n): n is string => !!n);
    if (notes.length) parts.push(`À savoir (écrit par l'app, seule explication à utiliser) : ${notes.slice(0, settings.coach.generation.topicNotes).join(' ')}`);
  }
  if (context.calibrating) parts.push("Calibration en cours : les comparaisons à la norme ne sont pas encore fiables.");
  parts.push('', `Demande : ${request(task, settings)}`);
  return parts.join('\n');
}

/** Sujets d'une question, sans les alertes ni les liens (déjà affichés sur leur carte). */
export function questionTopics(task: CoachTask, settings: Settings = SETTINGS): SectionKey[] {
  return focusSections(task, settings).filter((k) => k !== 'alerts' && k !== 'links');
}

/**
 * Réponse écrite par l'app, sans le modèle, quand elle sait déjà qu'il ne peut pas bien répondre :
 * - question proposée par l'app, ou tapée avec le même sens : réponse relue par l'utilisateur (coachAnswers.ts) ;
 * - question hors des sujets suivis par l'app (ni sujet reconnu, ni question générale sur la forme) ;
 * - rubrique principale de la question sans chiffres, ou sans verdict possible (cible non calculable).
 * Renvoie null quand le modèle doit répondre.
 */
export function appAnswer(
  context: CoachContext,
  task: CoachTask,
  settings: Settings = SETTINGS,
): AppAnswer | null {
  if (task.kind !== 'question') return null;
  const q = settings.coach.questions;
  const topics = questionTopics(task, settings);
  const written = answerIdFor(task.text, settings);
  if (written) return answerFor(written, context, settings);
  if (topics.length === 0) {
    const text = task.text.toLowerCase();
    return q.generalPatterns.some((p) => new RegExp(p).test(text)) ? null : { text: q.outOfScope, facts: [] };
  }
  const main = context.sections.find((s) => s.key === topics[0]);
  return !main?.available || main.missing ? missingAnswer(context, topics[0], settings) : null;
}

/** Conseil de repli (aucun conseil sûr n'a pu être rédigé) : le constat reste affiché. */
export function fallbackAdvice(task: CoachTask): string {
  return task.kind === 'weekly'
    ? "Je n'ai pas pu rédiger de bilan fiable cette fois. Le constat ci-dessous reprend tes chiffres de la semaine."
    : "Je n'ai pas pu rédiger d'explication fiable cette fois. Tes chiffres utiles sont juste en dessous.";
}
