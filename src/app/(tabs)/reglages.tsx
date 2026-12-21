// Réglages (DESIGN.md, « Écrans du lot 2 ») : Mes cibles, Profil cardiaque,
// Notifications, Données. Les valeurs sont enregistrées dans la base locale.

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import { runExperimentEngine } from '@/background/experimentEngine';
import { scheduleMorningNotifications } from '@/background/morningNotification';
import { AdjustedAlertRow, TuningProposalCard } from '@/components/AlertTuningViews';
import { AppText } from '@/components/AppText';
import { dateFromKey, formatDecimal } from '@/components/format';
import { Screen } from '@/components/Screen';
import {
  ChoiceChips,
  NumberField,
  SettingLink,
  SettingRow,
  SettingsGroup,
  Switch,
  TimeStepper,
} from '@/components/SettingsControls';
import { colors } from '@/components/theme';
import { reloadFromDb, syncNow } from '@/components/useHealthData';
import { loadRatedAlerts } from '@/db/alerts';
import { getForcedTuningRule, loadTuningDecisions, saveTuningDecision, setForcedTuningRule } from '@/db/alertTuning';
import { getUserSettings, setUserSetting } from '@/db/appSettings';
import { applyRestore, prepareRestore, restoreRowCount, type PreparedRestore } from '@/db/backupRestore';
import { clearConversation } from '@/db/coachMessages';
import { eraseAllData, exportAllToCsv } from '@/db/dataAdmin';
import { loadExperiments } from '@/db/experiments';
import { loadNights, loadWeights } from '@/db/healthData';
import { loadPeriods } from '@/db/periods';
import {
  adjustedAlerts,
  currentLevels,
  forcedProposal,
  tuningProposals,
  type AdjustedAlert,
  type TunableRule,
  type TuningKind,
  type TuningProposal,
} from '@/domain/alertTuning';
import { weightByDay } from '@/domain/daily';
import type { RestoreProblem } from '@/domain/backupRestore';
import { addDays, dayKey } from '@/domain/dates';
import { experimentSchedule } from '@/domain/experiments';
import { reminderTime, runningExperiment } from '@/domain/experimentView';
import { formatTime, shiftTime, type TimeOfDay } from '@/domain/notification';
import {
  averageWeight,
  effectiveHrMax,
  estimateHrMax,
  parseBirthYear,
  parseNumber,
  proteinTargetGrams,
  type Sex,
  type UserSettings,
} from '@/domain/profile';
import { SETTINGS } from '@/domain/settings';
import { bedtimeReminderAt, buildSleepPrep, reminderMinuteOfDay } from '@/domain/sleepPrep';
import { hoursMinutes } from '@/domain/texts/common';
import { cityById } from '@/domain/daylight';
import { CITY_SETTING } from '@/domain/texts/daylight';
import { BEDTIME_REMINDER_SETTING, SLEEP_NEED_SETTING } from '@/domain/texts/sleepPrep';
import { clock, EXPERIMENT_SETTINGS } from '@/domain/texts/experiments';
import { ALERT_TUNING, REGLAGES, RESTORE } from '@/domain/texts/reglages';

const DAY_MS = 24 * 60 * 60 * 1000;
const SEX_OPTIONS = [
  { value: 'male', label: 'Homme' },
  { value: 'female', label: 'Femme' },
] as const;

type TuningView = {
  proposals: TuningProposal[];
  /** Alerte de la proposition forcée (APK de développement), ou null. */
  forced: TunableRule | null;
  adjusted: AdjustedAlert[];
};

