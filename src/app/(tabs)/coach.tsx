// Onglet Coach (DESIGN.md, « Refonte des écrans », étape 4) : résumé du bilan de la semaine (le plus récent),
// conversation, questions suggérées, champ de question ; l'historique derrière un bouton.
// Le bilan dû est rédigé à l'ouverture de l'onglet. Pour les questions, le modèle est chargé à la
// première question et libéré quand on quitte l'onglet. Jamais deux modèles en même temps : pas de
// question pendant la rédaction du bilan. Sans modèle installé : une carte unique vers l'écran Modèle.
// Coach désactivé dans Réglages (étape C7) : une carte unique vers Réglages, rien n'est chargé.
// Le champ de question reste en bas, au-dessus du clavier ; la conversation défile jusqu'au dernier message.

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { PrimaryButton, RoundButton, SecondaryButton } from '@/components/Buttons';
import { Card } from '@/components/Card';
import {
  CoachAnswer,
  QuestionBubble,
  QuestionInput,
  SuggestedQuestions,
  WeekSummaryCard,
} from '@/components/CoachViews';
import { formatShortDate } from '@/components/format';
import { UnreadReviewsCard } from '@/components/SportReviewViews';
import { HistoryIcon } from '@/components/Icons';
import { Section } from '@/components/ListRows';
import { colors, fonts, space } from '@/components/theme';
import { ChatSession, lastChatRejections } from '@/coach/chatSession';
import { loadCoachContext } from '@/coach/contextLoader';
import { getInstalledModel } from '@/coach/modelStore';
import { consumeRelaunchRequest } from '@/coach/relaunchRequest';
import { generateDueWeeklyReview, generateOnDemandReview, type WeeklyJob } from '@/coach/weeklyService';
import { getUserSettings } from '@/db/appSettings';
import { loadUnreadSportReviews } from '@/db/sportReview';
import { writeDueSportReviews } from '@/db/sportReviewData';
import { loadExchanges } from '@/db/coachMessages';
import { latestDataEnds, loadLatestWeeklyReview } from '@/db/coachWeekly';
import type { CoachContext } from '@/domain/coachContext';
import { asksForValue, normalizeQuestion, suggestedQuestions, visibleExchanges, type CoachExchange } from '@/domain/coachQuestions';
import { dayKey } from '@/domain/dates';
import { hasNewDataSince, reviewId } from '@/domain/reviewHistory';
import { SETTINGS } from '@/domain/settings';
import type { SportReview } from '@/domain/sportReview';
import { COACH } from '@/domain/texts/coach';
import { REVIEW } from '@/domain/texts/sportReview';
import type { WeeklyReview } from '@/domain/weeklyReview';

