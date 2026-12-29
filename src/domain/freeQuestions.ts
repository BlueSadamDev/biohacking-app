// Questions tapées (lot 8 ; docs/BILAN_SEMAINE_TEXTES.md, partie 9). Le modèle ne rédige plus : l'app reconnaît la
// question et compose la réponse avec ses chiffres ; si elle ne la reconnaît pas, le modèle choisit seulement un sujet
// dans une liste fermée (`classifierPrompt`), et l'app écrit la réponse. Calculs purs.

import { answerFor, answerIdFor, missingAnswer, proposedQuestions, simplify, type AppAnswer } from './coachAnswers';
import type { CoachContext, SectionKey } from './coachContext';
import { questionTopics } from './coachPrompt';
import { addDays, dayKey } from './dates';
import { mean, nightsBetween } from './norms';
import { withoutTaggedNights } from './periods';
import { computeRecovery } from './recovery';
import { weekday, type ReviewData } from './reviewData';
import { SETTINGS, type Settings } from './settings';
import type { AnswerId } from './texts/coachAnswers';
import { FREE, type Metric } from './texts/freeQuestions';

export type FreeData = Pick<ReviewData, 'nights' | 'sessions' | 'periods'>;
export type FreeInput = { context: CoachContext; data: FreeData; previous: string | null; now: Date };
/** `unknown` : question sans réponse, gardée dans « Contrôle des données ». */
export type FreeAnswer = AppAnswer & { unknown?: boolean };

/** Sujets que le modèle peut choisir en plus des réponses écrites. */
export type Choice = AnswerId | 'tired' | 'today';

const SPELLING: readonly [RegExp, string][] = [
  [/\b(coeur|cardiaque au repos)\b/g, 'frequence cardiaque'],
  [/\brecup\b/g, 'recuperation'],
  [/\bsom+eil+\b/g, 'sommeil'],
  [/\bprot(s|ei?nes?|ines?)\b/g, 'proteines'],
  [/\bmuscu\b/g, 'musculation'],
  [/\bvfc\b|\bvariabilite cardiaque\b/g, 'hrv'],
];

/** Question simplifiée, abréviations et fautes courantes redressées. */
export const normalized = (question: string): string => SPELLING.reduce((text, [from, to]) => text.replace(from, to), simplify(question));

const HEALTH = /douleur|j ai (tres |un peu )?mal (a|au|aux)\b|\bmal (au|a la|aux) |vertige|malaise|medicament|fievre|poitrine|evanoui|palpitation|essouffl/;
const UNSUPPORTED: readonly [RegExp, string, SectionKey][] = [
  [/hydratation|\bboire\b|\bd eau\b|\beau\b/, 'l’hydratation', 'nutrition'],
  [/\bstress/, 'le stress', 'recovery'],
  [/vitamine|complement|creatine|magnesium/, 'les compléments', 'nutrition'],
  [/glycemie|tension arterielle|\bspo2\b|oxygene|temperature/, 'cette mesure', 'recovery'],
  [/\bvo2/, 'la VO2max', 'load'],
];
const TIRED = /\b(creve|crevee|fatigue|fatiguee|epuise|epuisee|ko|lessive|claque|claquee)\b|pas d energie|\bhs\b/;
const TODAY =
  /(je (peux|dois|vais)|vais je|dois je|puis je|est ce que je (peux|dois)).*(courir|cours\b|sport|seance|entrain|musculation|velo|nager|forcer)|(courir|sport|seance).*(ce soir|aujourd hui|quand meme)|\b(je fais|faire) quoi (aujourd hui|ce soir|demain)/;
const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

const metricOf = (text: string): Metric | null =>
  /\bhrv\b/.test(text)
    ? 'hrv'
    : /frequence cardiaque|\bfc\b|pouls/.test(text)
      ? 'restingHr'
      : /recuperation|recupere/.test(text)
        ? 'recovery'
        : /dor[sm]|sommeil|nuit|couche/.test(text)
          ? 'sleep'
          : /sport|seance|entrain|couru|cours\b|courir/.test(text)
            ? 'sport'
            : null;

