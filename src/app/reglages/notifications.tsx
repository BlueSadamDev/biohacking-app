// Réglages > Notifications (refonte des écrans, étape 4) : récap, silence, alertes, rappels, et
// ajustement des seuils d'alerte d'après les avis (lot 5c, étape 4).

import { TODAY_PLAN } from '@/domain/texts/programToday';
import { EFFORT_REACHED } from '@/domain/texts/effortTarget';
import { loadWakePlan } from '@/db/wakePlan';
import { NO_WAKE_PLAN } from '@/domain/wakePlan';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import { AdjustedAlertRow, TuningProposalCard } from '@/components/AlertTuningViews';
import { BackHeader, Screen } from '@/components/Screen';
import { SettingRow, SettingsGroup, Switch, TimeStepper } from '@/components/SettingsControls';
import { useAlertTuning } from '@/components/useAlertTuning';
import { useUserSettings } from '@/components/useUserSettings';
import { loadTuningDecisions, saveTuningDecision, setForcedTuningRule } from '@/db/alertTuning';
import { getUserSettings } from '@/db/appSettings';
import { loadExperiments } from '@/db/experiments';
import { loadNights } from '@/db/healthData';
import { loadPeriods } from '@/db/periods';
import { currentLevels, type AdjustedAlert, type TuningKind, type TuningProposal } from '@/domain/alertTuning';
import { dayKey } from '@/domain/dates';
import { BACKUP_SETTING } from '@/domain/texts/backup';
import { RECAP_SETTINGS, REMINDER_SETTINGS } from '@/domain/texts/reminders';
import { experimentSchedule } from '@/domain/experiments';
import { reminderTime, runningExperiment } from '@/domain/experimentView';
import { formatTime, shiftTime, type TimeOfDay } from '@/domain/notification';
import type { UserSettings } from '@/domain/profile';
import { SETTINGS } from '@/domain/settings';
import { bedtimeReminderAt, buildSleepPrep, reminderMinuteOfDay } from '@/domain/sleepPrep';
import { clock, EXPERIMENT_SETTINGS } from '@/domain/texts/experiments';
import { ALERT_TUNING, REGLAGES } from '@/domain/texts/reglages';
import { SETTINGS_ROWS } from '@/domain/texts/reglagesRows';
import { BEDTIME_REMINDER_SETTING } from '@/domain/texts/sleepPrep';

/** Lot 5e : expérience en cours, et heure du rappel d'aujourd'hui (sans tenir compte de l'interrupteur). */
async function loadExperimentReminder(user: UserSettings): Promise<{ running: boolean; todayAt: string | null }> {
  const today = dayKey(new Date());
  const [experiments, periods] = await Promise.all([loadExperiments(), loadPeriods()]);
  const running = runningExperiment(experiments);
  if (!running) return { running: false, todayAt: null };
  const arm = experimentSchedule(running, periods, today).todayArm;
  const at = arm === null ? null : reminderTime(running.kind, running.hour, arm, today, { start: user.quietStart, end: user.quietEnd });
  const date = at === null ? null : new Date(at);
  return { running: true, todayAt: date ? clock(date.getHours() * 60 + date.getMinutes()) : null };
}

/** Heure du rappel du coucher de ce soir (minutes depuis minuit) ; null sans heure conseillée ou en période. */
async function loadBedtimeReminder(user: UserSettings): Promise<number | null> {
  const [nights, periods] = await Promise.all([loadNights(), loadPeriods()]);
  const wakePlan = await loadWakePlan().catch(() => NO_WAKE_PLAN);
  const prep = buildSleepPrep(nights, dayKey(new Date()), periods, user.sleepNeedMinutes, SETTINGS, wakePlan);
  const at = bedtimeReminderAt(prep, Date.now());
  return at === null ? null : reminderMinuteOfDay(at);
}

