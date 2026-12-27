// Composants du coach (DESIGN.md, « Écrans du lot 4 ») : résumé de la semaine,
// carte « Bilan de la semaine », lien « Pourquoi ? », bulle de réponse et panneau du bas.

import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { explain, type ExplainJob } from '@/coach/explainService';
import type { CoachTask } from '@/domain/coachPrompt';
import type { CoachOutcome } from '@/domain/coachRun';
import { COACH } from '@/domain/texts/coach';
import { joinList } from '@/domain/texts/common';
import { itemsNotInSynthesis, type WeeklyReview } from '@/domain/weeklyReview';

import { AppText } from './AppText';
import { SecondaryButton } from './Buttons';
import { formatShortDate } from './format';
import { SendIcon, StopIcon } from './Icons';
import { RichText } from './RichText';
import { SportWeekBlock } from './SportReviewViews';
import { colors, fonts, radius, TOUCH } from './theme';

/** Lien « Pourquoi ? » en bas d'une carte alerte ou lien observé (masqué sans modèle : à l'appelant). */
export function WhyLink({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Pourquoi ? Explication du coach"
      onPress={onPress}
      hitSlop={10}
      style={({ pressed }) => [styles.why, pressed && { opacity: 0.7 }]}>
      <AppText style={styles.whyText}>Pourquoi ?</AppText>
    </Pressable>
  );
}

/**
 * Bulle de réponse du coach : explication (14), lignes « Action : » (14/600), chiffres utilisés (11).
 * `factsOpen` : chiffres affichés d'emblée (question qui demande une valeur, « combien »).
 */
export function CoachAnswer({ text, facts, factsOpen = false }: { text: string; facts: string[]; factsOpen?: boolean }) {
  const lines = text.split('\n').filter((l) => l.trim());
  return (
    <View style={styles.bubble}>
      {lines.map((l, i) => (
        <AppText key={i} style={/^\s*action\s*:/i.test(l) ? styles.answerAction : styles.answer}>
          {l}
        </AppText>
      ))}
      {facts.length > 0 && <FactsToggle text={facts.join(' ')} initiallyShown={factsOpen} />}
    </View>
  );
}

/** « Chiffres utilisés » repliés par défaut (ouverts si demandé) : un appui les affiche, un autre les masque. */
function FactsToggle({ text, initiallyShown = false }: { text: string; initiallyShown?: boolean }) {
  const [shown, setShown] = useState(initiallyShown);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: shown }}
        hitSlop={10}
        onPress={() => setShown((v) => !v)}
        style={({ pressed }) => [styles.factsToggle, pressed && { opacity: 0.7 }]}>
        <AppText style={styles.factsToggleText}>
          {shown ? 'Masquer les chiffres utilisés' : 'Voir les chiffres utilisés'}
        </AppText>
      </Pressable>
      {shown && <AppText style={styles.facts}>{text}</AppText>}
    </>
  );
}

/** Bulle de question (à droite) : fond track, rayon 16 16 4 16, largeur maximale 80 %. */
export function QuestionBubble({ text }: { text: string }) {
  return (
    <View style={styles.question}>
      <AppText style={styles.answer}>{text}</AppText>
    </View>
  );
}

/** Questions suggérées : mêmes pastilles que les filtres (contour border, texte textSoft). */
export function SuggestedQuestions({ questions, onAsk, disabled }: { questions: string[]; onAsk: (q: string) => void; disabled?: boolean }) {
  return (
    <View style={styles.chips}>
      {questions.map((q) => (
        <Pressable
          key={q}
          accessibilityRole="button"
          accessibilityHint="Pose cette question au coach"
          disabled={disabled}
          onPress={() => onAsk(q)}
          style={({ pressed }) => [styles.chip, (pressed || disabled) && { opacity: 0.6 }]}>
          <AppText style={styles.chipText}>{q}</AppText>
        </Pressable>
      ))}
    </View>
  );
}