/** Valeur d'une métrique le matin `date` ; null sans mesure. */
function valueOn(data: FreeData, metric: Exclude<Metric, 'sport'>, date: string, settings: Settings): number | null {
  const night = data.nights.find((n) => n.date === date);
  if (!night) return null;
  if (metric === 'sleep') return night.asleepMinutes;
  if (metric === 'hrv') return night.hrvMs === null ? null : Math.round(night.hrvMs);
  if (metric === 'restingHr') return night.restingHr === null ? null : Math.round(night.restingHr);
  return computeRecovery(withoutTaggedNights(data.nights, data.periods, date), date, settings).score;
}

function averageOver(data: FreeData, metric: Metric, from: string, to: string, settings: Settings): number | null {
  if (metric === 'sport') {
    const days = nightsBetween(data.nights, from, to).length;
    const minutes = data.sessions.filter((s) => !s.daily && s.date >= from && s.date <= to).reduce((sum, s) => sum + s.minutes, 0);
    return days >= 5 ? (minutes / days) * 7 : null;
  }
  const values = nightsBetween(withoutTaggedNights(data.nights, data.periods), from, to)
    .map((n) => valueOn(data, metric, n.date, settings))
    .filter((v): v is number => v !== null);
  return values.length >= 5 ? mean(values) : null;
}

/** Écart sous lequel deux périodes sont « pareilles », et sens favorable. */
const SAME: Record<Metric, { within: number; lowerIsBetter?: boolean }> = {
  sleep: { within: 10 },
  recovery: { within: 3 },
  hrv: { within: 3 },
  restingHr: { within: 2, lowerIsBetter: true },
  sport: { within: 20 },
};

function comparison(text: string, { data, now }: FreeInput, settings: Settings): AppAnswer | null {
  const metric = metricOf(text) ?? (/dors|dormi/.test(text) ? 'sleep' : null);
  if (!metric) return null;
  const month = MONTHS.findIndex((m) => new RegExp(`(qu en|que en|qu au|en|mois d|mois de|a) ${m}\\b`).test(text));
  const lastMonth = /mois (dernier|d avant|precedent)/.test(text);
  const lastWeek = /semaine (derniere|d avant|precedente)/.test(text);
  if ((month < 0 && !lastMonth && !lastWeek) || !/mieux|plus|moins|compar|pareil|que\b|qu\b/.test(text)) return null;
  const today = dayKey(now);
  let current: { from: string; label: string };
  let previous: { from: string; to: string; label: string; month: number | null };
  if (lastWeek) {
    current = { from: addDays(today, -6), label: FREE.compare.lastDays(7) };
    previous = { from: addDays(today, -13), to: addDays(today, -7), label: FREE.compare.weekBefore, month: null };
  } else {
    const [year, thisMonth, day] = today.split('-').map(Number);
    const wanted = month >= 0 ? month : (thisMonth + 10) % 12;
    const wantedYear = wanted < thisMonth - 1 ? year : year - 1;
    const first = `${wantedYear}-${String(wanted + 1).padStart(2, '0')}-01`;
    const last = addDays(dayKey(new Date(wantedYear, wanted + 1, 1)), -1);
    // Mois en cours trop court pour juger : les 30 derniers jours.
    current =
      day >= 7
        ? { from: `${today.slice(0, 8)}01`, label: FREE.compare.month(thisMonth - 1) }
        : { from: addDays(today, -29), label: FREE.compare.lastDays(30) };
    previous = { from: first, to: last, label: FREE.compare.month(wanted), month: wanted };
  }
  const a = averageOver(data, metric, current.from, today, settings);
  const b = averageOver(data, metric, previous.from, previous.to, settings);
  if (a === null || b === null) return { text: FREE.compare.missing(previous.month), facts: [] };
  const rule = SAME[metric];
  const gap = (a - b) * (rule.lowerIsBetter ? -1 : 1);
  const verdict = Math.abs(a - b) < rule.within ? 'same' : gap > 0 ? 'yes' : 'no';
  const say = FREE.compare.values[metric];
  return { text: FREE.compare.answer(verdict, say(a), say(b), current.label, previous.label), facts: [] };
}

