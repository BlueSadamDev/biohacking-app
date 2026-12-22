// Gabarit des écrans de détail de l'onglet Sport : retour et titre, puis le contenu une fois les données lues
// (chargement et erreur gérés ici).

import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator } from 'react-native';

import { SPORT_ROWS } from '@/domain/texts/sportRows';

import { AppText } from './AppText';
import { BackHeader, Screen } from './Screen';
import { colors } from './theme';
import type { SportView, useSportView } from './useSportView';

type Props = { title: string; data: ReturnType<typeof useSportView>; children: (view: SportView) => ReactNode };

export function SportDetail({ title, data, children }: Props) {
  const router = useRouter();
  const { view, error, syncing } = data;
  return (
    <Screen bottomInset syncing={syncing}>
      <BackHeader title={title} onBack={() => router.back()} />
      {view ? (
        children(view)
      ) : error ? (
        <AppText variant="bodySmall">{SPORT_ROWS.readError}</AppText>
      ) : (
        <ActivityIndicator color={colors.text} />
      )}
    </Screen>
  );
}
