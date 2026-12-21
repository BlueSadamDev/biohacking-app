// Repas protéinés (lot 6, étape 2 ; F12 point 1, fiches L11 et L18). Calculs purs.
//
// 1. Un repas = les enregistrements de Suivi macro écrits à moins de `nutrition.mealGapMinutes` d'écart (même
//    regroupement que le nombre de repas de l'accueil) ; ses protéines sont la somme de ses enregistrements.
// 2. Repas protéiné : au moins `proteinMealGPerKg` g par kg de poids (poids moyen sur 7 jours), seuil arrondi
//    au gramme (l'arrondi sert aussi à la comparaison : le seuil affiché est celui qui décide).
// 3. Repère de `proteinMealsPerDay` repas protéinés par jour ; l'action vise le repas le plus pauvre.
// Un repère, pas un verdict (preuve faible pour la masse musculaire à long terme, fiche L18) : aucune alerte,
// aucune couleur d'état, aucun effet sur le score ni sur l'alerte protéines (fondée sur le total du jour).
// Recalculé à chaque affichage, jamais enregistré.

import { addDays, dayKey } from './dates';
import type { Meal } from './nutrition';
import { SETTINGS, type Settings } from './settings';

/** Un repas regroupé. `proteinG` : null si aucun de ses enregistrements ne donne de protéines. */
export type GroupedMeal = { start: number; proteinG: number | null; records: number };

/** Quel repas de la journée est le plus pauvre : le premier, le dernier ou un repas au milieu (par son heure). */
export type PoorestMeal = {
  position: 'first' | 'last' | 'middle';
  /** Heure de début, en minutes depuis minuit (pour « repas de 16 h »). */
  minuteOfDay: number;
  proteinG: number;
  /** Ce qui manque pour atteindre le seuil, arrondi (au moins un cran). 0 : le repas atteint déjà le seuil. */
  missingG: number;
};

export type ProteinMeals =
  /** Pas de pesée sur les 7 derniers jours : le seuil dépend du poids. */
  | { state: 'no-weight'; date: string }
  /** Aucun repas Suivi macro ce jour-là. */
  | { state: 'no-meals'; date: string }
  | {
      state: 'ok';
      date: string;
      /** Poids moyen 7 jours et seuil d'un repas protéiné (g, arrondi). */
      weightKg: number;
      thresholdG: number;
      meals: (GroupedMeal & { protein: boolean })[];
      /** Nombre de repas protéinés du jour. */
      count: number;
      /** Repère de repas protéinés par jour. */
      benchmark: number;
      /** Moyenne de repas protéinés par jour sur 7 jours (jours avec repas seulement) ; null sans jour. */
      weekAverage: number | null;
      weekDays: number;
      /** Repère atteint (au moins `benchmark` repas protéinés). */
      reached: boolean;
      /** Repas le plus pauvre (repas avec une valeur de protéines seulement) ; null si le repère est atteint. */
      poorest: PoorestMeal | null;
    };

/** Repas regroupés de chaque jour (clé « AAAA-MM-JJ »), dans l'ordre des heures. */
export function groupMealsByDay(meals: readonly Meal[], settings: Settings = SETTINGS): Map<string, GroupedMeal[]> {
  const gap = settings.nutrition.mealGapMinutes * 60_000;
  const byDay = new Map<string, Meal[]>();
  for (const m of meals) byDay.set(dayKey(m.start), [...(byDay.get(dayKey(m.start)) ?? []), m]);
  const result = new Map<string, GroupedMeal[]>();
  for (const [day, records] of byDay) {
    const sorted = [...records].sort((a, b) => a.start - b.start);
    const groups: GroupedMeal[] = [];
    let previous = -Infinity;
    for (const r of sorted) {
      const valid = r.proteinG !== null && Number.isFinite(r.proteinG) && r.proteinG >= 0;
      if (r.start - previous >= gap) {
        groups.push({ start: r.start, proteinG: valid ? r.proteinG : null, records: 1 });
      } else {
        const g = groups[groups.length - 1];
        g.records += 1;
        if (valid) g.proteinG = (g.proteinG ?? 0) + (r.proteinG as number);
      }
      previous = r.start;
    }
    result.set(day, groups);
  }
  return result;
}

/** Seuil d'un repas protéiné (g), arrondi au gramme. */
export function proteinMealThreshold(weightKg: number, settings: Settings = SETTINGS): number {
  return Math.round(settings.nutrition.proteinMealGPerKg * weightKg);
}

const countProtein = (meals: readonly GroupedMeal[], thresholdG: number) =>
  meals.filter((m) => m.proteinG !== null && m.proteinG >= thresholdG).length;

/**
 * Repas protéinés du jour `date`. `weightKg` : poids moyen 7 jours (null = pas de pesée).
 * `meals` : tous les repas lus (au moins les 7 jours qui précèdent `date`).
 */
export function proteinMeals(
  meals: readonly Meal[],
  date: string,
  weightKg: number | null,
  settings: Settings = SETTINGS,
): ProteinMeals {
  const byDay = groupMealsByDay(meals, settings);
  const day = byDay.get(date) ?? [];
  if (day.length === 0) return { state: 'no-meals', date };
  if (weightKg === null) return { state: 'no-weight', date };

  const n = settings.nutrition;
  const thresholdG = proteinMealThreshold(weightKg, settings);
  const marked = day.map((m) => ({ ...m, protein: m.proteinG !== null && m.proteinG >= thresholdG }));
  const count = marked.filter((m) => m.protein).length;

  const counts: number[] = [];
  for (let i = 0; i < n.weekDays; i++) {
    const d = byDay.get(addDays(date, -i));
    if (d && d.length > 0) counts.push(countProtein(d, thresholdG));
  }
  const weekAverage = counts.length === 0 ? null : counts.reduce((a, b) => a + b, 0) / counts.length;

  const reached = count >= n.proteinMealsPerDay;
  let poorest: PoorestMeal | null = null;
  if (!reached) {
    let index = -1;
    marked.forEach((m, i) => {
      if (m.proteinG !== null && (index === -1 || m.proteinG < (marked[index].proteinG as number))) index = i;
    });
    if (index !== -1) {
      const m = marked[index];
      const missing = Math.max(0, thresholdG - (m.proteinG as number));
      const missingG = missing === 0 ? 0 : Math.max(n.proteinMealRoundG, Math.round(missing / n.proteinMealRoundG) * n.proteinMealRoundG);
      const d = new Date(m.start);
      poorest = {
        position: index === 0 ? 'first' : index === marked.length - 1 ? 'last' : 'middle',
        minuteOfDay: d.getHours() * 60 + d.getMinutes(),
        proteinG: m.proteinG as number,
        missingG,
      };
    }
  }
  return { state: 'ok', date, weightKg, thresholdG, meals: marked, count, benchmark: n.proteinMealsPerDay, weekAverage, weekDays: n.weekDays, reached, poorest };
}
