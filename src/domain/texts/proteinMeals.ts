// Textes des repas protéinés (lot 6, étape 2 ; DESIGN.md, « Nutrition : repas protéinés »). Fiche L18 : un
// repère, jamais un verdict ; ni couleur d'état, ni promesse de muscle. Relief balisé par astérisques.

import { SETTINGS } from '../settings';
import type { PoorestMeal, ProteinMeals } from '../proteinMeals';
import { frenchNumber } from './common';
import { clock } from './experiments';

type OkMeals = Extract<ProteinMeals, { state: 'ok' }>;

export const PROTEIN_MEALS = {
  title: 'Repas protéinés',
  /** Toujours en dernière ligne de la carte. */
  verdict: 'Un repère, pas un verdict : c’est surtout ton total du jour qui compte.',
  reached: 'Tes protéines sont *bien réparties*.',
  noWeight: 'Indique ton poids pour *calculer tes repas protéinés*.',
  noWeightHelp: 'Aucune pesée ces 7 derniers jours : le seuil d’un repas dépend de ton poids.',
  noMeals: 'Aucun repas reçu de Suivi macro hier.',
  /** Ajouté quand les repas du jour atteignent déjà le seuil mais qu'il y en a moins que le repère. */
  addMeal: 'Ajoute *un repas avec assez de protéines* dans ta journée.',
  /** Lien de la carte « Nutrition d'hier » de l'accueil. */
  detailLink: 'Voir les repas protéinés',
  screenTitle: 'Nutrition',
  mealLabel: (minuteOfDay: number) => `Repas de ${clock(minuteOfDay)}`,
  barLabel: (minuteOfDay: number, grams: number | null) =>
    `Repas de ${clock(minuteOfDay)} : ${grams === null ? 'pas de valeur de protéines' : `${Math.round(grams)} g de protéines`}`,
  noValue: '—',
  readError: 'Tes repas n’ont pas pu être relus.',
} as const;

/** Constat : « Hier, *2 repas sur 4* t’ont apporté assez de protéines. » */
export function proteinMealsConstat(r: OkMeals): string {
  const total = r.meals.length;
  if (r.count === 0) {
    return total === 1
      ? 'Hier, *ton seul repas* ne t’a pas apporté assez de protéines.'
      : `Hier, *aucun de tes ${total} repas* ne t’a apporté assez de protéines.`;
  }
  if (r.count === total && total > 1) return `Hier, *tes ${total} repas* t’ont apporté assez de protéines.`;
  return `Hier, *${r.count} repas sur ${total}* ${r.count > 1 ? 't’ont' : 't’a'} apporté assez de protéines.`;
}

/** Seuil, repère et moyenne sur 7 jours (ligne en `textSoft`). */
export function proteinMealsDetail(r: OkMeals): string {
  const parts = [
    `Un repas compte à partir de ${r.thresholdG} g (${frenchNumber(SETTINGS.nutrition.proteinMealGPerKg)} g par kg de ton poids).`,
    `Repère : ${r.benchmark} repas par jour.`,
  ];
  if (r.weekAverage !== null) {
    const avg = Math.round(r.weekAverage * 10) / 10;
    parts.push(`Sur ${r.weekDays} jours : ${frenchNumber(avg)} repas par jour en moyenne.`);
  }
  return parts.join(' ');
}

/** « premier repas », « dernier repas » ou « repas de 16 h ». */
export function poorestMealName(p: PoorestMeal): string {
  return p.position === 'first' ? 'premier repas' : p.position === 'last' ? 'dernier repas' : `repas de ${clock(p.minuteOfDay)}`;
}

/** Action ou constat final : le repas le plus pauvre, « bien réparties », ou un repas à ajouter. */
export function proteinMealsAction(r: OkMeals): string {
  if (r.reached) return PROTEIN_MEALS.reached;
  if (!r.poorest) return PROTEIN_MEALS.addMeal;
  if (r.poorest.missingG === 0) return PROTEIN_MEALS.addMeal;
  return `Ajoute environ *${r.poorest.missingG} g de protéines à ton ${poorestMealName(r.poorest)}*.`;
}

/** Légende sous les barres. */
export function proteinMealsLegend(r: OkMeals): string {
  return `Pointillés : ${r.thresholdG} g. Repas regroupés quand ils sont écrits à moins de ${SETTINGS.nutrition.mealGapMinutes} min d’écart.`;
}

/** Carte « Repas » de Contrôle des données (texte nu). */
export const PROTEIN_MEALS_CHECK = {
  title: 'Repas',
  none: 'Pas encore de calcul des repas.',
  noMeals: (date: string) => `${date} : aucun repas Suivi macro.`,
  noWeight: (date: string) => `${date} : des repas existent, mais aucune pesée sur 7 jours : pas de seuil.`,
  weight: (kg: number, threshold: number, perKg: number) =>
    `Poids moyen 7 jours : ${frenchNumber(Math.round(kg * 10) / 10)} kg ; seuil d’un repas protéiné : ${threshold} g (${frenchNumber(perKg)} g par kg).`,
  meal: (minuteOfDay: number, grams: number | null, records: number, protein: boolean) =>
    `Repas de ${clock(minuteOfDay)} : ${grams === null ? 'pas de valeur' : `${Math.round(grams)} g`} (${records} ${records > 1 ? 'enregistrements' : 'enregistrement'}), ${protein ? 'protéiné' : 'sous le seuil'}.`,
  summary: (count: number, total: number, benchmark: number, avg: number | null) =>
    `Repas protéinés : ${count} sur ${total} (repère ${benchmark})${avg === null ? '' : `, moyenne ${frenchNumber(Math.round(avg * 10) / 10)} sur 7 jours`}.`,
  poorest: (name: string, missing: number) => `Repas le plus pauvre : ${name}, il manque ${missing} g (arrondi à 5 g).`,
} as const;

export function proteinMealsCheckLines(r: ProteinMeals | null): string[] {
  const c = PROTEIN_MEALS_CHECK;
  if (!r) return [c.none];
  if (r.state === 'no-meals') return [c.noMeals(r.date)];
  if (r.state === 'no-weight') return [c.noWeight(r.date)];
  const lines = [c.weight(r.weightKg, r.thresholdG, SETTINGS.nutrition.proteinMealGPerKg)];
  for (const m of r.meals) {
    const d = new Date(m.start);
    lines.push(c.meal(d.getHours() * 60 + d.getMinutes(), m.proteinG, m.records, m.protein));
  }
  lines.push(c.summary(r.count, r.meals.length, r.benchmark, r.weekAverage));
  if (r.poorest) lines.push(c.poorest(poorestMealName(r.poorest), r.poorest.missingG));
  return lines;
}