/**
 * Champ de question : champ de 48 px + bouton carré 48 × 48 (fond text, flèche bg), « Envoyer » ;
 * pendant la rédaction, le bouton devient « Arrêter ».
 */
export function QuestionInput({
  value,
  onChange,
  onSend,
  onStop,
  running,
  maxLength,
}: {
  value: string;
  onChange: (t: string) => void;
  onSend: () => void;
  onStop: () => void;
  running: boolean;
  maxLength: number;
}) {
  return (
    <View style={styles.inputRow}>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder="Pose ta question au coach"
        placeholderTextColor={colors.tabInactive}
        style={styles.input}
        maxLength={maxLength}
        returnKeyType="send"
        onSubmitEditing={onSend}
        editable={!running}
        accessibilityLabel="Question au coach"
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={running ? 'Arrêter' : 'Envoyer'}
        onPress={running ? onStop : onSend}
        style={({ pressed }) => [styles.send, pressed && { opacity: 0.7 }]}>
        {running ? <StopIcon color={colors.bg} /> : <SendIcon color={colors.bg} />}
      </Pressable>
    </View>
  );
}

export type WhyRequest = { task: CoachTask; date: string | null; title: string };

/** Panneau du bas « Pourquoi ? » : le modèle est chargé à l'ouverture et libéré à la fermeture. */
export function WhySheet({ request, onClose }: { request: WhyRequest | null; onClose: () => void }) {
  return (
    <Modal visible={!!request} transparent animationType="slide" onRequestClose={onClose}>
      {/* Contenu monté seulement pendant l'ouverture : chaque « Pourquoi ? » repart de zéro. */}
      {request && <WhyContent request={request} onClose={onClose} />}
    </Modal>
  );
}

