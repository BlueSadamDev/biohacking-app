// Textes du bilan du dimanche écrit par l'app (lot 8 ; relus dans docs/BILAN_SEMAINE_TEXTES.md).
// Phrases complètes et courtes, « va avec » et jamais « à cause de ».

import { countOf, hoursMinutes, joinList } from './common';

export type Situation = 'period' | 'thin' | 'load' | 'recovery' | 'held-short' | 'held-ok' | 'lighter-rested' | 'lighter' | 'usual';

export const HEADLINES: Record<Situation, readonly string[]> = {
  period: ['Semaine à part.', 'Cette semaine ne compte pas comme les autres.'],
  thin: ['Il manque des jours pour juger ta semaine.'],
  load: ['Tu en as fait beaucoup.', 'Grosse semaine, il est temps de souffler.', 'Ton corps a besoin d’une semaine plus calme.'],
  recovery: ['Tu récupères moins bien en ce moment.', 'La fatigue s’installe un peu.'],
  'held-short': ['Tu tiens le bon rythme, tes nuits moins.', 'L’entraînement est là, le sommeil ne suit pas.', 'Bonne semaine de sport, petites nuits.'],
  'held-ok': ['Tu tiens le bon rythme.', 'Une semaine solide.', 'Tout était en place cette semaine.'],
  'lighter-rested': ['Semaine plus légère, et tu as bien récupéré.', 'Tu as levé le pied, ton corps en a profité.'],
  lighter: ['Semaine plus calme que d’habitude.', 'Tu as moins bougé cette semaine.'],
  usual: ['Une semaine dans tes habitudes.', 'Rien d’inhabituel cette semaine.'],
};

const DAY = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MEAL = { first: 'premier repas', middle: 'repas du milieu de journée', last: 'dernier repas' } as const;
const duration = (minutes: number) => (Math.round(minutes) < 60 ? `${Math.round(minutes)} min` : hoursMinutes(Math.round(minutes)));
const clock = (minutesAfterNoon: number) => {
  const total = (12 * 60 + minutesAfterNoon) % (24 * 60);
  return total === 0 ? 'minuit' : `${Math.floor(total / 60)} h${total % 60 ? ` ${String(total % 60).padStart(2, '0')}` : ''}`;
};
const theDays = (days: readonly number[]) => joinList(days.map((d) => `le ${DAY[d]}`));


export const PROOF = {
  period: (label: string, from: number, to: number) =>
    `Tu as noté une période « ${label} » ${from === to ? `le ${from}` : `du ${from} au ${to}`}. Ces jours ne comptent ni pour toi, ni contre toi.`,
  thin: (days: number) => `Seuls ${countOf(days, 'jour')} ont des données cette semaine.`,
  load: (percent: number) => `Ta semaine d’entraînement était *${percent} % plus chargée* que d’habitude.`,
  recoveryEnd: (end: number, start: number, startDay: number) => `Ta récupération a fini la semaine à *${end}*, contre ${start} ${DAY[startDay]}.`,
  recoveryAverage: (week: number, usual: number) => `Ta récupération est à *${week}* en moyenne, contre ${usual} sur 30 jours.`,
  longEnough: (day: number, minutes: number) => `Ta sortie de ${DAY[day]}, *${duration(minutes)}* en endurance douce, a suffi pour atteindre ta cible.`,
  sessionsWithLong: (count: number, minutes: number, day: number) => `Tu as fait tes *${countOf(count, 'séance')}*, dont une sortie de ${duration(minutes)} ${DAY[day]}.`,
  sessions: (count: number) => (count === 0 ? 'Tu n’as pas fait de séance cette semaine.' : `Tu as fait *${countOf(count, 'séance')}* cette semaine.`),
  fewer: (count: number, usual: number) => `Tu as fait *${countOf(count, 'séance')}*, contre ${usual} par semaine d’habitude.`,
  fewerTime: (minutes: number, usual: number) => `Tes séances ont duré *${duration(minutes)}* au total, contre ${duration(usual)} par semaine d’habitude.`,
} as const;

export const REMARK = {
  shortNights: (points: number) => `Les matins qui ont suivi tes nuits courtes, ta récupération était *${points} points plus basse*.`,
  sameEvenings: (weeks: number, days: readonly number[]) => {
    const nights = `tes nuits du ${days.map((d) => DAY[d]).join(' et du ')} sont les plus courtes`;
    return weeks >= 4 ? `Depuis quatre semaines, ${nights}.` : `C’est la troisième semaine que ${nights}.`;
  },
  weekend: (minutes: number) => `Le week-end, tu te couches *${duration(minutes)}* plus tard qu’en semaine.`,
  recovered: (day: number, outing: boolean) => `Deux jours après ta ${outing ? 'sortie' : 'séance'} de ${DAY[day]}, tu avais retrouvé ton niveau habituel.`,
  notRecovered: (day: number, outing: boolean, points: number) =>
    `Deux jours après ta ${outing ? 'sortie' : 'séance'} de ${DAY[day]}, ta récupération était encore *${points} points* sous ta moyenne sur 30 jours.`,
  keptEndurance: 'Tu as passé moins de temps à t’entraîner, mais ton endurance douce est restée au niveau visé.',
  proteinRestDays: 'Tes protéines manquent surtout les jours sans séance.',
  proteinTraining: (grams: number) => `Les jours où tu t’entraînes, tu manges *${grams} g* de protéines de plus que les autres jours.`,
  lightMeal: (meal: keyof typeof MEAL) => `Ton ${MEAL[meal]} est presque toujours le plus pauvre en protéines.`,
  sleepUp: (minutes: number) => `Ton sommeil remonte pour la deuxième semaine de suite : *${minutes} minutes* de plus par nuit qu’il y a deux semaines.`,
  sleepDown: (minutes: number) => `Ton sommeil recule depuis deux semaines : *${minutes} minutes* de moins par nuit.`,
  bestZone2: 'C’est ta meilleure semaine d’endurance douce depuis 2 mois.',
} as const;

export const SECOND_ACTION = {
  sameEvenings: (days: readonly number[]) => `Couche-toi *30 minutes plus tôt* ${theDays(days)}.`,
  weekend: (bedtime: number) => `Samedi, couche-toi *au plus tard à ${clock(bedtime)}*.`,
  earlier: (bedtime: number) => `Couche-toi *vers ${clock(bedtime)}* du lundi au jeudi.`,
  keepSleep: (bedtime: number) => `Garde ton coucher *vers ${clock(bedtime)}*.`,
  mealProtein: (meal: keyof typeof MEAL) =>
    meal === 'first'
      ? 'Ajoute *25 g de protéines* à ton premier repas : trois œufs et un yaourt, par exemple.'
      : `Ajoute *25 g de protéines* à ton ${MEAL[meal]}.`,
  restDays: 'Garde un repas protéiné de plus *les jours sans séance*.',
  moreProtein: 'Ajoute une portion de protéines à *un repas par jour*.',
  keepProtein: 'Garde tes repas comme ils sont.',
} as const;

/** « Chiffres utilisés » du bilan écrit par l'app (repliés). */
export const STORY_FACTS = {
  sleep: (minutes: number) => `sommeil ${hoursMinutes(Math.round(minutes))} par nuit`,
  recovery: (score: number) => `récupération ${score} sur 100 en moyenne`,
  protein: (reached: number, days: number) => `protéines dans la cible ${countOf(reached, 'jour')} sur ${days} avec repas`,
  zone2: (minutes: number, target: number) => `endurance douce (zone 2) : ${Math.round(minutes)} min sur les ${target} visées`,
} as const;