export default function NotificationSettingsScreen() {
  const router = useRouter();
  const { tuning, refreshTuning } = useAlertTuning();
  const [tuningBusy, setTuningBusy] = useState(false);
  const [tuningMessage, setTuningMessage] = useState<string | null>(null);
  const [experimentReminder, setExperimentReminder] = useState<{ running: boolean; todayAt: string | null } | null>(null);
  const [bedtimeAt, setBedtimeAt] = useState<number | null>(null);

  /** Heures affichées sous les interrupteurs : elles suivent les réglages. */
  const loadReminders = useCallback((u: UserSettings) => {
    loadBedtimeReminder(u)
      .then(setBedtimeAt)
      .catch(() => setBedtimeAt(null));
    loadExperimentReminder(u)
      .then(setExperimentReminder)
      .catch(() => setExperimentReminder(null));
  }, []);
  const { user, save } = useUserSettings((next) => loadReminders(next));

  useFocusEffect(
    useCallback(() => {
      refreshTuning();
      getUserSettings()
        .then(loadReminders)
        .catch(() => undefined);
    }, [refreshTuning, loadReminders]),
  );

  /** « Ajuster » ou « Garder tel quel » : la décision est notée, le seuil change seulement avec « Ajuster ». */
  async function decide(p: TuningProposal, kind: Extract<TuningKind, 'adjust' | 'keep'>) {
    setTuningBusy(true);
    setTuningMessage(null);
    const test = tuning?.forced === p.rule;
    try {
      await saveTuningDecision(
        {
          rule: p.rule,
          day: dayKey(new Date()),
          kind,
          fromLevel: p.fromLevel,
          toLevel: kind === 'adjust' ? p.toLevel : p.fromLevel,
          total: p.total,
          falseAlarm: p.falseAlarm,
        },
        test,
      );
      if (test) await setForcedTuningRule(null);
      setTuningMessage(kind === 'adjust' ? ALERT_TUNING.adjusted : ALERT_TUNING.kept(SETTINGS.alertTuning.cooldownDays));
    } catch {
      setTuningMessage(ALERT_TUNING.saveFailed);
    } finally {
      setTuningBusy(false);
      refreshTuning();
    }
  }

  /** « Rétablir l'ancien seuil » : retour au cran d'avant le dernier ajustement, après confirmation. */
  function confirmRestore(item: AdjustedAlert) {
    Alert.alert(ALERT_TUNING.restoreConfirmTitle, ALERT_TUNING.restoreConfirm(SETTINGS.alertTuning.cooldownDays), [
      { text: ALERT_TUNING.cancel, style: 'cancel' },
      {
        text: ALERT_TUNING.restore,
        onPress: async () => {
          setTuningBusy(true);
          setTuningMessage(null);
          try {
            const decisions = await loadTuningDecisions();
            await saveTuningDecision(
              {
                rule: item.rule,
                day: dayKey(new Date()),
                kind: 'restore',
                fromLevel: currentLevels(decisions)[item.rule] ?? 0,
                toLevel: item.adjustment.fromLevel,
                total: 0,
                falseAlarm: 0,
              },
              false,
            );
            setTuningMessage(ALERT_TUNING.restored);
          } catch {
            setTuningMessage(ALERT_TUNING.saveFailed);
          } finally {
            setTuningBusy(false);
            refreshTuning();
          }
        },
      },
    ]);
  }

  function shift(key: 'notificationTime' | 'quietStart' | 'quietEnd', delta: number) {
    if (!user) return;
    const step = key === 'notificationTime' ? SETTINGS.notification.stepMinutes : SETTINGS.quietHours.stepMinutes;
    save(key, shiftTime(user[key] as TimeOfDay, delta * step));
  }

  if (!user) {
    return (
      <Screen bottomInset>
        <BackHeader title={SETTINGS_ROWS.notifications} onBack={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen bottomInset>
      <BackHeader title={SETTINGS_ROWS.notifications} onBack={() => router.back()} />

      <SettingsGroup title="Heures">
        <SettingRow label="Heure du récap">
          <TimeStepper
            label="Heure du récap"
            text={formatTime(user.notificationTime)}
            onMinus={() => shift('notificationTime', -1)}
            onPlus={() => shift('notificationTime', 1)}
          />
        </SettingRow>
        <SettingRow label={REGLAGES.quietStart}>
          <TimeStepper
            label={REGLAGES.quietStartA11y}
            text={formatTime(user.quietStart)}
            onMinus={() => shift('quietStart', -1)}
            onPlus={() => shift('quietStart', 1)}
          />
        </SettingRow>
        <SettingRow label={REGLAGES.quietEnd}>
          <TimeStepper
            label={REGLAGES.quietEndA11y}
            text={formatTime(user.quietEnd)}
            onMinus={() => shift('quietEnd', -1)}
            onPlus={() => shift('quietEnd', 1)}
          />
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup title={RECAP_SETTINGS.group}>
        <SettingRow label={RECAP_SETTINGS.fatigue.label} hint={RECAP_SETTINGS.fatigue.help}>
          <Switch label={RECAP_SETTINGS.fatigue.label} value={user.fatigueLineEnabled} onChange={(v) => save('fatigueLineEnabled', v)} />
        </SettingRow>
        <SettingRow label={RECAP_SETTINGS.goodNews.label} hint={RECAP_SETTINGS.goodNews.help}>
          <Switch label={RECAP_SETTINGS.goodNews.label} value={user.goodNewsLineEnabled} onChange={(v) => save('goodNewsLineEnabled', v)} />
        </SettingRow>
        <SettingRow label={TODAY_PLAN.setting.label} hint={TODAY_PLAN.setting.help}>
          <Switch label={TODAY_PLAN.setting.label} value={user.plannedLineEnabled} onChange={(v) => save('plannedLineEnabled', v)} />
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup title="Notifications" footer={tuningMessage ?? undefined}>
        <SettingRow label="Alertes">
          <Switch label="Alertes" value={user.alertsEnabled} onChange={(v) => save('alertsEnabled', v)} />
        </SettingRow>
        <SettingRow label={EFFORT_REACHED.label} hint={EFFORT_REACHED.help}>
          <Switch
            label={EFFORT_REACHED.label}
            value={user.effortReachedEnabled}
            onChange={(v) => save('effortReachedEnabled', v)}
          />
        </SettingRow>
        <SettingRow
          label={EXPERIMENT_SETTINGS.label}
          hint={experimentReminder?.running ? EXPERIMENT_SETTINGS.help(experimentReminder.todayAt) : EXPERIMENT_SETTINGS.none}>
          <Switch
            label={EXPERIMENT_SETTINGS.a11y}
            value={user.experimentReminderEnabled}
            onChange={(v) => save('experimentReminderEnabled', v)}
          />
        </SettingRow>
        <SettingRow
          label={BEDTIME_REMINDER_SETTING.label}
          hint={bedtimeAt === null ? BEDTIME_REMINDER_SETTING.none : BEDTIME_REMINDER_SETTING.help(bedtimeAt)}>
          <Switch
            label={BEDTIME_REMINDER_SETTING.a11y}
            value={user.bedtimeReminderEnabled}
            onChange={(v) => save('bedtimeReminderEnabled', v)}
          />
        </SettingRow>
        <SettingRow label={REMINDER_SETTINGS.bracelet.label} hint={REMINDER_SETTINGS.bracelet.help}>
          <Switch label={REMINDER_SETTINGS.bracelet.label} value={user.braceletReminderEnabled} onChange={(v) => save('braceletReminderEnabled', v)} />
        </SettingRow>
        <SettingRow label={REMINDER_SETTINGS.protein.label} hint={REMINDER_SETTINGS.protein.help}>
          <Switch label={REMINDER_SETTINGS.protein.label} value={user.proteinReminderEnabled} onChange={(v) => save('proteinReminderEnabled', v)} />
        </SettingRow>
        <SettingRow label={REMINDER_SETTINGS.sessions.label} hint={REMINDER_SETTINGS.sessions.help}>
          <Switch label={REMINDER_SETTINGS.sessions.label} value={user.sessionsReminderEnabled} onChange={(v) => save('sessionsReminderEnabled', v)} />
        </SettingRow>
        <SettingRow label={REMINDER_SETTINGS.review.label} hint={REMINDER_SETTINGS.review.help}>
          <Switch label={REMINDER_SETTINGS.review.label} value={user.reviewReminderEnabled} onChange={(v) => save('reviewReminderEnabled', v)} />
        </SettingRow>
        <SettingRow label={BACKUP_SETTING.label} hint={BACKUP_SETTING.help}>
          <Switch
            label={BACKUP_SETTING.label}
            value={user.backupReminderEnabled}
            onChange={(v) => save('backupReminderEnabled', v)}
          />
        </SettingRow>
      </SettingsGroup>

      {tuning?.proposals.map((p) => (
        <TuningProposalCard
          key={p.rule}
          proposal={p}
          test={tuning.forced === p.rule}
          busy={tuningBusy}
          onAdjust={() => decide(p, 'adjust')}
          onKeep={() => decide(p, 'keep')}
        />
      ))}

      {tuning && tuning.adjusted.length > 0 && (
        <SettingsGroup title={ALERT_TUNING.groupTitle}>
          {tuning.adjusted.map((item) => (
            <AdjustedAlertRow key={item.rule} item={item} busy={tuningBusy} onRestore={() => confirmRestore(item)} />
          ))}
        </SettingsGroup>
      )}
    </Screen>
  );
}
