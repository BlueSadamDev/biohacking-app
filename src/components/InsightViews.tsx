// Analyses affichées (DESIGN.md, « Écrans du lot 5c ») : carte d'une analyse de « Ce que tes données
// montrent » (Tendances et Découvertes) et carte d'un lien de l'écran Découvertes.

import { StyleSheet, View } from 'react-native';

import type { DiscoveryStatus } from '@/domain/discoveries';
import type { InsightCard as Insight, Journey } from '@/domain/insights';
import type { LinkedHabits } from '@/domain/analyses';
import { EXPERIMENTS } from '@/domain/texts/experiments';
import { adjustmentNote, DISCOVERIES, INSIGHTS, insightAction, insightRange, insightSentence, LINKED } from '@/domain/texts/insights';
import { plainText } from '@/domain/texts/markup';

import { AppText } from './AppText';
import { WhyLink } from './CoachViews';
import { CheckLink } from './ProposalViews';
import { RichText } from './RichText';
import { colors, fonts, radius, tint } from './theme';

/**
 * Lignes du constat données au coach pour un « Pourquoi ? » (écrites par l'app, texte nu) : pour chaque
 * estimation, constat, fourchette et certitude.
 */
export function insightFacts(insight: Insight): string[] {
  return insight.items.map((e) => `${plainText(insightSentence(e))} ${insightRange(e)} ${INSIGHTS.certainty(e.certainty)}`);
}

/**
 * Carte d'une analyse : nom et jours étudiés, puis chaque constat (chiffre en relief) avec sa fourchette
 * et sa certitude en mots, puis l'action (ou, si le résultat va contre la recherche, la mention « à confirmer »).
 * `summary` : seulement le constat le plus sûr (carte mise en avant de Tendances).
 */
export function InsightCard({
  insight,
  caloriesKcal,
  onWhy,
  onCheck,
  summary = false,
}: {
  insight: Insight;
  caloriesKcal: number | null;
  onWhy?: () => void;
  /** Cette carte porte l'expérience proposée (lot 6b). */
  onCheck?: () => void;
  summary?: boolean;
}) {
  const main = insight.items[0];
  const items = summary ? [main] : insight.items;
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <AppText style={styles.name}>{INSIGHTS.name(insight.id)}</AppText>
        <AppText variant="small">{INSIGHTS.days(insight.days, insight.yes)}</AppText>
      </View>
      {items.map((e) => (
        <View key={e.key} style={styles.item}>
          <RichText variant="constat" text={insightSentence(e)} />
          <AppText style={styles.range}>
            {insightRange(e)} {INSIGHTS.certainty(e.certainty)}
          </AppText>
          {!summary && adjustmentNote(e) !== null && (
            <View style={styles.note}>
              <RichText style={styles.noteText} text={adjustmentNote(e)!} />
            </View>
          )}
        </View>
      ))}
      {insight.unexpected ? (
        <View style={styles.unexpected}>
          <AppText style={styles.unexpectedText}>{INSIGHTS.unexpected}</AppText>
        </View>
      ) : (
        <RichText style={styles.action} text={insightAction(main, caloriesKcal)} />
      )}
      {onWhy && <WhyLink onPress={onWhy} />}
      {onCheck && <CheckLink onPress={onCheck} />}
    </View>
  );
}

/** Deux habitudes inséparables (lot 6b) : une carte à la place de leurs effets, et l'expérience à faire. */
export function LinkedCard({ pair, onExperiment }: { pair: LinkedHabits; onExperiment: (kind: LinkedHabits['habits'][number]) => void }) {
  const [a, b] = pair.habits;
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <AppText style={styles.name}>{LINKED.title(a, b)}</AppText>
        <AppText variant="small">{LINKED.share(pair.share)}</AppText>
      </View>
      <RichText variant="constat" text={LINKED.finding(a, b)} />
      <RichText style={styles.action} text={LINKED.action} />
      <CheckLink title={LINKED.experiment(EXPERIMENTS.name(a))} onPress={() => onExperiment(a)} />
    </View>
  );
}

/** Pastille d'état : « Confirmé » `good`, « Probable » `info`, « Probable · inattendu » `mid`, sinon neutre. */
function StatusPill({ status, unexpected }: { status: DiscoveryStatus; unexpected: boolean }) {
  const color =
    status === 'confirmed' ? colors.good : status === 'probable' ? (unexpected ? colors.mid : colors.info) : null;
  return (
    <View
      style={[
        styles.pill,
        color ? { backgroundColor: tint(color) } : status === 'observed' ? { backgroundColor: colors.surfaceAlt } : styles.pillOutline,
      ]}>
      <AppText style={[styles.pillText, { color: color ?? colors.textMuted }]}>{DISCOVERIES.pill(status, unexpected)}</AppText>
    </View>
  );
}

const shortDate = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

/** Carte d'un lien de l'écran Découvertes : nom et état, dernière phrase du lien, parcours daté. */
export function JourneyCard({ journey }: { journey: Journey }) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <AppText style={styles.linkName}>{DISCOVERIES.name(journey.estimateKey)}</AppText>
        <StatusPill status={journey.status} unexpected={journey.unexpected} />
      </View>
      {journey.last && <RichText style={styles.sentence} text={insightSentence({ key: journey.estimateKey, ...journey.last })} />}
      <AppText variant="small">{journey.steps.map((s) => DISCOVERIES.step(shortDate(s.day), s.status)).join(' · ')}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, gap: 10 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontFamily: fonts.body600, fontSize: 12, color: colors.infoText, flexShrink: 1 },
  item: { gap: 4 },
  range: { fontFamily: fonts.body400, fontSize: 13, color: colors.textSoft },
  note: { backgroundColor: colors.surfaceAlt, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12, marginTop: 4 },
  noteText: { fontSize: 13 },
  action: { fontSize: 14 },
  unexpected: { backgroundColor: tint(colors.mid), borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12 },
  unexpectedText: { fontFamily: fonts.body500, fontSize: 13, color: colors.mid },
  linkName: { fontFamily: fonts.body600, fontSize: 15, color: colors.text, flexShrink: 1 },
  sentence: { fontSize: 14 },
  pill: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  pillOutline: { borderWidth: 1, borderColor: colors.border },
  pillText: { fontFamily: fonts.body600, fontSize: 12 },
});
