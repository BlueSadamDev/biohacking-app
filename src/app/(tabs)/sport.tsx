// Onglet Sport (refonte, étape 3 ; DESIGN.md, « Refonte des écrans ») : séances à noter s'il y en a, résumé de la
// semaine, puis une ligne par mesure (force, corps, idée de la semaine). Un toucher ouvre le détail.

import { useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { PrimaryButton } from '@/components/Buttons';
import { EffortToRateCard } from '@/components/EffortToRateCard';
import { formatWeekRange } from '@/components/format';
import { ListRow, RowGroup, Section } from '@/components/ListRows';
import { RichText } from '@/components/RichText';
import { Screen } from '@/components/Screen';
import { SportSummaryCard } from '@/components/SportSummaryCard';
import { colors } from '@/components/theme';
import { useSportView } from '@/components/useSportView';
import { bodyConstat } from '@/domain/texts/bodyMeasures';
import { SPORT_SCREEN } from '@/domain/texts/sport';
import { fatRow, ideaRow, SPORT_ROWS, strengthRow, waistRow, weightRow } from '@/domain/texts/sportRows';

export default function SportScreen() {
  const router = useRouter();
  const { view, error, load, syncing, sync } = useSportView();
  const extras = view?.extras ?? null;
  const constat = extras ? bodyConstat(extras.fat, extras.waist) : null;
  const idea = view ? ideaRow(view.suggest) : null;

  return (
    <Screen refreshing={syncing} syncing={syncing} onRefresh={sync}>
      <View>
        <AppText variant="small">{view ? formatWeekRange(view.week.weekStart, view.week.weekEnd) : ' '}</AppText>
        <AppText variant="title" accessibilityRole="header">
          {SPORT_ROWS.title}
        </AppText>
      </View>
      {error && !view ? (
        <AppText variant="bodySmall">Impossible de lire tes séances. Tire vers le bas pour réessayer.</AppText>
      ) : !view ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.text} />
          <AppText variant="bodySmall" style={{ color: colors.textMuted }}>
            {SPORT_SCREEN.loading}
          </AppText>
        </View>
      ) : (
        <>
          <EffortToRateCard sessions={view.toRate} onOpen={(id) => router.push({ pathname: '/effort', params: { id } })} />
          <SportSummaryCard week={view.week} load={load} onPress={() => router.push('/detail/semaine')} />
          <Section title={SPORT_ROWS.strength} note={SPORT_ROWS.strengthNote}>
            <RowGroup>
              {view.strength.map((p) => (
                <ListRow
                  key={p.exercise}
                  row={strengthRow(p)}
                  onPress={() => router.push({ pathname: '/detail/force', params: { exercise: p.exercise } })}
                />
              ))}
            </RowGroup>
          </Section>
          <Section title={SPORT_ROWS.body}>
            {constat && <RichText variant="bodySmall" text={constat} />}
            <RowGroup>
              <ListRow row={weightRow(view.body)} onPress={() => router.push('/detail/poids')} />
              {extras && <ListRow row={fatRow(extras.fat)} onPress={() => router.push('/detail/masse-grasse')} />}
              {extras && <ListRow row={waistRow(extras.waist)} onPress={() => router.push('/detail/tour-de-taille')} />}
            </RowGroup>
          </Section>
          {idea && (
            <RowGroup>
              <ListRow row={idea} onPress={() => router.push('/detail/idee')} />
            </RowGroup>
          )}
        </>
      )}
      <PrimaryButton title="Saisir ma séance de musculation" onPress={() => router.push('/seance')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 24 },
});
