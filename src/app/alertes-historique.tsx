// Historique des alertes (DESIGN.md, « Écrans du lot 5b ») : alertes de plus de 7 jours et « Fausse
// alerte », groupées par mois du plus récent au plus ancien, avec le filtre par thème. Cartes compactes
// qui se déplient. Chargement mois par mois en descendant (un mois de plus en arrivant en bas).

import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { AlertCompactCard } from '@/components/AlertViews';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { BackHeader, Screen } from '@/components/Screen';
import { ChoiceChips } from '@/components/SettingsControls';
import { colors, fonts } from '@/components/theme';
import { reloadFromDb } from '@/components/useHealthData';
import { historyAlertMonths, loadHistoryAlertsOfMonth, setAlertFeedback, type StoredAlert } from '@/db/alerts';
import { recentSince } from '@/domain/alertHistory';
import type { AlertFeedback, AlertTheme } from '@/domain/alerts';
import { dayKey } from '@/domain/dates';
import { ALERT_UI, monthTitle } from '@/domain/texts/alerts';

type Filter = 'all' | AlertTheme;
const FILTERS = [
  { value: 'all', label: 'Toutes' },
  { value: 'recovery', label: 'Récupération' },
  { value: 'load', label: 'Charge' },
  { value: 'nutrition', label: 'Nutrition' },
] as const;

export default function AlertHistoryScreen() {
  const router = useRouter();
  const [since] = useState(() => recentSince(dayKey(new Date())));
  const [filter, setFilter] = useState<Filter>('all');
  /** Mois qui ont des alertes dans l'historique (null : pas encore lus). */
  const [months, setMonths] = useState<string[] | null>(null);
  /** Mois chargés, dans l'ordre, avec leurs alertes. */
  const [loaded, setLoaded] = useState<{ month: string; alerts: StoredAlert[] }[]>([]);
  const loading = useRef(false);

  const loadNext = useCallback(
    async (all: string[], current: number) => {
      if (loading.current || current >= all.length) return;
      loading.current = true;
      try {
        const month = all[current];
        const alerts = await loadHistoryAlertsOfMonth(month, since);
        setLoaded((list) => (list.some((m) => m.month === month) ? list : [...list, { month, alerts }]));
      } catch {
        // Mois illisible : on s'arrête là (l'écran reste utilisable).
      } finally {
        loading.current = false;
      }
    },
    [since],
  );

  useEffect(() => {
    historyAlertMonths(since)
      .then((all) => {
        setMonths(all);
        return loadNext(all, 0);
      })
      .catch(() => setMonths([]));
  }, [since, loadNext]);

  const onEndReached = useCallback(() => {
    if (months) loadNext(months, loaded.length);
  }, [months, loaded.length, loadNext]);

  const giveFeedback = useCallback((id: string, feedback: AlertFeedback | null) => {
    setLoaded((list) => list.map((m) => ({ ...m, alerts: m.alerts.map((a) => (a.id === id ? { ...a, feedback } : a)) })));
    setAlertFeedback(id, feedback)
      .then(reloadFromDb)
      .catch(() => undefined);
  }, []);

  const shown = loaded
    .map((m) => ({ ...m, alerts: m.alerts.filter((a) => filter === 'all' || a.theme === filter) }))
    .filter((m) => m.alerts.length > 0);

  return (
    <Screen bottomInset onEndReached={onEndReached}>
      <BackHeader title={ALERT_UI.historyTitle} onBack={() => router.back()} />
      <AppText variant="small">{ALERT_UI.historyHelp}</AppText>
      <ChoiceChips<Filter> label="Filtrer par thème" options={FILTERS} value={filter} onChange={setFilter} />
      {months !== null && months.length === 0 && (
        <Card>
          <AppText variant="bodySmall" style={styles.soft}>
            {ALERT_UI.historyNone}
          </AppText>
        </Card>
      )}
      {months !== null && months.length > 0 && shown.length === 0 && loaded.length >= months.length && (
        <Card>
          <AppText variant="bodySmall" style={styles.soft}>
            {ALERT_UI.historyThemeNone}
          </AppText>
        </Card>
      )}
      {shown.map((m) => (
        <MonthGroup key={m.month} month={m.month} alerts={m.alerts} onFeedback={giveFeedback} />
      ))}
      {/* Mois suivants : en arrivant en bas, ou avec ce lien (page trop courte pour défiler, filtre vide). */}
      {months !== null && loaded.length < months.length && (
        <Pressable accessibilityRole="button" hitSlop={10} onPress={onEndReached} style={styles.more}>
          <AppText style={styles.moreText}>{ALERT_UI.loadPreviousMonth}</AppText>
        </Pressable>
      )}
    </Screen>
  );
}

function MonthGroup({
  month,
  alerts,
  onFeedback,
}: {
  month: string;
  alerts: StoredAlert[];
  onFeedback: (id: string, f: AlertFeedback | null) => void;
}) {
  return (
    <>
      <AppText variant="label">{monthTitle(month)}</AppText>
      {alerts.map((a) => (
        <AlertCompactCard key={a.id} alert={a} onFeedback={(f) => onFeedback(a.id, f)} />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  soft: { color: colors.textSoft },
  more: { alignSelf: 'center', paddingVertical: 12 },
  moreText: { fontFamily: fonts.body600, fontSize: 13, color: '#7DB8FF' },
});
