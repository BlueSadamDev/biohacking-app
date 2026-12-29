// Coach : quelle réponse écrite par l'app pour une question ? (22 décembre 2026.) Calcul pur.
// 1. Question proposée par l'app (bouton) : toujours une réponse écrite.
// 2. Question tapée qui veut dire la même chose : même réponse, si elle ne parle d'aucun autre sujet.
// 3. Sinon : le modèle répond ; s'il échoue, la réponse écrite la plus proche est affichée.
// Les textes sont dans texts/coachAnswers.ts.

import type { CoachContext, SectionKey } from './coachContext';
import { SETTINGS, type Settings } from './settings';
import { COACH_ANSWERS, writtenAnswer, type AnswerId } from './texts/coachAnswers';

type Intent = {
  id: AnswerId;
  /** Rubriques des « Chiffres utilisés » ; la première dit ce qui manque quand on ne peut pas répondre. */
  sections: readonly SectionKey[];
  /** Autres sujets que la question peut nommer sans partir vers le modèle. */
  also?: readonly SectionKey[];
  /** Formulations reconnues, sur la question simplifiée (minuscules, sans accent ni ponctuation). */
  match: readonly RegExp[];
  not?: RegExp;
};

/** Dans l'ordre : la première formulation reconnue l'emporte (du plus précis au plus général). */
const INTENTS: readonly Intent[] = [
  { id: 'program-next', sections: ['program'], also: ['load', 'effortTarget'], match: [/prochaine seance/, /(que|quoi) faire.*programme/, /seances? prevue/] },
  { id: 'program-status', sections: ['program'], also: ['load'], match: [/(ou en|avance|retard|temps|comment va).*programme/, /programme.*(retard|avance|temps|bien)/] },
  { id: 'experiment-hidden', sections: ['experiments'], match: [/pourquoi.*experience.*(pas|affich|cache|cours)/, /pourquoi.*(pas|affich|cache).*experience/] },
  { id: 'experiment-result', sections: ['experiments'], match: [/resultats?.*experience/, /experience.*(resultat|donne|montre)/] },
  { id: 'target-over', sections: ['effortTarget'], also: ['load'], match: [/depasse.*(cible|effort)/, /cible.*depasse/] },
  { id: 'target-origin', sections: ['effortTarget'], also: ['load'], match: [/(d ou|pourquoi|comment|calcul|quelle).*cible d effort/, /cible d effort.*(calcul|vient|pourquoi)/] },
  { id: 'sleep-debt', sections: ['sleepPrep'], also: ['sleep', 'recovery'], match: [/\bdette/, /sommeil en retard/, /rattrap.*sommeil/], not: /^pourquoi/ },
  { id: 'screen-bedtime', sections: ['sleepPrep'], also: ['sleep', 'recovery'], match: [/(telephone|ecran).*(couch|dormir|sommeil|endorm)/] },
  { id: 'bedtime-regular', sections: ['sleep'], also: ['sleepPrep', 'recovery'], match: [/(couch\w*|horaires? de sommeil).*(regulier|regularite|meme heure)/, /(regulier|regularite).*(couch|horaires? de sommeil)/] },
  { id: 'bedtime-why', sections: ['sleepPrep'], also: ['sleep', 'recovery'], match: [/pourquoi.*(heure.*couch|couch.*heure)/, /quelle heure.*(couch|dormir)/] },
  { id: 'sleep-training', sections: ['sleep'], also: ['recovery', 'load', 'zone2', 'sleepPrep'], match: [/mieux dormir.*(entrain|seance|sport)/, /(entrain|seance|sport).*(gene|empeche|perturbe).*(dormir|sommeil)/] },
  { id: 'load-recovery', sections: ['load', 'recovery'], also: ['zone2'], match: [/(charge|entrain).*(pese|suit|influence|impact|affecte|joue|effet|nui).*recup/, /recup.*(suit|depend).*(charge|entrain)/] },
  { id: 'sleep-recovery', sections: ['sleep', 'recovery'], match: [/sommeil.*(joue|influence|impact|affecte|effet|compte|pese).*recup/] },
  { id: 'sleep-enough', sections: ['sleep'], also: ['recovery'], match: [/\bdor[st]\b.*(assez|suffisamment)/, /assez.*(\bdor|sommeil)/, /sommeil.*(assez|suffi)/], not: /comment/ },
  { id: 'sleep-improve', sections: ['sleep'], also: ['recovery', 'sleepPrep'], match: [/(ameliorer|allonger|augmenter).*(sommeil|nuits?)/, /mieux dormir/, /dormir (mieux|plus)/] },
  { id: 'hrv-causes', sections: ['hrv'], also: ['recovery'], match: [/(qu est ce qui|qu est ce que|quoi|causes?).*bais+.*(hrv|variabilite)/] },
  { id: 'hrv-low', sections: ['hrv'], also: ['recovery'], match: [/pourquoi.*(hrv|variabilite).*(bass|bais|faible|chut|diminu)/, /(hrv|variabilite).*(basse|baisse|faible|chute|diminue).*pourquoi/, /(hrv|variabilite).*(trop )?(basse|faible)$/] },
  { id: 'hrv-raise', sections: ['hrv'], also: ['recovery'], match: [/(comment|faire).*(remonter|augmenter|ameliorer|monter).*(hrv|variabilite)/] },
  { id: 'resting-hr-low', sections: ['restingHr'], also: ['recovery'], match: [/(probleme|grave|normal|danger|inquiet|mauvais).*(fc|frequence cardiaque|pouls)\b.*(bass|faible)/, /(fc|frequence cardiaque|pouls)\b.*(bass|faible).*(probleme|grave|normal|danger|inquiet|mauvais)/], not: /\bmax|zone|seance|effort|hrv/ },
  { id: 'resting-hr', sections: ['restingHr'], also: ['recovery'], match: [/comment (va|est).*(frequence cardiaque|\bfc\b)/, /(que veut dire|signifie|normal|eleve|haut|pourquoi|quel|bass).*(fc|frequence cardiaque|pouls)\b/, /(fc|frequence cardiaque) au repos.*(normal|eleve|haut|bass|bonne|pourquoi)/], not: /\bmax|zone|seance|effort|hrv/ },
  { id: 'recovery-why', sections: ['recovery'], match: [/pourquoi.*recup.*(bais|bass|mauvais|faible|chut|diminu)/, /recup.*(baisse|basse|faible).*pourquoi/] },
  { id: 'recovery-better', sections: ['recovery'], also: ['load', 'sleep', 'zone2'], match: [/comment.*(mieux|ameliorer|plus vite).*recup/, /comment recuperer/, /ameliorer.*recup/] },
  { id: 'recovery-ok', sections: ['recovery'], match: [/recupere.*(bien|assez)/, /comment va ma recup/, /recup.*(est|elle).*bonne/], not: /pourquoi/ },
  { id: 'load-ease', sections: ['load'], also: ['zone2', 'recovery'], match: [/alleger/] },
  { id: 'load-resume', sections: ['load', 'effortTarget'], also: ['zone2'], match: [/reprendre.*(entrain|sport|progressi)/] },
  { id: 'load-keep', sections: ['load'], also: ['zone2', 'recovery'], match: [/(garder|maintenir|conserver|perdre).*forme.*(moins|pause|arret)/] },
  { id: 'load-high', sections: ['load'], also: ['zone2'], match: [/charge.*(trop|elevee|normale|haute)/, /(m )?entraine.*\btrop\b/, /\btrop\b.*entrain/], not: /comment|pourquoi/ },
  { id: 'zone2-why', sections: ['zone2'], also: ['load'], match: [/(pourquoi|a quoi sert|interet|utile).*(zone 2|endurance)/, /zone 2.*(utile|sert|pourquoi)/] },
  { id: 'zone2-add', sections: ['zone2'], also: ['load'], match: [/(ajouter|faire plus|atteindre|augmenter|assez).*zone 2/, /zone 2.*(assez|manque|reste)/] },
  { id: 'zone2-what', sections: ['zone2'], also: ['load'], match: [/(quel|c est quoi|qu est ce|definition|exemple|que veut dire).*zone 2/, /zone 2.*(c est quoi|quelles? activites?|quels? sports?)/] },
  { id: 'protein-strength', sections: ['nutrition', 'strength'], also: ['weight'], match: [/proteine.*(force|muscle|progress)/], not: /quand|heure/ },
  { id: 'protein-spread', sections: ['nutrition'], also: ['weight'], match: [/repart.*proteine/, /proteine.*repart/] },
  { id: 'protein-enough', sections: ['nutrition'], also: ['weight'], match: [/assez.*proteine/, /proteine.*(assez|suffi)/] },
  { id: 'fat-change', sections: ['weight'], match: [/masse grasse.*(change|baiss|bais|augment|evolu|bouge)/] },
  { id: 'muscle-fat', sections: ['weight'], also: ['strength'], match: [/muscle.*\bgras\b/, /\bgras\b.*muscle/] },
  { id: 'weight-direction', sections: ['weight'], match: [/poids.*(bon sens|evolu|tendance|objectif|vise)/] },
  { id: 'strength-stuck', sections: ['strength', 'sleep'], match: [/(stagne|plateau)/, /relancer.*(force|exercice|squat|developpe|souleve)/] },
  { id: 'strength-progress', sections: ['strength', 'nutrition'], match: [/(progresser|progres|ameliorer|augmenter|gagner).*\bforce\b/, /progresser.*(squat|developpe|souleve)/] },
];

