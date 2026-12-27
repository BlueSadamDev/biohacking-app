// Bilans sportifs (lot 8, étape 1 ; DESIGN.md, « Écrans du lot 8 ») : carte des bilans non lus et contenu d'un bilan.

import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ReviewContent, SportReview } from '@/domain/sportReview';
import type { SportWeek } from '@/domain/sportWeek';
import { BACKGROUND } from '@/domain/texts/background';
import { periodTitle, REVIEW, type ImprovementText, type ReviewLink, type ReviewRow, type Tone } from '@/domain/texts/sportReview';

import { AppText } from './AppText';
import { PrimaryButton, SecondaryButton } from './Buttons';
import { Card, Pill } from './Card';
import { ListRow, RowGroup, Section } from './ListRows';
import { RichText } from './RichText';
import { colors, fonts, radius, tint, TOUCH } from './theme';

const TONE: Record<Tone, string | undefined> = { good: colors.good, mid: colors.mid, neutral: undefined };

const LINKS: Record<ReviewLink, { label: string; to: Href }> = {
  week: { label: 'Organiser ma semaine', to: { pathname: '/programme-semaine' } },
  sleep: { label: 'Voir ma nuit', to: { pathname: '/detail/nuit' } },
  nutrition: { label: 'Voir mes repas', to: { pathname: '/detail/nutrition' } },
  import: { label: 'Importer une séance', to: { pathname: '/suunto' } },
  targets: { label: 'Changer mes cibles', to: { pathname: '/reglages/cibles' } },
  strength: { label: 'Voir ma force', to: { pathname: '/detail/force' } },
};

/** Onglet Coach : le bilan le plus long d'abord, les autres du même jour en lignes. */
export function UnreadReviewsCard({ reviews, onOpen }: { reviews: SportReview[]; onOpen: (id: string) => void }) {
  const [main, ...others] = reviews;
  return (
    <View style={styles.fresh}>
      <View style={styles.head}>
        <AppText variant="label" style={styles.flex}>
          {REVIEW.cardTitle(main.kind, main.period)}
        </AppText>
        <Pill text={REVIEW.fresh} color={colors.infoText} />
      </View>
      <AppText variant="constat">{main.content.headline}</AppText>
      <PrimaryButton title={REVIEW.read} onPress={() => onOpen(main.id)} />
      {others.map((r) => (
        <ListRow key={r.id} row={{ title: periodTitle(r.kind, r.period), detail: REVIEW.kindName[r.kind] }} onPress={() => onOpen(r.id)} />
      ))}
    </View>
  );
}

/** Partie « Sport » du bilan de la semaine : volume, puis les activités dont l'état a changé. */
export function SportWeekBlock({ sport }: { sport: SportWeek }) {
  return (
    <View style={styles.week}>
      <AppText variant="label">{REVIEW.weekSport}</AppText>
      <RichText text={sport.totals} />
      {(sport.progress.length > 0 || sport.practice) && <AppText variant="small">{REVIEW.weekCompared}</AppText>}
      {sport.progress.map((r) => (
        <StateRow key={r.title} row={r} />
      ))}
      {sport.practice && <RichText variant="bodySmall" text={sport.practice} />}
      {sport.unchanged && <AppText variant="small">{sport.unchanged}</AppText>}
      {sport.previous && sport.previous.length > 0 && (
        <>
          <AppText variant="small">{`${REVIEW.weekPrevious}. ${REVIEW.weekPreviousNote}`}</AppText>
          {sport.previous.map((r) => (
            <StateRow key={r.title} row={r} />
          ))}
        </>
      )}
    </View>
  );
}

function StateRow({ row }: { row: ReviewRow }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={[row.title, row.label, row.detail].filter(Boolean).join(', ')}>
      <View style={styles.rowText}>
        <AppText style={styles.rowTitle}>{row.title}</AppText>
        {row.detail && <AppText variant="small">{row.detail}</AppText>}
      </View>
      {row.label && <Pill text={row.label} color={row.tone && TONE[row.tone]} />}
      {row.value && <AppText style={styles.value}>{row.value}</AppText>}
    </View>
  );
}

const Rows = ({ rows }: { rows: ReviewRow[] }) => (
  <RowGroup>
    {rows.map((r, i) => (
      <StateRow key={i} row={r} />
    ))}
  </RowGroup>
);

