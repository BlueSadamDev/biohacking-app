// Détail Nutrition (lot 6, étape 2 ; DESIGN.md, « Nutrition : repas protéinés ») : la carte « Nutrition
// d'hier » (inchangée), puis la carte « Repas protéinés ». Ouvert depuis la ligne « Protéines d'hier » de l'accueil.

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

import { AppText } from '@/components/AppText';
import { NutritionCard } from '@/components/NutritionCard';
import { ProteinMealsCard } from '@/components/ProteinMealsCard';
import { BackHeader, Screen } from '@/components/Screen';
import { loadYesterdayNutrition, loadYesterdayProteinMeals } from '@/db/nutritionData';
import { dayKey } from '@/domain/dates';
import type { NutritionDayView } from '@/domain/nutrition';
import type { ProteinMeals } from '@/domain/proteinMeals';
import { PROTEIN_MEALS } from '@/domain/texts/proteinMeals';

export default function NutritionDetailScreen() {
  const router = useRouter();
  const [view, setView] = useState<NutritionDayView | null>(null);
  const [meals, setMeals] = useState<ProteinMeals | null>(null);
  const [error, setError] = useState(false);

  const refresh = useCallback(() => {
    const now = new Date();
    const today = dayKey(now);
    Promise.all([loadYesterdayNutrition(today, now), loadYesterdayProteinMeals(today, now)])
      .then(([n, m]) => {
        setView(n);
        setMeals(m);
        setError(false);
      })
      .catch(() => setError(true));
  }, []);
  useFocusEffect(refresh);

  return (
    <Screen bottomInset>
      <BackHeader title={PROTEIN_MEALS.screenTitle} onBack={() => router.back()} />
      {error && <AppText variant="bodySmall">{PROTEIN_MEALS.readError}</AppText>}
      <NutritionCard view={view} />
      <ProteinMealsCard view={meals} />
    </Screen>
  );
}
