// Alertes (DESIGN.md, « Écrans du lot 5b ») : alertes récentes en deux groupes, « Aujourd'hui » puis
// « Ces 7 derniers jours », puis la ligne « Historique · N alertes » vers l'écran Historique des alertes.
// Seule la période récente est lue. Ouvrir l'écran marque les alertes comme lues.

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AlertHistoryCard, HistoryLink } from '@/components/AlertViews';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { WhySheet, type WhyRequest } from '@/components/CoachViews';
import { isCoachAvailable } from '@/coach/availability';
import { BackHeader, Screen } from '@/components/Screen';
import { colors } from '@/components/theme';
import { reloadFromDb, useHealthData } from '@/components/useHealthData';
import { countHistoryAlerts, loadRecentAlerts, markAllAlertsRead, setAlertFeedback, type StoredAlert } from '@/db/alerts';
import { getUserSettings } from '@/db/appSettings';
import { groupRecent, recentSince } from '@/domain/alertHistory';
import type { AlertFeedback } from '@/domain/alerts';
import { dayKey } from '@/domain/dates';
import { ALERT_UI } from '@/domain/texts/alerts';
import { formatTime } from '@/domain/notification';
import { SETTINGS } from '@/domain/settings';

export default function AlertsScreen() {
  const router = useRouter();
  const { recap } = useHealthData();
  const [alerts, setAlerts] = useState<StoredAlert[] | null>(null);
  const [historyCount, setHistoryCount] = useState(0);
  const [today, setToday] = useState(() => dayKey(new Date()));
  const [quiet, setQuiet] = useState<string | null>(null);
  const [coach, setCoach] = useState(false);
  const [why, setWhy] = useState<WhyRequest | null>(null);

  useFocusEffect(
    useCallback(() => {
      isCoachAvailable()
        .then(setCoach)
        .catch(() => setCoach(false));
      const day = dayKey(new Date());
      setToday(day);
      loadRecentAlerts(recentSince(day))
        .then(setAlerts)
        .catch(() => setAlerts([]));
      countHistoryAlerts(recentSince(day))
        .then(setHistoryCount)
        .catch(() => setHistoryCount(0));
      getUserSettings()
        .then((u) => setQuiet(`${formatTime(u.quietStart)} à ${formatTime(u.quietEnd)}`))
        .catch(() => setQuiet(null));
      // L'utilisateur a vu ses alertes : la pastille du bouton disparaît.
      markAllAlertsRead()
        .then(reloadFromDb)
        .catch(() => undefined);
    }, []),
  );

  // Avis (lot 5b) : affiché tout de suite, puis enregistré ; l'accueil est relu pour sa carte.
  // « Fausse alerte » : l'alerte passe aussitôt dans l'historique.
  const giveFeedback = useCallback((id: string, feedback: AlertFeedback | null) => {
    setAlerts((list) => list?.map((a) => (a.id === id ? { ...a, feedback } : a)) ?? null);
    if (feedback === 'false-alarm') setHistoryCount((n) => n + 1);
    setAlertFeedback(id, feedback)
      .then(reloadFromDb)
      .catch(() => undefined);
  }, []);

  const calibration = recap?.calibration;
  const groups = groupRecent(alerts ?? [], today);
  const card = (a: StoredAlert) => (
    <AlertHistoryCard
      key={a.id}
      alert={a}
      onFeedback={(f) => giveFeedback(a.id, f)}
      // « Pourquoi ? » seulement si le modèle du coach est installé.
      onWhy={
        coach ? () => setWhy({ task: { kind: 'why-alert', title: a.title, theme: a.theme }, date: a.date, title: a.title }) : undefined
      }
    />
  );

  return (
    <Screen bottomInset>
      <BackHeader title="Alertes" onBack={() => router.back()} />

      {calibration && !calibration.done ? (
        <Card>
          <AppText variant="bodySmall" style={styles.soft}>
            Les alertes s’activeront après {calibration.required} jours de données (
            {Math.min(calibration.nights, calibration.required)} / {calibration.required}).
          </AppText>
        </Card>
      ) : (
        <>
          {alerts !== null && groups.today.length + groups.week.length === 0 && (
            <Card>
              <AppText variant="bodySmall" style={styles.soft}>
                {ALERT_UI.noneRecent}
              </AppText>
            </Card>
          )}
          {groups.today.length > 0 && <AppText variant="label">{ALERT_UI.groupToday}</AppText>}
          {groups.today.map(card)}
          {groups.week.length > 0 && <AppText variant="label">{ALERT_UI.groupWeek}</AppText>}
          {groups.week.map(card)}
          <HistoryLink count={historyCount} onPress={() => router.push('/alertes-historique')} />
        </>
      )}

      <View style={styles.footer}>
        <AppText variant="small" style={styles.center}>
          Au plus {SETTINGS.alerts.maxPerDay} alertes par jour{quiet ? ` · silence de ${quiet}` : ''}
        </AppText>
        <AppText variant="small" style={styles.center}>
          Ces alertes ne remplacent pas un avis médical.
        </AppText>
      </View>
      <WhySheet request={why} onClose={() => setWhy(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  soft: { color: colors.textSoft },
  footer: { gap: 4, marginTop: 8 },
  center: { textAlign: 'center' },
});