/** Un point à améliorer : constat, action, « Réussi si », puis le bouton vers le bon écran. */
export function ImprovementCard({ item }: { item: Omit<ImprovementText, 'finding'> & { finding: string | null } }) {
  const router = useRouter();
  return (
    <Card style={styles.improve}>
      {item.finding && <RichText variant="constat" text={item.finding} />}
      <View style={styles.action}>
        <AppText variant="small">{REVIEW.todo}</AppText>
        <RichText text={item.action} />
      </View>
      <AppText variant="small">{REVIEW.successIf(item.success)}</AppText>
      {item.link && <SecondaryButton title={LINKS[item.link].label} onPress={() => router.push(LINKS[item.link!].to)} />}
    </Card>
  );
}

export { Rows as ReviewRows };

/** Chiffres repliés. */
export function Figures({ rows }: { rows: { label: string; value: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((v) => !v)} style={styles.toggle}>
        <AppText style={styles.toggleText}>{open ? REVIEW.figuresHide : REVIEW.figuresShow}</AppText>
      </Pressable>
      {open && (
        <RowGroup>
          {rows.map((f) => (
            <ListRow key={f.label} row={{ title: f.label, value: f.value }} />
          ))}
        </RowGroup>
      )}
    </>
  );
}

/** Contenu d'un bilan, toujours dans le même ordre. */
export function ReviewView({ review }: { review: SportReview }) {
  const c: ReviewContent = review.content;
  const month = review.kind === 'month';
  return (
    <>
      <View style={styles.block}>
        <AppText variant="title">{c.headline}</AppText>
        <AppText variant="bodySmall" style={styles.soft}>
          {c.totals}
        </AppText>
        {c.notes.map((n) => (
          <AppText key={n} variant="bodySmall" style={styles.soft}>
            {n}
          </AppText>
        ))}
      </View>
      {c.previousActions.length > 0 && (
        <Section title={REVIEW.previousActions}>
          <Rows rows={c.previousActions} />
        </Section>
      )}
      {(c.progress.length > 0 || c.fitness) && (
        <Section title={REVIEW.progress}>
          {c.comparedTo && <AppText variant="small">{c.comparedTo}</AppText>}
          <Rows rows={[...c.progress, ...(c.fitness ? [{ title: REVIEW.fitnessTitle, detail: c.fitness }] : [])]} />
        </Section>
      )}
      {c.highlights.length > 0 && c.highlightsTitle && (
        <Section title={c.highlightsTitle}>
          <Rows rows={c.highlights} />
        </Section>
      )}
      {c.balance && (
        <Section title={REVIEW.balanceTitle}>
          <Card>
            <AppText variant="bodySmall">{c.balance}</AppText>
          </Card>
        </Section>
      )}
      {c.background && c.background.length > 0 && (
        <Section title={BACKGROUND.title}>
          <Card style={styles.block}>
            {c.background.map((line) => (
              <RichText key={line} text={line} />
            ))}
            <AppText variant="small">{BACKGROUND.note}</AppText>
          </Card>
        </Section>
      )}
      {c.worked.length > 0 && (
        <Section title={REVIEW.worked}>
          <Card style={styles.block}>
            {c.worked.map((w) => (
              <RichText key={w} text={w} />
            ))}
          </Card>
        </Section>
      )}
      {!c.partial && (
        <Section title={month ? REVIEW.improve : REVIEW.priorities}>
          {c.improve.length === 0 && !c.previousActions.some((a) => a.label === REVIEW.running) && (
            <Card>
              <RichText text={REVIEW.nothingToImprove} />
            </Card>
          )}
          {c.improve.map((i) => (
            <ImprovementCard key={i.title} item={i} />
          ))}
        </Section>
      )}
      {c.actionsSummary && (
        <Section title={REVIEW.actionsTitle}>
          <Card>
            <RichText text={c.actionsSummary} />
          </Card>
        </Section>
      )}
      <Figures rows={c.figures} />
    </>
  );
}

const styles = StyleSheet.create({
  fresh: { backgroundColor: tint(colors.info), borderRadius: radius.card, padding: 16, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  block: { gap: 8 },
  week: { borderTopWidth: 1, borderColor: colors.surfaceAlt, marginTop: 14, paddingTop: 14, gap: 6 },
  soft: { color: colors.textSoft, lineHeight: 19 },
  row: { minHeight: 56, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: fonts.body600, fontSize: 15, color: colors.text },
  value: { fontFamily: fonts.display600, fontSize: 16, color: colors.text },
  improve: { gap: 12 },
  action: { gap: 2 },
  toggle: { minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' },
  toggleText: { fontFamily: fonts.body600, fontSize: 14, color: colors.textSoft },
});
