// Réglages > Mes données (refonte des écrans, étape 4) : sources, périodes, export, restauration, effacement.

import { Directory } from 'expo-file-system';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import { runAutoBackup } from '@/background/autoBackup';
import { scheduleMorningNotifications } from '@/background/morningNotification';
import { dateFromKey } from '@/components/format';
import { BackHeader, Screen } from '@/components/Screen';
import { SettingLink, SettingRow, SettingsGroup, Switch } from '@/components/SettingsControls';
import { colors } from '@/components/theme';
import { reloadFromDb, syncNow } from '@/components/useHealthData';
import { deleteActivityRule, loadActivityRules } from '@/db/activityCorrection';
import { applyRestore, prepareRestore, restoreRowCount, type PreparedRestore } from '@/db/backupRestore';
import { loadBackupState, saveBackupState } from '@/db/backupState';
import { eraseAllData, exportAllToCsv } from '@/db/dataAdmin';
import { NO_BACKUP, type BackupState } from '@/domain/backupPlan';
import type { ActivityRule } from '@/domain/activityCorrection';
import type { RestoreProblem } from '@/domain/backupRestore';
import { BACKUP } from '@/domain/texts/backup';
import { ACTIVITY } from '@/domain/texts/activities';
import { ERRORS } from '@/domain/texts/common';
import { plainText } from '@/domain/texts/markup';
import { REGLAGES, RESTORE } from '@/domain/texts/reglages';
import { SETTINGS_ROWS } from '@/domain/texts/reglagesRows';

export default function DataSettingsScreen() {
  const router = useRouter();
  const [busy, setBusy] = useState<'export' | 'restore' | 'erase' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [rules, setRules] = useState<ActivityRule[]>([]);

  const [backup, setBackup] = useState<BackupState>(NO_BACKUP);
  const [backupNote, setBackupNote] = useState<string | null>(null);

  const refreshBackup = useCallback(() => {
    loadBackupState()
      .then(setBackup)
      .catch(() => setBackup(NO_BACKUP));
  }, []);

  /** Sauvegarde tout de suite, après l'activation ou le choix d'un dossier. */
  async function backupNow() {
    setBackupNote(BACKUP.running);
    const result = await runAutoBackup(new Date(), true).catch(() => 'failed' as const);
    setBackupNote(result === 'empty' ? BACKUP.empty : null);
    refreshBackup();
  }

  async function chooseFolder() {
    let dir: Directory;
    try {
      dir = await Directory.pickDirectoryAsync();
    } catch {
      return; // sélection annulée
    }
    try {
      // Nouveau dossier : les sauvegardes de l'ancien restent, l'app ne les retirera pas.
      const changed = dir.uri !== backup.folderUri;
      await saveBackupState({ folderUri: dir.uri, enabled: true, failingSince: null, ...(changed ? { folders: [] } : {}) });
      await backupNow();
    } catch {
      setBackupNote(plainText(ERRORS.save));
    }
  }

  async function toggleBackup(enabled: boolean) {
    if (enabled && backup.folderUri === null) {
      setBackupNote(BACKUP.needFolder);
      return;
    }
    try {
      await saveBackupState({ enabled, failingSince: null });
      setBackupNote(null);
      if (enabled) await backupNow();
      else refreshBackup();
    } catch {
      setBackupNote(plainText(ERRORS.save));
    }
  }

  function backupStatus(): string {
    if (backupNote) return backupNote;
    if (backup.enabled && backup.failingSince) return BACKUP.failed;
    return backup.lastSuccess ? BACKUP.last(backupDate(backup.lastSuccess)) : BACKUP.never;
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

  useFocusEffect(
    useCallback(() => {
      loadActivityRules()
        .then(setRules)
        .catch(() => setRules([]));
      refreshBackup();
    }, [refreshBackup]),
  );

  function confirmStopRule(rule: ActivityRule) {
    Alert.alert(ACTIVITY.ruleStop, ACTIVITY.ruleStopHelp, [
      { text: ACTIVITY.cancel, style: 'cancel' },
      {
        text: ACTIVITY.stop,
        onPress: async () => {
          try {
            await deleteActivityRule(rule.fromType);
            setRules(await loadActivityRules());
            await reloadFromDb();
          } catch {
            setMessage(plainText(ERRORS.save));
          }
        },
      },
    ]);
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
      'Tes saisies (journal du matin, poids, ressenti, musculation, périodes, programme), les bilans et la conversation du coach, et les ajustements d’alertes seront perdus définitivement. Les données de Health Connect seront relues à la prochaine synchro. Tes réglages sont conservés, mais la sauvegarde automatique est désactivée.',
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
              refreshBackup();
              setMessage('Données effacées.');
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

  return (
    <Screen bottomInset>
      <BackHeader title={SETTINGS_ROWS.data} onBack={() => router.back()} />

      <SettingsGroup title={BACKUP.group} footer={`${backupStatus()} ${BACKUP.warning}`}>
        <SettingRow label={BACKUP.toggle}>
          <Switch label={BACKUP.toggle} value={backup.enabled} onChange={toggleBackup} />
        </SettingRow>
        <SettingLink label={backup.folderUri ? BACKUP.change : BACKUP.choose} onPress={chooseFolder} />
      </SettingsGroup>

      <SettingsGroup title="Tes données" footer={message ?? undefined}>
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

      {rules.length > 0 && (
        <SettingsGroup title={ACTIVITY.rulesTitle}>
          {rules.map((r) => (
            <SettingLink key={r.fromType} label={ACTIVITY.ruleRow(r.fromType, r.toType)} onPress={() => confirmStopRule(r)} />
          ))}
        </SettingsGroup>
      )}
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
