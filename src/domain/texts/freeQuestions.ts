// Réponses aux questions tapées (lot 8 ; docs/BILAN_SEMAINE_TEXTES.md, partie 9). Phrases complètes et courtes ;
// la suite, quand il y en a une, est en dernière ligne (« Action : … »), comme les autres réponses du coach.

import { countOf, hoursMinutes, joinList } from './common';

const then = (answer: string, action: string) => `${answer}\nAction : ${action}`;
const DAY = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTH = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const monthName = (month: number) => MONTH[month];
export const dayName = (weekday: number) => DAY[weekday];
const dur = (minutes: number) => (Math.round(minutes) < 60 ? `${Math.round(minutes)} min` : hoursMinutes(Math.round(minutes)));
const of = (month: string) => (/^[aoeéiu]/.test(month) ? `d’${month}` : `de ${month}`);

export type Metric = 'sleep' | 'recovery' | 'hrv' | 'restingHr' | 'sport';

export const FREE = {
  health: 'Je ne peux pas t’aider là-dessus, et tes chiffres ne suffisent pas. Parles-en à un médecin. Si c’est une urgence, appelle le 15 ou le 112.',

  unsupported: (topic: string, suggestions: readonly string[]) =>
    `Je ne suis pas ${topic}. Je peux te dire en revanche : ${joinList(suggestions.map((s) => `« ${s} »`))}.`,
  unknown: (suggestions: readonly string[]) =>
    `Je n’ai pas compris ta question, ou tes chiffres n’y répondent pas. Tu peux me demander : ${joinList(suggestions.map((s) => `« ${s} »`))}.`,

  today: {
    good: (night: string, score: number) => then(`Oui. ${night}ta récupération est à ${score} ce matin.`, 'garde ta séance prévue.'),
    mid: (night: string, score: number) =>
      then(`Oui, mais doucement. ${night}ta récupération est à ${score} ce matin.`, 'fais 40 minutes en endurance douce, et garde le fractionné pour un autre jour.'),
    low: (night: string, score: number) => then(`Pas aujourd’hui. ${night}ta récupération est à ${score} ce matin.`, 'marche 30 minutes si tu veux bouger.'),
    what: (zone: 'good' | 'mid' | 'low', score: number, tomorrow: boolean) => {
      const action = { good: 'garde ta séance prévue.', mid: 'fais 40 minutes en endurance douce.', low: 'repose-toi, ou marche 30 minutes.' }[zone];
      const state = `ta récupération est à ${score} ce matin.`;
      return then(tomorrow ? `Pour demain, je ne sais pas encore : ça dépendra de ta nuit. Aujourd’hui, ${state}` : `Aujourd’hui, ${state}`, tomorrow ? `aujourd’hui, ${action}` : action);
    },
    night: (minutes: number) => `Tu as dormi ${dur(minutes)} et `,
    noScore: 'Je ne peux pas te le dire : ta récupération de ce matin n’est pas calculée. Ouvre Zepp pour synchroniser ta nuit, puis repose-moi la question.',
  },

  tired: {
    signs: (signs: readonly string[]) => then(`Tes chiffres vont dans ce sens. ${signs.join(' ')}`, 'allège ta prochaine séance et couche-toi plus tôt ce soir.'),
    none: 'Je ne le vois pas dans tes chiffres. Ton sommeil, ta récupération et ta charge sont dans tes habitudes.\nAction : si cette fatigue dure plus de deux semaines, parles-en à un médecin.',
    sleep: (less: number) => `Tu dors ${dur(less)} de moins que d’habitude depuis 3 nuits.`,
    recovery: (score: number) => `Ta récupération est à ${score} ce matin.`,
    load: 'Ta charge d’entraînement augmente.',
    hrv: 'Ta HRV est sous tes habitudes depuis 3 nuits.',
  },

  day: {
    sleep: (minutes: number, weekday: number, usual: number | null) => {
      const night = `${dur(minutes)}, dans la nuit de ${DAY[weekday]} à ${DAY[(weekday + 1) % 7]}.`;
      if (usual === null) return night;
      const gap = Math.round(minutes - usual);
      if (Math.abs(gap) < 10) return `${night} C’est ta moyenne sur 30 jours, à peu de chose près.`;
      return `${night} C’est ${dur(Math.abs(gap))} de ${gap > 0 ? 'plus' : 'moins'} que ta moyenne sur 30 jours.`;
    },
    recovery: (score: number, weekday: number) => `Ta récupération était à ${score} sur 100 ${DAY[weekday]} matin.`,
    hrv: (ms: number, weekday: number) => `Ta HRV était à ${ms} ms ${DAY[weekday]} matin.`,
    restingHr: (bpm: number, weekday: number) => `Ta FC au repos était à ${bpm} bpm ${DAY[weekday]} matin.`,
    sport: (minutes: number, count: number, weekday: number) =>
      count === 0 ? `Je ne vois aucune séance ${DAY[weekday]}.` : `${DAY[weekday][0].toUpperCase()}${DAY[weekday].slice(1)} : ${countOf(count, 'séance')}, ${dur(minutes)} au total.`,
    noNight: (weekday: number, last: { weekday: number; minutes: number } | null) =>
      `Je n’ai pas de nuit enregistrée ${DAY[weekday]}.${last ? ` La dernière que j’ai est celle de ${DAY[last.weekday]} à ${DAY[(last.weekday + 1) % 7]} : ${dur(last.minutes)}.` : ''}`,
    noValue: (weekday: number) => `Je n’ai pas cette mesure pour ${DAY[weekday]}.`,
  },

  compare: {
    values: {
      sleep: (v: number) => `${dur(v)} par nuit`,
      recovery: (v: number) => `${Math.round(v)} de récupération en moyenne`,
      hrv: (v: number) => `${Math.round(v)} ms de HRV en moyenne`,
      restingHr: (v: number) => `${Math.round(v)} bpm au repos en moyenne`,
      sport: (v: number) => `${dur(v)} de séances par semaine`,
    } satisfies Record<Metric, (v: number) => string>,
    answer: (verdict: 'yes' | 'same' | 'no', now: string, then: string, currentLabel: string, previousLabel: string) => {
      const head = verdict === 'yes' ? 'Oui, un peu.' : verdict === 'same' ? 'C’est pareil.' : 'Non.';
      return `${head} ${currentLabel[0].toUpperCase()}${currentLabel.slice(1)} : ${now}. ${previousLabel[0].toUpperCase()}${previousLabel.slice(1)} : ${then}.`;
    },
    month: (month: number) => `en ${MONTH[month]}`,
    lastDays: (days: number) => `sur les ${days} derniers jours`,
    weekBefore: 'les 7 jours d’avant',
    missing: (month: number | null) =>
      month === null ? 'Il me manque des mesures pour comparer ces deux périodes.' : `Il me manque des mesures du mois ${of(MONTH[month])} pour comparer.`,
  },

  followUp: {
    hrvNotSerious: (tendency: 'stable' | 'down' | 'up') =>
      `Non, un jour isolé ne veut pas dire grand-chose. Ta HRV change d’une nuit à l’autre. C’est sa tendance sur plusieurs semaines qui compte, et la tienne ${
        tendency === 'stable' ? 'est stable' : tendency === 'up' ? 'monte' : 'baisse'
      }.`,
  },
} as const;

export const UNKNOWN_QUESTIONS = {
  title: 'Questions sans réponse',
  help: 'Les questions que le coach n’a pas comprises. Elles servent à décider quoi lui apprendre.',
  none: 'Aucune pour l’instant.',
} as const;
