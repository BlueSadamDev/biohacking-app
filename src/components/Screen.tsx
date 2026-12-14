// Cadre commun des écrans : fond, marges de 20 px, défilement, zone sûre (encoche).

import { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackIcon } from './Icons';
import { AppText } from './AppText';
import { RoundButton } from './Buttons';
import { colors, fonts, space } from './theme';
import { SYNC } from '@/domain/texts/common';

type Props = {
  children: React.ReactNode;
  /** Tirer vers le bas pour rafraîchir. Le gros indicateur n'apparaît qu'après un geste « tirer ». */
  refreshing?: boolean;
  /** Synchro en cours (lancée par l'app ou par le geste) : petite mention discrète en bas de l'écran. */
  syncing?: boolean;
  onRefresh?: () => void;
  /** Sans barre d'onglets en bas, on ajoute la marge de la zone sûre. */
  bottomInset?: boolean;
  /** Appelé quand on arrive près du bas (chargement de la suite, lot 5b). */
  onEndReached?: () => void;
};

/** Distance au bas de la page (px) à partir de laquelle on charge la suite. */
const END_THRESHOLD = 300;
/** Place gardée en bas pendant la synchro : la mention ne cache jamais le dernier bouton. */
const SYNC_LINE_SPACE = 44;

export function Screen({ children, refreshing, onRefresh, syncing, bottomInset, onEndReached }: Props) {
  const insets = useSafeAreaInsets();
  // Le gros rond n'est montré qu'après un geste « tirer », jusqu'à la fin de ce rafraîchissement ;
  // une synchro lancée par l'app (ouverture, retour de Zepp) n'affiche que la mention discrète.
  const [pulled, setPulled] = useState(false);
  const [wasRefreshing, setWasRefreshing] = useState(!!refreshing);
  if (wasRefreshing !== !!refreshing) {
    setWasRefreshing(!!refreshing);
    if (!refreshing) setPulled(false);
  }
  return (
    <View style={styles.frame}>
      <ScrollView
        onScroll={
          onEndReached
            ? ({ nativeEvent: e }) => {
                if (e.layoutMeasurement.height + e.contentOffset.y >= e.contentSize.height - END_THRESHOLD)
                  onEndReached();
              }
            : undefined
        }
        scrollEventThrottle={onEndReached ? 200 : undefined}
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + 12,
            paddingBottom: (bottomInset ? insets.bottom : 0) + 24 + (syncing ? SYNC_LINE_SPACE : 0),
          },
        ]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={pulled && !!refreshing}
              onRefresh={() => {
                setPulled(true);
                onRefresh();
              }}
              tintColor={colors.text}
              colors={[colors.bg]}
              progressBackgroundColor={colors.text}
            />
          ) : undefined
        }>
        {children}
      </ScrollView>
      {/* Bande de fond sous la barre d'état : le texte qui défile ne passe plus sous l'heure et les icônes. */}
      <View pointerEvents="none" style={[styles.statusStrip, { height: insets.top }]} />
      {syncing && (
        <View pointerEvents="none" style={[styles.syncLine, { bottom: (bottomInset ? insets.bottom : 0) + 8 }]}>
          <ActivityIndicator size="small" color={colors.textMuted} />
          <AppText style={styles.syncText}>{SYNC.running}</AppText>
        </View>
      )}
    </View>
  );
}

/** En-tête d'un écran secondaire : bouton retour + titre. */
export function BackHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <View style={styles.header}>
      <RoundButton label="Retour" onPress={onBack}>
        <BackIcon />
      </RoundButton>
      <AppText variant="title" style={styles.headerTitle}>
        {title}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: colors.bg },
  statusStrip: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bg },
  scroll: { flex: 1, backgroundColor: colors.bg },
  syncLine: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  syncText: {
    fontFamily: fonts.body500,
    fontSize: 12,
    color: colors.textMuted,
  },
  content: { paddingHorizontal: space.screen, gap: space.block },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerTitle: { flex: 1 },
});