export default function CoachScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [installed, setInstalled] = useState(() => getInstalledModel() !== null);
  /** Coach activé dans Réglages (null : pas encore lu). */
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [latest, setLatest] = useState<WeeklyReview | null>(null);
  const [writing, setWriting] = useState(false);
  /** Bilan en cours de rédaction : celui du dimanche, ou à la demande (« Relancer le bilan »). */
  const [writingKind, setWritingKind] = useState<'week' | 'on-demand'>('week');
  /** Des données (nuit, séance) sont arrivées depuis la rédaction du bilan affiché. */
  const [newData, setNewData] = useState(false);
  /** Essai en cours du modèle (0 : pas encore commencé) ; le texte n'est montré qu'une fois validé. */
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  /** Bilans sportifs pas encore lus (lot 8), du plus long au plus court ; écrits par l'app, sans le modèle. */
  const [unread, setUnread] = useState<SportReview[]>([]);
  const [reviewState, setReviewState] = useState<'idle' | 'writing' | 'failed'>('idle');
  const job = useRef<WeeklyJob | null>(null);
  const busy = useRef(false);
  /** Question en cours de réponse (pas de bilan relancé pendant ce temps). */
  const asking = useRef(false);

  // Questions libres.
  const [exchanges, setExchanges] = useState<CoachExchange[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState<{ question: string; attempt: number } | null>(null);
  /** Version de développement seulement : pourquoi la dernière réponse a été refusée. */
  const [devReasons, setDevReasons] = useState<{ id: string; text: string } | null>(null);
  const session = useRef<ChatSession | null>(null);
  const context = useRef<CoachContext | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  /** Suivre le bas de la conversation (après une question, pendant la réponse). */
  const follow = useRef(false);

  /** Bilan affiché sur la carte : le plus récemment rédigé, et s'il est dépassé par de nouvelles données. */
  const showReview = useCallback((review: WeeklyReview | null) => {
    setLatest(review);
    if (!review) return setNewData(false);
    latestDataEnds()
      .then((ends) => setNewData(hasNewDataSince(review.createdMs, ends)))
      .catch(() => setNewData(false));
  }, []);

  /**
   * « Relancer le bilan » (lot 5b) : bilan à la demande sur les 7 derniers jours. Mêmes règles que le bilan
   * du dimanche : pas de question pendant la rédaction, état de la rédaction avec « Arrêter » (texte montré une fois validé), rien
   * d'enregistré si l'onglet est quitté, modèle libéré ensuite.
   */
  const relaunch = useCallback(() => {
    if (busy.current || asking.current) return;
    busy.current = true;
    setError(null);
    setWritingKind('on-demand');
    setWriting(true);
    session.current?.close().catch(() => undefined);
    session.current = null;
    generateOnDemandReview(
      (t) => {
        if (t === '') setAttempt((a) => a + 1);
      },
      (j) => {
        job.current = j;
      },
    )
      .then((review) => {
        if (review) showReview(review);
      })
      .catch(() => setError(COACH.relaunchFailed))
      .finally(() => {
        busy.current = false;
        job.current = null;
        setWriting(false);
        setAttempt(0);
      });
  }, [showReview]);

  const load = useCallback((hasModel: boolean) => {
    loadLatestWeeklyReview()
      .then(showReview)
      .catch(() => showReview(null));
    if (!hasModel) return;
    Promise.all([loadExchanges().catch(() => []), loadCoachContext().catch(() => null)]).then(([recent, ctx]) => {
      // Lot 5b : les échanges du jour, ou les 5 derniers ; les autres sont dans « Conversations précédentes ».
      const all = visibleExchanges(recent, dayKey(new Date()));
      setExchanges(all);
      context.current = ctx;
      setSuggestions(ctx ? suggestedQuestions(ctx, all) : [...SETTINGS.coach.questions.general]);
    });
    // « Relancer le bilan » demandé depuis le bilan ouvert : remplace le bilan dû.
    if (consumeRelaunchRequest()) return relaunch();
    if (busy.current) return;
    // Bilan dû (dimanche, ou premier passage suivant) : rédigé maintenant, modèle libéré ensuite.
    busy.current = true;
    setError(null);
    setWritingKind('week');
    generateDueWeeklyReview(
      // Le coach signale chaque nouvel essai par un texte vide ; le brouillon lui-même n'est pas affiché.
      (t) => {
        setWriting(true);
        if (t === '') setAttempt((a) => a + 1);
      },
      (j) => {
        job.current = j;
      },
    )
      .then((review) => {
        if (review) showReview(review);
      })
      .catch(() => setError(COACH.weeklyFailed))
      .finally(() => {
        busy.current = false;
        job.current = null;
        setWriting(false);
        setAttempt(0);
      });
  }, [relaunch, showReview]);

  const loadSportReviews = useCallback(() => {
    const show = () => loadUnreadSportReviews().then(setUnread);
    show()
      .then(() => writeDueSportReviews(new Date(), () => setReviewState('writing')))
      .then(show)
      .then(() => setReviewState('idle'))
      .catch(() => setReviewState('failed'));
  }, []);

  const refresh = useCallback(() => {
    const hasModel = getInstalledModel() !== null;
    setInstalled(hasModel);
    follow.current = false;
    // Coach désactivé dans Réglages : rien n'est chargé ni rédigé.
    getUserSettings()
      .then((u) => u.coachEnabled)
      .catch(() => true)
      .then((on) => {
        setEnabled(on);
        if (!on) return;
        load(hasModel);
        loadSportReviews();
      });
  }, [load, loadSportReviews]);

  useFocusEffect(
    useCallback(() => {
      refresh();
      // Sortie de l'onglet : la génération en cours s'arrête et le modèle des questions est libéré.
      return () => {
        // Bilan en cours : interrompu sans être enregistré (rédigé à la prochaine visite).
        job.current?.cancel().catch(() => undefined);
        session.current?.close().catch(() => undefined);
        session.current = null;
      };
    }, [refresh]),
  );

  const ask = useCallback(
    async (text: string) => {
      const question = normalizeQuestion(text);
      if (!question || pending || busy.current) return;
      setDraft('');
      setError(null);
      follow.current = true;
      asking.current = true;
      setPending({ question, attempt: 0 });
      if (!session.current) session.current = new ChatSession();
      try {
        const exchange = await session.current.ask(question, (t) => {
          if (t === '') setPending((p) => (p ? { ...p, attempt: p.attempt + 1 } : p));
        });
        if (exchange) {
          const all = visibleExchanges([...exchanges, exchange], dayKey(new Date()));
          setExchanges(all);
          if (__DEV__ && lastChatRejections.length) setDevReasons({ id: exchange.id, text: lastChatRejections.join('\n') });
          // Nouvelles suggestions : relances sur le sujet de cette question.
          if (context.current) setSuggestions(suggestedQuestions(context.current, all));
        }
      } catch {
        setError('Le coach n’a pas pu répondre. Réessaie dans un instant.');
      } finally {
        asking.current = false;
        setPending(null);
      }
    },
    [pending, exchanges],
  );

  const stop = useCallback(() => {
    session.current?.stop().catch(() => undefined);
  }, []);

  return (
    <KeyboardAvoidingView style={styles.root} behavior="padding">
      <ScrollView
        ref={scroll}
        style={styles.root}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => follow.current && scroll.current?.scrollToEnd({ animated: true })}>
        <View style={styles.header}>
          <AppText variant="title" style={styles.title}>
            Coach
          </AppText>
          {enabled && (
            <RoundButton label={COACH.historyButton} onPress={() => router.push('/coach-historique')}>
              <HistoryIcon size={22} />
            </RoundButton>
          )}
        </View>

        {enabled && unread.length > 0 && (
          <UnreadReviewsCard reviews={unread} onOpen={(id) => router.push({ pathname: '/bilan-sport', params: { id } })} />
        )}
        {enabled && reviewState !== 'idle' && unread.length === 0 && (
          <AppText variant="bodySmall" style={styles.center}>
            {reviewState === 'writing' ? REVIEW.writing : REVIEW.failed}
          </AppText>
        )}
        {enabled === null ? null : !enabled ? (
          <Card style={styles.intro}>
            <AppText variant="strong">Le coach est désactivé</AppText>
            <AppText variant="bodySmall" style={styles.soft}>
              Pas de bilan de la semaine ni de réponse à tes questions tant qu’il est désactivé. Le modèle reste
              installé et ta conversation est gardée : tu peux le réactiver dans Réglages.
            </AppText>
            <SecondaryButton title="Ouvrir les Réglages" onPress={() => router.push('/reglages/coach')} />
          </Card>
        ) : !installed ? (
          <Card style={styles.intro}>
            <AppText variant="strong">Un coach qui explique tes chiffres</AppText>
            <AppText variant="bodySmall" style={styles.soft}>
              Chaque semaine, il fait le bilan de ce qui a marché et de ce qui coince, et propose 2 actions. Il répond
              aussi à tes questions. Il tourne entièrement sur ton téléphone, sans Internet, et n’invente aucun
              chiffre : les chiffres viennent de l’app.
            </AppText>
            <AppText variant="bodySmall" style={styles.soft}>
              Pour l’activer, installe une fois le fichier du modèle.
            </AppText>
            <PrimaryButton title="Installer le modèle du coach" onPress={() => router.push('/coach-modele')} />
          </Card>
        ) : (
          <>
            {writing && (
              <Card style={styles.intro}>
                <View style={styles.writingHead}>
                  <ActivityIndicator color={colors.text} />
                  <AppText variant="strong">{writingKind === 'week' ? COACH.writingWeek : COACH.writingOnDemand}</AppText>
                </View>
                {COACH.attempt(attempt) ? (
                  <AppText variant="bodySmall" style={styles.soft}>
                    {COACH.attempt(attempt)}
                  </AppText>
                ) : null}
                <SecondaryButton title="Arrêter" onPress={() => job.current?.stop()} />
              </Card>
            )}
            {!writing && latest && (
              <Section
                title={COACH.yourWeek}
                note={`${formatShortDate(latest.weekStart)} – ${formatShortDate(latest.weekEnd)}${
                  latest.kind === 'on-demand' ? ` · ${COACH.provisional}` : ''
                }`}>
                <WeekSummaryCard
                  review={latest}
                  onOpen={() => router.push({ pathname: '/coach-bilan', params: { id: reviewId(latest), latest: '1' } })}
                />
              </Section>
            )}
            {!writing && !latest && !error && (
              <AppText variant="bodySmall" style={styles.center}>
                {COACH.firstReview}
              </AppText>
            )}
            {!writing && latest && newData && <AppText style={styles.newData}>{COACH.newData}</AppText>}
            {/* Relancer : sur l'écran seulement quand c'est utile, sinon dans le bilan ouvert. */}
            {!writing && (newData || !latest) && (
              <SecondaryButton title={COACH.relaunch} onPress={relaunch} disabled={!!pending} />
            )}

            {exchanges.map((e) => (
              <View key={e.id} style={styles.exchange}>
                <QuestionBubble text={e.question} />
                {e.answer ? (
                  <CoachAnswer text={e.answer} facts={e.facts} factsOpen={asksForValue(e.question)} />
                ) : (
                  <AppText variant="small">{COACH.stoppedAnswer}</AppText>
                )}
                {__DEV__ && devReasons?.id === e.id && (
                  <AppText variant="small" style={styles.soft}>
                    {`Contrôle (version de développement) :\n${devReasons.text}`}
                  </AppText>
                )}
              </View>
            ))}
            {pending && (
              <View style={styles.exchange}>
                <QuestionBubble text={pending.question} />
                <View style={styles.writingHead}>
                  <ActivityIndicator color={colors.text} />
                  <AppText variant="small">{COACH.preparingAnswer}</AppText>
                </View>
                {COACH.attempt(pending.attempt) ? (
                  <AppText variant="small" style={styles.soft}>
                    {COACH.attempt(pending.attempt)}
                  </AppText>
                ) : null}
              </View>
            )}
            {error && (
              <AppText variant="bodySmall" style={[styles.center, styles.soft]}>
                {error}
              </AppText>
            )}

            {exchanges.length > 0 && <AppText style={styles.notice}>{COACH.separateAnswers}</AppText>}
            {!pending && suggestions.length > 0 && (
              <Section title={COACH.askCoach}>
                <SuggestedQuestions questions={suggestions} onAsk={ask} disabled={writing} />
              </Section>
            )}
          </>
        )}
      </ScrollView>
      {/* Bande de fond sous la barre d'état, comme sur les autres écrans. */}
      <View pointerEvents="none" style={[styles.statusStrip, { height: insets.top }]} />

      {installed && enabled && (
        <View style={styles.inputBar}>
          <QuestionInput
            value={draft}
            onChange={setDraft}
            onSend={() => ask(draft)}
            onStop={stop}
            running={!!pending}
            maxLength={SETTINGS.coach.questions.maxLength}
          />
          <AppText style={styles.notice}>{COACH.privacyNotice}</AppText>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  statusStrip: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bg },
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space.screen, paddingBottom: 16, gap: space.block },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1 },
  intro: { gap: 12 },
  writingHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  exchange: { gap: 8 },
  soft: { color: colors.textSoft },
  newData: { fontFamily: fonts.body500, fontSize: 13, color: colors.infoText },
  center: { textAlign: 'center' },
  notice: { fontSize: 11, color: colors.tabInactive, textAlign: 'center' },
  inputBar: {
    paddingHorizontal: space.screen,
    paddingTop: 8,
    paddingBottom: 8,
    gap: 6,
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceAlt,
  },
});