/** Réponse écrite de chaque question proposée par l'app (un test vérifie qu'aucun bouton n'est oublié). */
const PROPOSED: Readonly<Record<string, AnswerId>> = {
  'Est-ce que je dors assez ?': 'sleep-enough',
  'Comment améliorer mon sommeil ?': 'sleep-improve',
  'Comment mieux dormir les jours d’entraînement ?': 'sleep-training',
  'Mon sommeil joue-t-il sur ma récupération ?': 'sleep-recovery',
  'Mon coucher est-il régulier ?': 'bedtime-regular',
  'Pourquoi cette heure de coucher ?': 'bedtime-why',
  'Comment rattraper ma dette de sommeil ?': 'sleep-debt',
  'Mon téléphone le soir retarde-t-il mon coucher ?': 'screen-bedtime',
  'Est-ce que je récupère bien ?': 'recovery-ok',
  'Pourquoi ma récupération baisse-t-elle ?': 'recovery-why',
  'Comment mieux récupérer entre deux séances ?': 'recovery-better',
  'Ma charge d’entraînement pèse-t-elle sur ma récupération ?': 'load-recovery',
  'Pourquoi ma HRV est-elle basse ?': 'hrv-low',
  'Qu’est-ce qui fait baisser ma HRV ?': 'hrv-causes',
  'Comment faire remonter ma HRV ?': 'hrv-raise',
  'Que veut dire ma FC au repos ?': 'resting-hr',
  'Ma charge d’entraînement est-elle trop élevée ?': 'load-high',
  'Comment alléger ma semaine sans perdre en forme ?': 'load-ease',
  'Comment reprendre l’entraînement progressivement ?': 'load-resume',
  'Comment garder ma forme quand je m’entraîne moins ?': 'load-keep',
  'D’où vient ma cible d’effort ?': 'target-origin',
  'Que faire si j’ai déjà dépassé ma cible d’effort ?': 'target-over',
  'Quelles activités comptent en zone 2 ?': 'zone2-what',
  'Comment ajouter de la zone 2 dans ma semaine ?': 'zone2-add',
  'Pourquoi la zone 2 est-elle utile pour moi ?': 'zone2-why',
  'Comment progresser en force ?': 'strength-progress',
  'Comment relancer un exercice qui stagne ?': 'strength-stuck',
  'Mes protéines suffisent-elles pour progresser en force ?': 'protein-strength',
  'Est-ce que je mange assez de protéines ?': 'protein-enough',
  'Comment répartir mes protéines dans la journée ?': 'protein-spread',
  'Est-ce que je prends du muscle ou du gras ?': 'muscle-fat',
  'Mon poids va-t-il dans le bon sens ?': 'weight-direction',
  'Ma masse grasse change-t-elle vraiment ?': 'fat-change',
  'Que veut dire le résultat de mon expérience ?': 'experiment-result',
  'Où en est mon programme ?': 'program-status',
  'Quelle est ma prochaine séance ?': 'program-next',
  'Pourquoi le résultat de mon expérience n’est-il pas affiché en cours de route ?': 'experiment-hidden',
};