function WhyContent({ request, onClose }: { request: WhyRequest; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  /** Essai en cours du modèle ; le texte n'est montré qu'une fois validé (décembre 2026). */
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<CoachOutcome | null>(null);
  const [failed, setFailed] = useState(false);
  const job = useRef<ExplainJob | null>(null);

  useEffect(() => {
    let alive = true;
    explain(request.task, request.date, (t) => alive && t === '' && setAttempt((a) => a + 1), (j) => (job.current = j))
      .then((o) => alive && (o ? setOutcome(o) : setFailed(true)))
      .catch(() => alive && setFailed(true))
      .finally(() => {
        job.current = null;
      });
    return () => {
      // Fermeture : on arrête la génération ; le modèle est libéré par explain().
      alive = false;
      job.current?.stop().catch(() => undefined);
    };
  }, [request]);

  const running = !outcome && !failed;

  return (
    <>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fermer" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <AppText variant="label">Pourquoi ?</AppText>
        <AppText variant="strong">{request.title}</AppText>
        <ScrollView style={styles.sheetBody} contentContainerStyle={styles.sheetContent}>
          {running && (
            <View style={styles.bubble}>
              <View style={styles.loading}>
                <ActivityIndicator color={colors.text} />
                <AppText variant="small">{COACH.preparingWhy}</AppText>
              </View>
              {COACH.attempt(attempt) ? <AppText variant="small">{COACH.attempt(attempt)}</AppText> : null}
            </View>
          )}
          {outcome &&
            (outcome.text ? (
              <CoachAnswer text={outcome.text} facts={outcome.facts} />
            ) : (
              <AppText variant="small">Explication arrêtée.</AppText>
            ))}
          {failed && <AppText variant="small">Le coach n’a pas pu répondre. Vérifie l’écran « Modèle du coach ».</AppText>}
        </ScrollView>
        <AppText style={styles.notice}>Le coach explique tes chiffres, il n’en invente pas. Ce n’est pas un avis médical.</AppText>
        {running ? (
          <SecondaryButton title="Arrêter" onPress={() => job.current?.stop()} />
        ) : (
          <SecondaryButton title="Fermer" onPress={onClose} />
        )}
      </View>
    </>
  );
}

/**
 * Résumé du bilan sur l'onglet Coach (refonte, étape 4) : la phrase de synthèse, les actions numérotées,
 * puis « Voir les chiffres », qui ouvre le bilan complet.
 */
export function WeekSummaryCard({ review, onOpen }: { review: WeeklyReview; onOpen: () => void }) {
  return (
    <View style={styles.summary}>
      {review.headline ? (
        // Lot 8 : bilan écrit par l'app. Le titre en grand, puis les phrases en texte courant.
        <>
          <AppText style={styles.summarySynthesis}>{review.headline}</AppText>
          <RichText style={styles.story} text={review.synthesis} />
        </>
      ) : (
        <AppText style={styles.summarySynthesis}>{review.synthesis}</AppText>
      )}
      {review.sport && <SportWeekBlock sport={review.sport} />}
      {review.actions.length > 0 && <AppText style={styles.todo}>{COACH.todo}</AppText>}
      {review.actions.map((a, i) => (
        <View key={i} style={[styles.actionRow, i > 0 && styles.actionSeparator]}>
          <View style={styles.number}>
            <AppText style={styles.numberText}>{i + 1}</AppText>
          </View>
          <RichText style={styles.summaryAction} text={a} />
        </View>
      ))}
      <Pressable
        accessibilityRole="button"
        onPress={onOpen}
        style={({ pressed }) => [styles.seeFigures, pressed && { opacity: 0.7 }]}>
        <AppText style={styles.seeFiguresText}>{COACH.seeFigures}</AppText>
      </Pressable>
    </View>
  );
}

/**
 * Bilan complet (ouvert par « Voir les chiffres » et depuis l'historique). Lot 5b : sous le titre, « Rédigé le
 * [jour] à [heure] » (« · provisoire » pour un bilan à la demande). `factsOpen` : chiffres affichés d'emblée.
 */
export function WeeklyReviewCard({ review, factsOpen = false }: { review: WeeklyReview; factsOpen?: boolean }) {
  const written = new Date(review.createdMs);
  const day = written.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const time = `${String(written.getHours()).padStart(2, '0')}:${String(written.getMinutes()).padStart(2, '0')}`;
  const worked = itemsNotInSynthesis(review.worked, review.synthesis);
  const stuck = itemsNotInSynthesis(review.stuck, review.synthesis);
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <AppText style={styles.label}>Bilan de la semaine</AppText>
        <AppText variant="small">
          {formatShortDate(review.weekStart)} – {formatShortDate(review.weekEnd)}
        </AppText>
      </View>
      <AppText variant="small">
        {COACH.writtenAt(day, time)}
        {review.kind === 'on-demand' ? ` · ${COACH.provisional}` : ''}
      </AppText>
      {review.headline && <AppText style={styles.synthesis}>{review.headline}</AppText>}
      {review.headline ? <RichText style={styles.story} text={review.synthesis} /> : <AppText style={styles.synthesis}>{review.synthesis}</AppText>}
      {/* Points déjà dits par la synthèse : pas répétés en dessous. */}
      {worked.length > 0 && <Line label="Ce qui a marché" color={colors.good} text={`${joinList(worked)}.`} />}
      {stuck.length > 0 && <Line label="Ce qui coince" color={colors.mid} text={`${joinList(stuck)}.`} />}
      {review.sport && <SportWeekBlock sport={review.sport} />}
      {review.sport?.finding && <RichText variant="bodySmall" text={review.sport.finding} />}
      <View style={styles.separator} />
      <AppText variant="small">
        {review.actions.length > 1 ? `Tes ${review.actions.length} actions pour la semaine` : 'Ton action pour la semaine'}
      </AppText>
      {review.actions.map((a, i) => (
        <RichText key={i} style={styles.action} text={`${i + 1}. ${a}`} />
      ))}
      {review.facts.length > 0 && <FactsToggle text={review.facts.join(' · ')} initiallyShown={factsOpen} />}
    </View>
  );
}

