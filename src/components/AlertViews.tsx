// Composants des alertes (DESIGN.md, « Écrans du lot 2 ») : bouton Alertes de l'en-tête,
// cartes de l'historique et avis. L'alerte du jour est une ligne de l'accueil (index.tsx).
// Niveaux : « À surveiller » = `mid`, « Important » = `low`, toujours écrits en toutes lettres.

import { Pressable, StyleSheet, View } from 'react-native';

import type { StoredAlert } from '@/db/alerts';
import { ALERT_FEEDBACKS, LEVEL_LABEL, THEME_LABEL, type AlertFeedback, type AlertLevel } from '@/domain/alerts';
import { ALERT_UI } from '@/domain/texts/alerts';
import { useState } from 'react';

import { AppText } from './AppText';
import { ChevronRow } from './Buttons';
import { RichText } from './RichText';
import { WhyLink } from './CoachViews';
import { formatShortDate } from './format';
import { BellIcon } from './Icons';
import { colors, fonts, radius, TOUCH } from './theme';

export function levelColor(level: AlertLevel): string {
  return level === 'important' ? colors.low : colors.mid;
}

/** Bouton rond 44 × 44 avec une pastille de 9 px (couleur de la dernière alerte non lue). */
export function AlertsButton({ unread, level, onPress }: { unread: number; level: AlertLevel | null; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Alertes : ${unread} nouvelle${unread > 1 ? 's' : ''}`}
      onPress={onPress}
      style={({ pressed }) => [styles.round, pressed && { opacity: 0.7 }]}>
      <BellIcon size={22} />
      {unread > 0 && level && <View style={[styles.dot, { backgroundColor: levelColor(level) }]} />}
    </Pressable>
  );
}

/**
 * Avis sur une alerte (lot 5b) : trois pastilles discrètes ; le choix fait reste en surbrillance.
 * Toucher le choix déjà fait le retire (l'avis reste modifiable).
 */
export function FeedbackChips({ value, onChange }: { value: AlertFeedback | null; onChange: (v: AlertFeedback | null) => void }) {
  return (
    <View style={styles.feedback} accessibilityRole="radiogroup" accessibilityLabel={ALERT_UI.feedbackGroup}>
      {ALERT_FEEDBACKS.map((f) => {
        const on = value === f;
        return (
          <Pressable
            key={f}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={ALERT_UI.feedback[f]}
            hitSlop={8}
            onPress={() => onChange(on ? null : f)}
            style={[styles.feedbackChip, on ? styles.feedbackOn : styles.feedbackOff]}>
            <AppText style={[styles.feedbackText, { color: on ? colors.bg : colors.textSoft }]}>{ALERT_UI.feedback[f]}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Carte de l'historique : niveau · thème et date, titre, puis la charte des textes (lot 5a.1) :
 * constat (chiffre en relief), pourquoi en petit, action en dernière ligne (en relief).
 * Les alertes enregistrées avant le lot 5a.1 gardent leur texte d'origine (sans relief).
 */
export function AlertHistoryCard({
  alert,
  onWhy,
  onFeedback,
}: {
  alert: StoredAlert;
  onWhy?: () => void;
  onFeedback?: (v: AlertFeedback | null) => void;
}) {
  const color = levelColor(alert.level);
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <AppText style={[styles.kicker, styles.flex, { color }]}>
          {LEVEL_LABEL[alert.level]} · {THEME_LABEL[alert.theme]}
        </AppText>
        <AppText variant="small">{formatShortDate(alert.date)}</AppText>
      </View>
      <AppText style={styles.cardTitle}>{alert.title}</AppText>
      <RichText style={styles.finding} text={alert.finding} />
      <AppText style={styles.detail}>{alert.cause}</AppText>
      <RichText style={styles.action} text={alert.action} />
      {onFeedback && <FeedbackChips value={alert.feedback} onChange={onFeedback} />}
      {alert.persistent && <AppText variant="small">{ALERT_UI.persistent}</AppText>}
      {onWhy && <WhyLink onPress={onWhy} />}
    </View>
  );
}

/**
 * Carte compacte de l'historique (lot 5b, étape 3) : niveau et thème, date, titre, avis donné. Toucher la
 * carte la déplie : constat, cause, action, et les pastilles d'avis (toujours modifiable).
 */
export function AlertCompactCard({ alert, onFeedback }: { alert: StoredAlert; onFeedback?: (v: AlertFeedback | null) => void }) {
  const [open, setOpen] = useState(false);
  const color = levelColor(alert.level);
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${LEVEL_LABEL[alert.level]}, ${alert.title}`}
        onPress={() => setOpen((o) => !o)}
        style={styles.compactHead}>
        <View style={styles.cardHead}>
          <AppText style={[styles.kicker, styles.flex, { color }]}>
            {LEVEL_LABEL[alert.level]} · {THEME_LABEL[alert.theme]}
          </AppText>
          <AppText variant="small">{formatShortDate(alert.date)}</AppText>
        </View>
        <AppText style={styles.cardTitle}>{alert.title}</AppText>
        <AppText variant="small">
          {alert.feedback ? ALERT_UI.feedbackGiven(ALERT_UI.feedback[alert.feedback]) : ALERT_UI.noFeedback}
        </AppText>
      </Pressable>
      {open && (
        <>
          <RichText style={styles.finding} text={alert.finding} />
          <AppText style={styles.detail}>{alert.cause}</AppText>
          <RichText style={styles.action} text={alert.action} />
          {onFeedback && <FeedbackChips value={alert.feedback} onChange={onFeedback} />}
        </>
      )}
    </View>
  );
}

/** Ligne « Historique · N alertes » avec un chevron (bas de l'écran Alertes). */
export function HistoryLink({ count, onPress }: { count: number; onPress: () => void }) {
  return <ChevronRow label={ALERT_UI.historyLink(count)} onPress={onPress} />;
}

const styles = StyleSheet.create({
  compactHead: { gap: 4 },
  round: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: radius.round,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { position: 'absolute', top: 8, right: 9, width: 9, height: 9, borderRadius: 4.5 },
  feedback: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  feedbackChip: { height: 32, paddingHorizontal: 12, borderRadius: radius.round, alignItems: 'center', justifyContent: 'center' },
  feedbackOn: { backgroundColor: colors.text },
  feedbackOff: { borderWidth: 1, borderColor: colors.border },
  feedbackText: { fontFamily: fonts.body500, fontSize: 12 },
  kicker: { fontFamily: fonts.body600, fontSize: 12 },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, gap: 6 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  cardTitle: { fontFamily: fonts.body600, fontSize: 15, color: colors.text },
  finding: { fontFamily: fonts.body400, fontSize: 15, lineHeight: 21, color: colors.text },
  detail: { fontFamily: fonts.body400, fontSize: 13, color: colors.textSoft },
  action: { fontFamily: fonts.body500, fontSize: 14, color: colors.text, marginTop: 2 },
});