/** « J'ai dormi combien mardi ? » : la mesure d'un jour précis des 7 derniers. */
function onDay(text: string, { data, now }: FreeInput, settings: Settings): AppAnswer | null {
  const today = dayKey(now);
  const named = WEEKDAYS.findIndex((d) => new RegExp(`\\b${d}\\b`).test(text));
  const relative = /avant hier/.test(text) ? -2 : /\bhier\b/.test(text) ? -1 : /cette nuit|la nuit derniere/.test(text) ? -1 : null;
  if (named < 0 && relative === null) return null;
  if (!/combien|quel|quelle|comment|dormi|avais|etait|fait|as tu/.test(text)) return null;
  const metric = metricOf(text);
  if (!metric) return null;
  // Le jour demandé : le dernier de ce nom, avant aujourd'hui.
  let date = addDays(today, relative ?? -1);
  if (named >= 0) while (weekday(date) !== named) date = addDays(date, -1);
  const day = weekday(date);
  if (metric === 'sport') {
    const list = data.sessions.filter((s) => !s.daily && s.date === date);
    return { text: FREE.day.sport(list.reduce((sum, s) => sum + s.minutes, 0), list.length, day), facts: [] };
  }
  // La nuit « de mardi » est celle de mardi soir : elle est datée du mercredi matin. « Cette nuit » : ce matin.
  if (metric === 'sleep') {
    const wake = /cette nuit|la nuit derniere/.test(text) ? today : addDays(date, 1);
    const evening = weekday(addDays(wake, -1));
    const value = valueOn(data, 'sleep', wake, settings);
    if (value === null) {
      const last = [...data.nights].filter((n) => n.date <= today).sort((x, y) => y.date.localeCompare(x.date))[0];
      return { text: FREE.day.noNight(evening, last ? { weekday: weekday(addDays(last.date, -1)), minutes: last.asleepMinutes } : null), facts: [] };
    }
    const usual = averageOver(data, 'sleep', addDays(wake, -30), addDays(wake, -1), settings);
    return { text: FREE.day.sleep(value, evening, usual), facts: [] };
  }
  const value = valueOn(data, metric, date, settings);
  return { text: value === null ? FREE.day.noValue(day) : FREE.day[metric](value, day), facts: [] };
}

/** « Je peux courir ce soir ? » : d'après la récupération du matin. */
function trainToday(text: string, { data, now, context }: FreeInput, settings: Settings): AppAnswer {
  const what = /\bquoi\b/.test(text);
  const tomorrow = /\bdemain\b/.test(text);
  // Un programme en cours sait ce qui vient ensuite.
  if (what && tomorrow && context.sections.some((s) => s.key === 'program' && s.available)) {
    const next = answerFor('program-next', context, settings);
    if (next) return next;
  }
  const today = dayKey(now);
  const score = valueOn(data, 'recovery', today, settings);
  if (score === null) return { text: FREE.today.noScore, facts: [] };
  const zone = score >= settings.zones.goodMin ? 'good' : score <= settings.zones.lowMax ? 'low' : 'mid';
  if (what) return { text: FREE.today.what(zone, Math.round(score), tomorrow), facts: [] };
  const asleep = valueOn(data, 'sleep', today, settings)!;
  const usual = averageOver(data, 'sleep', addDays(today, -30), addDays(today, -1), settings);
  const short = usual !== null && usual - asleep >= 30;
  const night = short ? FREE.today.night(asleep) : '';
  const answer = FREE.today[zone](night, Math.round(score));
  // Sans la nuit devant, la phrase commence par une majuscule.
  return { text: night ? answer : answer.replace('. ta ', '. Ta '), facts: [] };
}

