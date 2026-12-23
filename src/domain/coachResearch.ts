// Coach IA (lot 5c, étape 3) : « Ce que dit la recherche » de chaque fiche de docs/PREUVES.md, résumé
// pour le « Pourquoi ? » d'une carte de « Ce que tes données montrent ». Destiné au modèle, pas à
// l'écran. Sans aucun chiffre : le modèle n'écrit pas de chiffre et n'a pas à en reprendre. Il
// s'appuie sur ce résumé et n'invente pas d'autre mécanisme (docs/PREUVES.md, section 1).

import type { AnalysisId } from './analyses';
import type { SectionKey } from './coachContext';

type Research = {
  /** Fiche du référentiel. */
  sheet: string;
  summary: string;
  /** Explication probable d'un résultat de sens contraire à la recherche (section 5 de PREUVES.md). */
  unexpected?: string;
};

export const COACH_RESEARCH: Record<AnalysisId, Research> = {
  'fitness-fatigue': {
    sheet: 'L1',
    summary:
      'Chaque séance laisse une fatigue qui s’efface en quelques jours et une forme qui s’efface beaucoup plus lentement. Tant que la fatigue n’est pas effacée, la HRV reste plus basse. La durée de cette fatigue varie d’une personne à l’autre : elle est calée ici sur tes propres données.',
    unexpected:
      'Une charge qui semble monter la HRV va contre la recherche : c’est souvent une charge mal mesurée, à vérifier avant d’en tenir compte.',
  },
  maintenance: {
    sheet: 'L12',
    summary:
      'Quand le poids reste stable, les calories mangées couvrent la dépense. En comparant tes calories mangées à la tendance de ton poids, l’app estime ce niveau d’équilibre. L’eau fait varier le poids d’un jour à l’autre, d’où la fourchette.',
  },
  'score-validation': {
    sheet: 'L16',
    summary:
      'La recherche montre que le ressenti du matin (énergie, fatigue) suit la charge d’entraînement au moins aussi bien que les mesures du bracelet, et que les deux sont souvent peu liés. Le ressenti est donc un signal à part entière, pas un simple contrôle du score.',
  },
  'alcohol-caffeine': {
    sheet: 'L4, L5',
    summary:
      'La recherche montre que l’alcool baisse la HRV de la nuit et monte la fréquence cardiaque de la nuit, d’autant plus que la dose est forte, et peut raccourcir le sommeil. La caféine prise l’après-midi raccourcit le sommeil ; la sensibilité à la caféine varie beaucoup d’une personne à l’autre.',
    unexpected:
      'Un effet favorable de l’alcool ou de la caféine va contre la recherche : c’est souvent un hasard du calendrier, par exemple boire surtout les jours de repos.',
  },
  'late-meal': {
    sheet: 'L10',
    summary:
      'Manger peu avant le coucher est associé à plus de réveils la nuit, et arrêter de manger quelques heures avant le coucher baisse la fréquence cardiaque de la nuit. Les preuves restent faibles à moyennes.',
  },
  'screen-bedtime': {
    sheet: 'L9',
    summary:
      'Les études montrent que chaque heure d’écran en plus le soir retarde le coucher d’environ un quart d’heure en moyenne, et que le lien avec le sommeil lui-même est modeste. Ces études comparent surtout des personnes entre elles, pas une personne dans le temps.',
  },
  daylength: {
    sheet: 'L13',
    summary:
      'En laboratoire, des journées courtes allongent le sommeil. En ville, avec la lumière artificielle, l’effet est discuté et modeste : la preuve reste faible pour un effet chiffrable.',
  },
  'late-intense-session': {
    sheet: 'L3',
    summary:
      'S’entraîner le soir ne gêne pas le sommeil en général. L’exception : une séance intense finie juste avant le coucher peut retarder l’endormissement et raccourcir la nuit.',
  },
};

/** Résumé donné au modèle pour une analyse ; avec l'explication d'un résultat inattendu s'il y a lieu. */
export function researchFor(id: AnalysisId, unexpected: boolean): string {
  const r = COACH_RESEARCH[id];
  return unexpected && r.unexpected ? `${r.summary} ${r.unexpected}` : r.summary;
}

/**
 * Fiche « À savoir » par sujet, donnée au modèle pour une question tapée (22 décembre 2026) : sans elle, il
 * inventait (« en zone 2, la préparation mentale »). Tirée de docs/PREUVES.md, sans aucun chiffre.
 */
export const COACH_TOPICS: Partial<Record<SectionKey, string>> = {
  sleep:
    'Ce qui compte pour le sommeil est la durée, puis la régularité des horaires. L’alcool et la caféine tardive peuvent raccourcir la nuit. S’entraîner le soir ne gêne pas, sauf une séance intense finie juste avant le coucher.',
  sleepPrep:
    'La dette de sommeil se rattrape lentement, sur plusieurs soirs, en avançant un peu le coucher, pas avec une grasse matinée. Des horaires réguliers comptent autant que la durée.',
  recovery:
    'Le score de récupération vient surtout de la HRV, puis de la FC au repos et du sommeil. La fatigue d’une grosse séance met quelques jours à s’effacer : on récupère en dormant assez et en alternant séances dures et journées légères.',
  hrv: 'La HRV se lit en moyenne sur une semaine, comparée à la norme personnelle ; une nuit isolée ne veut pas dire grand-chose. Les grosses séances la font baisser pendant quelques jours, l’alcool la nuit même. Dans la norme, il n’y a rien à corriger. Plus d’intensité ne la fait pas remonter, un allègement oui.',
  restingHr:
    'Une FC au repos plus haute que d’habitude peut venir d’une grosse séance, de l’alcool ou d’un repas tardif. L’endurance la fait baisser en quelques mois.',
  load: 'La charge compare l’entraînement des derniers jours au rythme habituel. Une hausse brutale fatigue plus vite que le corps ne s’habitue. Une semaine plus légère n’efface pas la forme, qui s’en va beaucoup plus lentement que la fatigue.',
  zone2:
    'La zone 2 est de l’endurance douce : on respire plus fort mais on peut encore parler. Exemples : vélo tranquille, course lente, natation, marche rapide. Elle développe l’endurance sans trop fatiguer.',
  nutrition:
    'Le total de protéines de la journée compte plus que leur répartition entre les repas. Au-delà de la cible, en manger davantage n’apporte pas de gain.',
  strength:
    'Quand un exercice stagne, on change une seule chose à la fois : les séries, les répétitions ou la variante. Les protéines et le sommeil soutiennent la progression.',
  weight:
    'Le poids varie d’un jour à l’autre avec l’eau : seule la tendance sur plusieurs semaines compte. La masse grasse d’une balance est une estimation.',
  effortTarget:
    'La cible d’effort part de la charge habituelle, ajustée selon la récupération du matin. C’est un repère de prudence, pas un objectif à atteindre.',
  experiments:
    'Dans une expérience, les jours sont tirés au sort pour limiter le hasard. Le résultat ne s’affiche qu’à la fin et vaut seulement pour la personne, sur cette période.',
  proposal:
    'Une expérience proposée part d’un soupçon tiré de mes données, pas d’une preuve. Elle ne commence que si je la lance.',
  sportRecovery:
    'Après une séance, la HRV met un à plusieurs jours à revenir. La durée varie selon le sport, son intensité et le sommeil : c’est une moyenne, pas une règle.',
};
