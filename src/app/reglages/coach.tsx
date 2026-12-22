// Réglages > Coach (refonte des écrans, étape 4) : activer, modèle, conversation.

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { BackHeader, Screen } from '@/components/Screen';
import { SettingLink, SettingRow, SettingsGroup, Switch } from '@/components/SettingsControls';
import { colors } from '@/components/theme';
import { useUserSettings } from '@/components/useUserSettings';
import { clearConversation } from '@/db/coachMessages';
import { REGLAGES } from '@/domain/texts/reglages';
import { SETTINGS_ROWS } from '@/domain/texts/reglagesRows';

export default function CoachSettingsScreen() {
  const router = useRouter();
  const { user, save } = useUserSettings();
  const [coachMessage, setCoachMessage] = useState<string | null>(null);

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
      <Screen bottomInset>
        <BackHeader title={SETTINGS_ROWS.coach} onBack={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen bottomInset>
      <BackHeader title={SETTINGS_ROWS.coach} onBack={() => router.back()} />

      <SettingsGroup title="Ton coach" footer={coachMessage ?? undefined}>
        <SettingRow label="Coach">
          <Switch label="Coach" value={user.coachEnabled} onChange={(v) => save('coachEnabled', v)} />
        </SettingRow>
        <SettingLink label="Modèle du coach" onPress={() => router.push('/coach-modele')} />
        <SettingLink label="Effacer la conversation" color={colors.low} onPress={confirmClearConversation} />
      </SettingsGroup>

    </Screen>
  );
}