/** Réponse la plus proche quand le modèle échoue, selon le sujet principal de la question. */
const NEAREST: Partial<Record<SectionKey, AnswerId>> = {
  sleep: 'sleep-enough',
  recovery: 'recovery-ok',
  hrv: 'hrv-low',
  restingHr: 'resting-hr',
  load: 'load-high',
  zone2: 'zone2-add',
  nutrition: 'protein-enough',
  strength: 'strength-progress',
  weight: 'weight-direction',
  experiments: 'experiment-result',
  effortTarget: 'target-origin',
  sleepPrep: 'sleep-debt',
  program: 'program-status',
};

/** Date passée, douleur ou autre précision qu'une réponse écrite ne prend pas en compte. */
const TOO_SPECIFIC = /\bhier\b|\bmois\b|\bannee|\bdepuis\b|\bavant hier|\blundi|\bmardi|\bmercredi|\bjeudi|\bvendredi|\bsamedi|\bdimanche|bless|douleur|\bmal\b|malade|alcool|cafe/;

export type AppAnswer = { text: string; facts: string[] };

/** « Pourquoi ma HRV est-elle basse ? » → « pourquoi ma hrv est elle basse ». */
export function simplify(question: string): string {
  return question
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const BY_KEY = new Map(Object.entries(PROPOSED).map(([q, id]) => [simplify(q), id]));

/** Questions proposées (simplifiées) et leur réponse écrite. */
export const proposedQuestions = (): ReadonlyMap<string, AnswerId> => BY_KEY;

/** Question à laquelle l'app sait répondre, ou null (le modèle répond). */
export function answerIdFor(question: string, settings: Settings = SETTINGS): AnswerId | null {
  const text = simplify(question);
  const proposed = BY_KEY.get(text);
  if (proposed) return proposed;
  if (text.split(' ').length > settings.coach.answers.maxWords || TOO_SPECIFIC.test(text)) return null;
  const found = INTENTS.find((i) => i.match.some((m) => m.test(text)) && !i.not?.test(text));
  if (!found) return null;
  // Un autre sujet dans la question (« ma dette joue-t-elle sur ma HRV ? ») : le modèle répond.
  // Chaque mot-clé reconnu compte pour sa rubrique principale seulement (« récupération » amène aussi la HRV).
  const lower = question.toLowerCase();
  const topics = settings.coach.focus.filter((f) => new RegExp(f.pattern).test(lower)).map((f) => f.sections[0]);
  const allowed: readonly string[] = [...found.sections, ...(found.also ?? [])];
  return topics.every((t) => allowed.includes(t)) ? found.id : null;
}

/** Ce qui manque pour répondre, dit par l'app. */
export function missingAnswer(context: CoachContext, key: SectionKey, settings: Settings = SETTINGS): AppAnswer {
  const section = context.sections.find((s) => s.key === key);
  if (!section?.available) {
    return { text: COACH_ANSWERS.cannot(settings.coach.questions.missing[key] ?? COACH_ANSWERS.notEnough), facts: [] };
  }
  const state = section.values.state;
  const reason =
    section.missing ??
    (key === 'load' && typeof state === 'string' ? COACH_ANSWERS.loadMissing[state] : undefined) ??
    (key === 'zone2' ? COACH_ANSWERS.hrMaxMissing : undefined) ??
    (context.calibrating && (key === 'hrv' || key === 'recovery' || key === 'restingHr') ? COACH_ANSWERS.calibrating : COACH_ANSWERS.notEnough);
  return { text: COACH_ANSWERS.cannot(reason), facts: [section.line] };
}

/** Réponse complète (texte et chiffres utilisés) ; dit ce qui manque si l'app ne peut pas conclure. */
export function answerFor(id: AnswerId, context: CoachContext, settings: Settings = SETTINGS): AppAnswer {
  const { sections } = INTENTS.find((i) => i.id === id)!;
  const available = sections.map((k) => context.sections.find((s) => s.key === k)).filter((s) => !!s && s.available);
  const main = context.sections.find((s) => s.key === sections[0]);
  // Rubrique sans verdict possible (cible de protéines non calculable…) : la raison précise passe d'abord.
  const text = main?.missing ? null : writtenAnswer(id, context, settings);
  if (text !== null) return { text, facts: available.map((s) => s!.line) };
  if (id === 'protein-spread' && main?.available && !main.missing) {
    return { text: COACH_ANSWERS.cannot(COACH_ANSWERS.noMealYesterday), facts: [main.line] };
  }
  // La première rubrique qui bloque : absente, sans verdict, ou la première à défaut.
  const blocking = sections.find((k) => {
    const s = context.sections.find((x) => x.key === k);
    return !s?.available || !!s.missing || (k === 'load' && s.values.status === undefined);
  });
  return missingAnswer(context, blocking ?? sections[0], settings);
}

/** Le modèle a échoué : la réponse écrite la plus proche du sujet, annoncée comme telle ; null sans sujet reconnu. */
export function nearestAnswer(context: CoachContext, topics: readonly SectionKey[], settings: Settings = SETTINGS): AppAnswer | null {
  const id = topics.length > 0 ? NEAREST[topics[0]] : undefined;
  if (!id) return null;
  const { text, facts } = answerFor(id, context, settings);
  return { text: `${COACH_ANSWERS.nearest}\n${text}`, facts };
}