/** « Pourquoi je suis crevé ? » : les signes visibles dans les chiffres, ou leur absence. */
function tired({ data, now, context }: FreeInput, settings: Settings): AppAnswer {
  const today = dayKey(now);
  const signs: string[] = [];
  const recent = (metric: Metric) => {
    const values = [0, 1, 2].map((i) => (metric === 'sport' ? null : valueOn(data, metric, addDays(today, -i), settings))).filter((v): v is number => v !== null);
    return values.length >= 2 ? mean(values) : null;
  };
  const usual = (metric: Metric) => averageOver(data, metric, addDays(today, -32), addDays(today, -3), settings);
  const [sleep, sleepUsual] = [recent('sleep'), usual('sleep')];
  if (sleep !== null && sleepUsual !== null && sleepUsual - sleep >= 30) signs.push(FREE.tired.sleep(Math.round((sleepUsual - sleep) / 5) * 5));
  const score = valueOn(data, 'recovery', today, settings);
  if (score !== null && score <= settings.zones.lowMax) signs.push(FREE.tired.recovery(Math.round(score)));
  const load = context.sections.find((s) => s.key === 'load')?.values.status;
  if (load === 'rising' || load === 'high') signs.push(FREE.tired.load);
  const [hrv, hrvUsual] = [recent('hrv'), usual('hrv')];
  if (hrv !== null && hrvUsual !== null && hrv < hrvUsual * 0.9) signs.push(FREE.tired.hrv);
  return { text: signs.length ? FREE.tired.signs(signs.slice(0, 2)) : FREE.tired.none, facts: [] };
}

const FOLLOW: Partial<Record<SectionKey, { why: AnswerId; improve: AnswerId; meaning: AnswerId }>> = {
  sleep: { why: 'sleep-enough', improve: 'sleep-improve', meaning: 'sleep-enough' },
  recovery: { why: 'recovery-why', improve: 'recovery-better', meaning: 'recovery-ok' },
  hrv: { why: 'hrv-low', improve: 'hrv-raise', meaning: 'hrv-causes' },
  restingHr: { why: 'resting-hr', improve: 'recovery-better', meaning: 'resting-hr-low' },
  load: { why: 'load-high', improve: 'load-ease', meaning: 'load-high' },
  zone2: { why: 'zone2-why', improve: 'zone2-add', meaning: 'zone2-why' },
  nutrition: { why: 'protein-enough', improve: 'protein-spread', meaning: 'protein-enough' },
  strength: { why: 'strength-stuck', improve: 'strength-progress', meaning: 'strength-stuck' },
};

/** « Et c'est grave ? » : le sujet est celui de la question d'avant. */
function followUp(text: string, input: FreeInput, settings: Settings): AppAnswer | null {
  if (!input.previous || text.split(' ').length > 8) return null;
  const serious = /grave|normal|inquiet|danger|mauvais/.test(text);
  const improve = /comment|quoi faire|que faire|je fais quoi|amelior|remonter|changer/.test(text);
  const why = /pourquoi|d ou|a cause/.test(text);
  if (!(/^et\b/.test(text) || /^(c est|est ce|pourquoi|comment)\b/.test(text)) || !(serious || improve || why)) return null;
  if (metricOf(text)) return null;
  const topic = topicOf(input.previous, settings);
  const follow = topic && FOLLOW[topic];
  if (!follow) return null;
  if (serious && topic === 'hrv') {
    const hrv = input.context.sections.find((s) => s.key === 'hrv')?.values.trend;
    return { text: FREE.followUp.hrvNotSerious(typeof hrv !== 'string' ? 'stable' : /baisse/.test(hrv) ? 'down' : /hausse/.test(hrv) ? 'up' : 'stable'), facts: [] };
  }
  return written(serious ? follow.meaning : improve ? follow.improve : follow.why, topic, input.context, settings);
}

