// Réglages (DESIGN.md, « Refonte des écrans », étape 4) : ouvert depuis l'accueil. Un sommaire : la pause,
// puis une ligne par sujet avec son état ; le détail à un toucher.

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

import { scheduleMorningNotifications } from '@/background/morningNotification';
import { getInstalledModel } from '@/coach/modelStore';
import { BellIcon, CoachIcon, DataIcon, FlagIcon, ProfileIcon, TargetIcon } from '@/components/Icons';
import { ListRow, RowGroup } from '@/components/ListRows';
import { PeriodSheet } from '@/components/PeriodViews';
import { BackHeader, Screen } from '@/components/Screen';
import { colors } from '@/components/theme';
import { useAlertTuning } from '@/components/useAlertTuning';
import { useHealthData } from '@/components/useHealthData';
import { useUserSettings } from '@/components/useUserSettings';
import { newPeriodId, savePeriod } from '@/db/periods';
import { dayKey } from '@/domain/dates';
import { openPeriod, sinceLabel, validatePeriod, type PeriodType } from '@/domain/periods';
import { effectiveHrMax } from '@/domain/profile';
import { ERRORS } from '@/domain/texts/common';
import {
  coachRow,
  dataRow,
  notificationsRow,
  pauseRow,
  profileRow,
  SETTINGS_ROWS,
  targetsRow,
} from '@/domain/texts/reglagesRows';

export default function SettingsScreen() {
  const router = useRouter();
  const { periods, reload } = useHealthData();
  const { user } = useUserSettings();
  const { tuning, refreshTuning } = useAlertTuning();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [installed, setInstalled] = useState(() => getInstalledModel() !== null);
  const today = dayKey(new Date());
  const period = openPeriod(periods);

  useFocusEffect(
    useCallback(() => {
      setInstalled(getInstalledModel() !== null);
      refreshTuning();
      reload();
    }, [refreshTuning, reload]),
  );

  /** Nouvelle période : contrôlée (chevauchement, 14 jours au plus), enregistrée, puis tout est recalculé. */
  async function startPeriod(type: PeriodType, start: string): Promise<string | null> {
    const candidate = { id: newPeriodId(), type, start, end: null };
    const error = validatePeriod(candidate, periods, today, { isNew: true });
    if (error) return error;
    try {
      await savePeriod(candidate);
    } catch {
      return ERRORS.save;
    }
    setSheetOpen(false);
    await reload();
    // Le texte des notifications du matin à venir change (en pause).
    scheduleMorningNotifications().catch(() => undefined);
    return null;
  }

  const icon = { size: 20, color: colors.textSoft };
  const minutes = (t: { hour: number; minute: number }) => t.hour * 60 + t.minute;

  return (
    <Screen bottomInset>
      <BackHeader title={SETTINGS_ROWS.title} onBack={() => router.back()} />

      <RowGroup>
        <ListRow
          icon={<FlagIcon {...icon} />}
          row={pauseRow(period ? { type: period.type, since: sinceLabel(period, today) } : null)}
          // Une pause en cours se termine ou se modifie dans « Mes périodes ».
          onPress={() => (period ? router.push('/periodes') : setSheetOpen(true))}
        />
      </RowGroup>
      <PeriodSheet visible={sheetOpen} today={today} onStart={startPeriod} onClose={() => setSheetOpen(false)} />

      {user && (
        <RowGroup>
          <ListRow icon={<TargetIcon {...icon} />} row={targetsRow()} onPress={() => router.push('/reglages/cibles')} />
          <ListRow
            icon={<ProfileIcon {...icon} />}
            row={profileRow(user.sex === null || effectiveHrMax(user, new Date()) === null)}
            onPress={() => router.push('/reglages/profil')}
          />
          <ListRow
            icon={<BellIcon {...icon} />}
            row={notificationsRow(minutes(user.notificationTime), minutes(user.quietStart), tuning?.proposals.length ?? 0)}
            onPress={() => router.push('/reglages/notifications')}
          />
          <ListRow
            icon={<CoachIcon {...icon} />}
            row={coachRow(user.coachEnabled, installed)}
            onPress={() => router.push('/reglages/coach')}
          />
          <ListRow icon={<DataIcon {...icon} />} row={dataRow()} onPress={() => router.push('/reglages/donnees')} />
        </RowGroup>
      )}
    </Screen>
  );
}