function Line({ label, color, text }: { label: string; color: string; text: string }) {
  return (
    <AppText style={styles.line}>
      <AppText style={[styles.lineLabel, { color }]}>{label} : </AppText>
      {text}
    </AppText>
  );
}

const styles = StyleSheet.create({
  why: { minHeight: TOUCH, justifyContent: 'center', alignSelf: 'flex-start' },
  whyText: { fontFamily: fonts.body600, fontSize: 13, color: colors.infoText },
  bubble: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderBottomRightRadius: 16,
    borderBottomLeftRadius: 4,
    padding: 14,
    gap: 8,
    maxWidth: '88%',
  },
  question: {
    alignSelf: 'flex-end',
    backgroundColor: colors.track,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderBottomRightRadius: 4,
    borderBottomLeftRadius: 16,
    padding: 14,
    maxWidth: '80%',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: TOUCH,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  chipText: { fontFamily: fonts.body500, fontSize: 13, color: colors.textSoft },
  inputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    flex: 1,
    height: 48,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: 14,
    paddingHorizontal: 14,
    color: colors.text,
    fontFamily: fonts.body400,
    fontSize: 14,
  },
  send: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  answer: { fontFamily: fonts.body400, fontSize: 14, color: colors.text },
  answerAction: { fontFamily: fonts.body600, fontSize: 14, color: colors.text },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.5)' },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    borderColor: colors.surfaceAlt,
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 12,
    maxHeight: '80%',
  },
  sheetBody: { flexGrow: 0 },
  sheetContent: { gap: 12 },
  notice: { fontSize: 11, color: colors.tabInactive, textAlign: 'center' },
  summary: { backgroundColor: colors.surface, borderRadius: radius.card, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 4 },
  summarySynthesis: { fontFamily: fonts.display600, fontSize: 21, lineHeight: 28, color: colors.text },
  todo: { fontFamily: fonts.body500, fontSize: 13, color: colors.textMuted, marginTop: 14 },
  actionRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  actionSeparator: { borderTopWidth: 1, borderColor: colors.surfaceAlt },
  number: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.track, alignItems: 'center', justifyContent: 'center' },
  numberText: { fontFamily: fonts.display600, fontSize: 14, color: colors.text },
  summaryAction: { flex: 1, fontFamily: fonts.body500, fontSize: 15, color: colors.text },
  seeFigures: { minHeight: TOUCH, justifyContent: 'center', borderTopWidth: 1, borderColor: colors.surfaceAlt },
  seeFiguresText: { fontFamily: fonts.body600, fontSize: 14, color: colors.infoText },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, gap: 8 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: {
    fontFamily: fonts.body600,
    fontSize: 12,
    color: colors.infoText,
    textTransform: 'uppercase',
    letterSpacing: 12 * 0.08,
  },
  synthesis: { fontFamily: fonts.body600, fontSize: 15, color: colors.text },
  story: { fontFamily: fonts.body400, fontSize: 15, lineHeight: 22, color: colors.text, marginTop: 8 },
  line: { fontFamily: fonts.body400, fontSize: 13, color: colors.textSoft },
  lineLabel: { fontFamily: fonts.body600, fontSize: 13 },
  separator: { height: 1, backgroundColor: colors.surfaceAlt, marginVertical: 4 },
  action: { fontFamily: fonts.body600, fontSize: 14, color: colors.text },
  facts: { fontFamily: fonts.body400, fontSize: 11, color: colors.tabInactive, marginTop: 4 },
  factsToggle: { alignSelf: 'flex-start', minHeight: 24, justifyContent: 'center', marginTop: 4 },
  factsToggleText: { fontFamily: fonts.body600, fontSize: 12, color: colors.infoText },
});