/** Propositions d'ajustement du jour et alertes déjà ajustées (lot 5c, étape 4). */
async function loadTuningView(): Promise<TuningView> {
  const today = dayKey(new Date());
  const [rated, decisions, forcedRule] = await Promise.all([
    loadRatedAlerts(addDays(today, -(SETTINGS.alertTuning.windowDays - 1))),
    loadTuningDecisions(),
    __DEV__ ? getForcedTuningRule() : Promise.resolve(null),
  ]);
  const proposals = tuningProposals(rated, decisions, today);
  let forced: TunableRule | null = null;
  if (forcedRule && !proposals.some((p) => p.rule === forcedRule)) {
    const p = forcedProposal(forcedRule, rated, decisions, today);
    if (p) {
      proposals.unshift(p);
      forced = forcedRule;
    }
  }
  return { proposals, forced, adjusted: adjustedAlerts(decisions) };
}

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
  const prep = buildSleepPrep(nights, dayKey(new Date()), periods, user.sleepNeedMinutes);
  const at = bedtimeReminderAt(prep, Date.now());
  return at === null ? null : reminderMinuteOfDay(at);
}

const asInt = (v: number) => String(v);
const asDecimal = (v: number) => formatDecimal(v, 1);

export default function SettingsScreen() {
  const router = useRouter();
  const [user, setUser] = useState<UserSettings | null>(null);
  const [weight, setWeight] = useState<number | null>(null);
  const [busy, setBusy] = useState<'export' | 'restore' | 'erase' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [coachMessage, setCoachMessage] = useState<string | null>(null);
  const [tuning, setTuning] = useState<TuningView | null>(null);
  const [tuningBusy, setTuningBusy] = useState(false);
  const [tuningMessage, setTuningMessage] = useState<string | null>(null);
  const [experimentReminder, setExperimentReminder] = useState<{ running: boolean; todayAt: string | null } | null>(null);
  const [bedtimeAt, setBedtimeAt] = useState<number | null>(null);

  const refreshTuning = useCallback(() => {
    loadTuningView()
      .then(setTuning)
      .catch(() => setTuning(null));
  }, []);

  const refresh = useCallback(() => {
    getUserSettings()
      .then((u) => {
        setUser(u);
        loadBedtimeReminder(u)
          .then(setBedtimeAt)
          .catch(() => setBedtimeAt(null));
        loadExperimentReminder(u)
          .then(setExperimentReminder)
          .catch(() => setExperimentReminder(null));
      })
      .catch(() => setUser(null));
    refreshTuning();
    loadWeights(Date.now() - (SETTINGS.targets.weightAverageDays + 1) * DAY_MS)
      .then((w) => setWeight(averageWeight(weightByDay(w), dayKey(new Date()))))
      .catch(() => setWeight(null));
  }, [refreshTuning]);
  useFocusEffect(refresh);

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

  async function save<K extends keyof UserSettings>(key: K, value: UserSettings[K]) {
    setUser((u) => (u ? { ...u, [key]: value } : u));
    await setUserSetting(key, value);
    if (key === 'notificationTime') await scheduleMorningNotifications().catch(() => undefined);
    // Lot 6 : sommeil visé et rappel du coucher changent l'heure conseillée ; le rappel est reprogrammé.
    if (key === 'sleepNeedMinutes' || key === 'bedtimeReminderEnabled') {
      await scheduleMorningNotifications().catch(() => undefined);
      loadBedtimeReminder({ ...user!, [key]: value } as UserSettings)
        .then(setBedtimeAt)
        .catch(() => undefined);
      reloadFromDb().catch(() => undefined);
    }
    // Lot 5e : le rappel d'expérience suit l'interrupteur et les heures de silence.
    if (key === 'experimentReminderEnabled' || key === 'quietStart' || key === 'quietEnd') {
      await runExperimentEngine().catch(() => undefined);
      const next = { ...user!, [key]: value } as UserSettings;
      loadExperimentReminder(next)
        .then(setExperimentReminder)
        .catch(() => undefined);
    }
  }

  function shift(key: 'notificationTime' | 'quietStart' | 'quietEnd', delta: number) {
    if (!user) return;
    const step = key === 'notificationTime' ? SETTINGS.notification.stepMinutes : SETTINGS.quietHours.stepMinutes;
    save(key, shiftTime(user[key] as TimeOfDay, delta * step));
  }

  /** Sommeil visé : par quarts d'heure, de 6 h à 10 h. */
  function shiftSleepNeed(delta: number) {
    if (!user) return;
    const p = SETTINGS.sleepPrep;
    const next = Math.min(p.needMaxMinutes, Math.max(p.needMinMinutes, user.sleepNeedMinutes + delta * p.needStepMinutes));
    if (next !== user.sleepNeedMinutes) save('sleepNeedMinutes', next);
  }

  /** Ville du soleil : on passe d'une ville à l'autre de la liste. */
  function shiftCity(delta: number) {
    if (!user) return;
    const list = SETTINGS.daylight.cities;
    const index = list.findIndex((c) => c.id === user.cityId);
    const next = list[(index + delta + list.length) % list.length];
    save('cityId', next.id);
    reloadFromDb().catch(() => undefined);
  }

  async function exportCsv() {
    setBusy('export');
    setMessage(null);
    try {
      const n = await exportAllToCsv();
      setMessage(n === null ? 'Export annulé.' : `${n} fichiers CSV enregistrés dans le dossier choisi.`);
    } catch {
      setMessage(REGLAGES.exportFailed);
    } finally {
      setBusy(null);
    }
  }

  function explainRestore() {
    Alert.alert(RESTORE.howTitle, RESTORE.how, [
      { text: RESTORE.cancel, style: 'cancel' },
      { text: RESTORE.chooseFiles, onPress: () => void restoreBackup() },
    ]);
  }

  async function restoreBackup() {
    setBusy('restore');
    setMessage(null);
    try {
      const prepared = await prepareRestore();
      if (prepared.kind === 'cancelled') setMessage(RESTORE.cancelled);
      else if (prepared.kind === 'none') setMessage(RESTORE.none);
      else if (prepared.kind === 'unreadable') setMessage(RESTORE.unreadable(prepared.file));
      else if (prepared.kind === 'invalid') setMessage(RESTORE.invalid(prepared.file, problemText(prepared.problem)));
      else {
        confirmBackupRestore(prepared.restore);
        return; // la suite dépend de la réponse à la confirmation
      }
    } catch {
      setMessage(RESTORE.failed);
    }
    setBusy(null);
  }

  function confirmBackupRestore(restore: PreparedRestore) {
    const date = backupDate(restore.day);
    Alert.alert(
      RESTORE.confirmTitle,
      RESTORE.confirm(date, restore.tables.length, restoreRowCount(restore), restore.missing.length),
      [
        { text: RESTORE.cancel, style: 'cancel', onPress: () => (setBusy(null), setMessage(RESTORE.cancelled)) },
        {
          text: RESTORE.confirmButton,
          style: 'destructive',
          onPress: async () => {
            try {
              await applyRestore(restore);
              await reloadFromDb();
              setMessage(RESTORE.done(date));
              refresh();
              scheduleMorningNotifications().catch(() => undefined);
              syncNow('button').catch(() => undefined);
            } catch {
              setMessage(RESTORE.failed);
            } finally {
              setBusy(null);
            }
          },
        },
      ],
      { cancelable: false },
    );
  }

  function confirmErase() {
    Alert.alert(
      'Effacer toutes les données ?',
      'Tes saisies (journal du matin, poids, ressenti, musculation, périodes), les bilans et la conversation du coach, et les ajustements d’alertes seront perdus définitivement. Les données de Health Connect seront relues à la prochaine synchro. Tes réglages sont conservés.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Effacer',
          style: 'destructive',
          onPress: async () => {
            setBusy('erase');
            try {
              await eraseAllData();
              await reloadFromDb();
              setMessage('Données effacées.');
              refresh();
            } catch {
              setMessage(REGLAGES.eraseFailed);
            } finally {
              setBusy(null);
            }
          },
        },
      ],
    );
  }

  function confirmClearConversation() {
    Alert.alert(
      'Effacer la conversation ?',
      'Tes questions au coach et ses réponses seront effacées du téléphone. Les bilans de la semaine sont conservés.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Effacer',
          style: 'destructive',
          onPress: () => {
            clearConversation()
              .then(() => setCoachMessage('Conversation effacée.'))
              .catch(() => setCoachMessage(REGLAGES.clearConversationFailed));
          },
        },
      ],
    );
  }

  if (!user) {
    return (
      <Screen>
        <AppText variant="title">Réglages</AppText>
      </Screen>
    );
  }

  const now = new Date();
  const t = SETTINGS.targets;
  const p = SETTINGS.profile;
  const proteinGrams = proteinTargetGrams(user.proteinGPerKg, weight);
  const estimated = estimateHrMax(user.birthYear, now);
  const hrMax = effectiveHrMax(user, now);

  return (
    <Screen>
      <AppText variant="title">Réglages</AppText>

      <SettingsGroup
        title="Mes cibles"
        footer={
          proteinGrams === null
            ? 'Ajoute une pesée pour calculer ta cible de protéines en grammes.'
            : `Soit ${proteinGrams} g de protéines par jour avec ton poids actuel (moyenne 7 j).`
        }>
        <SettingRow label="Poids visé">
          <NumberField
            label={REGLAGES.targetWeightA11y}
            value={user.targetWeightKg}
            placeholder={REGLAGES.empty}
            unit="kg"
            parse={(s) => parseNumber(s, SETTINGS.entry.weightMinKg, SETTINGS.entry.weightMaxKg, 1)}
            format={asDecimal}
            onCommit={(v) => save('targetWeightKg', v)}
          />
        </SettingRow>
        <SettingRow label="Protéines">
          <NumberField
            label={REGLAGES.proteinA11y}
            value={user.proteinGPerKg}
            unit="g/kg"
            parse={(s) => parseNumber(s, t.proteinGPerKgMin, t.proteinGPerKgMax, 1)}
            format={asDecimal}
            onCommit={(v) => save('proteinGPerKg', v ?? t.proteinGPerKgDefault)}
          />
        </SettingRow>
        <SettingRow label="Calories par jour">
          <NumberField
            label="Calories par jour"
            value={user.caloriesKcal}
            placeholder={REGLAGES.empty}
            unit="kcal"
            parse={(s) => parseNumber(s, t.caloriesMin, t.caloriesMax)}
            format={asInt}
            onCommit={(v) => save('caloriesKcal', v)}
          />
        </SettingRow>
        <SettingRow label="Séances par semaine">
          <NumberField
            label="Séances par semaine"
            value={user.sessionsPerWeek}
            unit="/ sem."
            parse={(s) => parseNumber(s, 0, t.sessionsPerWeekMax)}
            format={asInt}
            onCommit={(v) => save('sessionsPerWeek', v ?? t.sessionsPerWeekDefault)}
          />
        </SettingRow>
        <SettingRow label={SLEEP_NEED_SETTING.label} hint={SLEEP_NEED_SETTING.hint}>
          <TimeStepper
            label={SLEEP_NEED_SETTING.a11y}
            text={hoursMinutes(user.sleepNeedMinutes)}
            onMinus={() => shiftSleepNeed(-1)}
            onPlus={() => shiftSleepNeed(1)}
          />
        </SettingRow>
        <SettingRow label={CITY_SETTING.label} hint={CITY_SETTING.hint}>
          <TimeStepper
            label={CITY_SETTING.a11y}
            text={cityById(user.cityId).name}
            minusLabel={CITY_SETTING.previous}
            plusLabel={CITY_SETTING.next}
            onMinus={() => shiftCity(-1)}
            onPlus={() => shiftCity(1)}
          />
        </SettingRow>
        <SettingRow label="Zone 2 par semaine">
          <NumberField
            label="Minutes de zone 2 par semaine"
            value={user.zone2TargetMinutes}
            unit="min"
            parse={(s) => parseNumber(s, 0, t.zone2MinutesMax)}
            format={asInt}
            onCommit={(v) => save('zone2TargetMinutes', v ?? t.zone2MinutesDefault)}
          />
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup
        title="Profil cardiaque"
        footer="Sert au calcul de la charge. Laisse la valeur estimée si tu ne connais pas la tienne.">
        <SettingRow label="Année de naissance">
          <NumberField
            label="Année de naissance"
            value={user.birthYear}
            placeholder={REGLAGES.empty}
            unit=""
            parse={(s) => parseBirthYear(s, now)}
            format={asInt}
            onCommit={(v) => save('birthYear', v)}
          />
        </SettingRow>
        <SettingRow label="Sexe" hint={user.sex === null ? REGLAGES.choose : undefined}>
          <ChoiceChips<Sex> label="Sexe" options={SEX_OPTIONS} value={user.sex} onChange={(v) => save('sex', v)} />
        </SettingRow>
        <SettingRow
          label="FC max"
          hint={
            hrMax === null
              ? 'Renseigne ton année de naissance pour l’estimer.'
              : hrMax.source === 'estimated'
                ? 'estimée'
                : estimated !== null
                  ? `saisie (estimation : ${estimated} bpm)`
                  : 'saisie'
          }>
          <NumberField
            label="Fréquence cardiaque maximale"
            value={user.hrMaxBpm}
            placeholder={estimated === null ? REGLAGES.empty : String(estimated)}
            unit="bpm"
            parse={(s) => parseNumber(s, p.hrMaxMin, p.hrMaxMax)}
            format={asInt}
            onCommit={(v) => save('hrMaxBpm', v)}
          />
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup title="Notifications" footer={tuningMessage ?? undefined}>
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
        <SettingRow label="Alertes">
          <Switch label="Alertes" value={user.alertsEnabled} onChange={(v) => save('alertsEnabled', v)} />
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

      <SettingsGroup title="Coach" footer={coachMessage ?? undefined}>
        <SettingRow label="Coach">
          <Switch label="Coach" value={user.coachEnabled} onChange={(v) => save('coachEnabled', v)} />
        </SettingRow>
        <SettingLink label="Modèle du coach" onPress={() => router.push('/coach-modele')} />
        <SettingLink label="Effacer la conversation" color={colors.low} onPress={confirmClearConversation} />
      </SettingsGroup>

      <SettingsGroup title="Données" footer={message ?? undefined}>
        <SettingLink label="Sources de données" onPress={() => router.push('/sources')} />
        <SettingLink label="Mes périodes" onPress={() => router.push('/periodes')} />
        <SettingLink
          label={busy === 'export' ? 'Export en cours…' : 'Exporter mes données (CSV)'}
          onPress={busy ? () => undefined : exportCsv}
        />
        <SettingLink
          label={busy === 'restore' ? RESTORE.restoring : RESTORE.button}
          onPress={busy ? () => undefined : explainRestore}
        />
        <SettingLink
          label={busy === 'erase' ? 'Effacement en cours…' : 'Effacer toutes les données'}
          color={colors.low}
          onPress={busy ? () => undefined : confirmErase}
        />
      </SettingsGroup>
    </Screen>
  );
}

/** « lundi 14 décembre 2026 » : jour de la sauvegarde. */
function backupDate(day: string): string {
  return dateFromKey(day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/** Cause d'un fichier refusé, sans la valeur fautive. */
function problemText(p: RestoreProblem): string {
  switch (p.kind) {
    case 'empty':
      return RESTORE.problem.empty;
    case 'quotes':
      return RESTORE.problem.quotes;
    case 'missing-column':
      return RESTORE.problem.missingColumn(p.column);
    case 'cell-count':
      return RESTORE.problem.cellCount(p.line);
    case 'number':
      return RESTORE.problem.number(p.line, p.column);
    case 'required':
      return RESTORE.problem.required(p.line, p.column);
  }
}