const written = (id: AnswerId, topic: SectionKey, context: CoachContext, settings: Settings): AppAnswer =>
  answerFor(id, context, settings) ?? missingAnswer(context, topic, settings);

/** Sujet de la question, telle qu'écrite d'abord (les mots-clés portent des accents). */
const topicOf = (question: string, settings: Settings): SectionKey | undefined =>
  questionTopics({ kind: 'question', text: question }, settings)[0] ?? questionTopics({ kind: 'question', text: normalized(question) }, settings)[0];

/** Deux questions proches à proposer quand l'app ne sait pas. */
const nearby = (topic: SectionKey | undefined, settings: Settings): string[] => {
  const q = settings.coach.questions;
  const first = topic ? q.bySection[topic] : undefined;
  return [...new Set([...(first ? [first] : []), ...q.general])].slice(0, 2);
};

/** Réponse composée par l'app, ou null : le modèle choisit alors le sujet. */
export function freeAnswer(question: string, input: FreeInput, settings: Settings = SETTINGS): FreeAnswer | null {
  const text = normalized(question);
  // Les questions proposées par l'app gardent leur réponse écrite.
  const proposed = proposedQuestions().get(simplify(question));
  if (proposed) return answerFor(proposed, input.context, settings);
  if (HEALTH.test(text)) return { text: FREE.health, facts: [] };
  const unsupported = UNSUPPORTED.find(([pattern]) => pattern.test(text));
  if (unsupported) return { text: FREE.unsupported(unsupported[1], nearby(unsupported[2], settings)), facts: [], unknown: true };
  const direct = comparison(text, input, settings) ?? onDay(text, input, settings);
  if (direct) return direct;
  if (TODAY.test(text)) return trainToday(text, input, settings);
  if (TIRED.test(text)) return tired(input, settings);
  const follow = followUp(text, input, settings);
  if (follow) return follow;
  const id = answerIdFor(question, settings) ?? answerIdFor(text, settings);
  return id ? answerFor(id, input.context, settings) : null;
}

/** La liste fermée donnée au modèle : un numéro par sujet, 0 quand rien ne convient. */
export function classifierChoices(): { id: Choice; label: string }[] {
  const byId = new Map<AnswerId, string>();
  for (const [key, id] of proposedQuestions()) if (!byId.has(id)) byId.set(id, key);
  return [
    { id: 'tired', label: 'je me sens fatigue' },
    { id: 'today', label: 'est ce que je peux faire du sport aujourd hui' },
    ...[...byId].map(([id, label]) => ({ id, label })),
  ];
}

export function classifierPrompt(question: string): { system: string; user: string } {
  const list = classifierChoices()
    .map((c, i) => `${i + 1}. ${c.label}`)
    .join('\n');
  return {
    system: `Tu ranges une question dans une liste. Réponds uniquement par le numéro de la ligne qui veut dire la même chose. Réponds 0 si aucune ne convient.\n${list}`,
    user: `Question : ${question}\nNuméro :`,
  };
}

/** Réponse de l'app au numéro choisi par le modèle (`output` : son texte brut) ; sans choix : « je n'ai pas compris ». */
export function answerFromChoice(output: string, question: string, input: FreeInput, settings: Settings = SETTINGS): FreeAnswer {
  const number = Number(/\d+/.exec(output)?.[0] ?? 0);
  const choice = classifierChoices()[number - 1]?.id;
  if (choice === 'tired') return tired(input, settings);
  if (choice === 'today') return trainToday(normalized(question), input, settings);
  const answer = choice ? answerFor(choice, input.context, settings) : null;
  return answer ?? unknownAnswer(question, settings);
}

export function unknownAnswer(question: string, settings: Settings = SETTINGS): FreeAnswer {
  const topic = topicOf(question, settings);
  return { text: FREE.unknown(nearby(topic, settings)), facts: [], unknown: true };
}
