// Coach IA (lot 5c, étape 3) : « Ce que dit la recherche » de chaque fiche de docs/PREUVES.md, résumé
// pour le « Pourquoi ? » d'une carte de « Ce que tes données montrent ». Destiné au modèle, pas à
// l'écran. Sans aucun chiffre : le modèle n'écrit pas de chiffre et n'a pas à en reprendre. Il
// s'appuie sur ce résumé et n'invente pas d'autre mécanisme (docs/PREUVES.md, section 1).

import type { AnalysisId } from './analyses';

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
