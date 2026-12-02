// Écran « Note ta séance » (lot 5d, étape 2 ; DESIGN.md, « Écrans du lot 5d »).
// Retour + titre. Carte de la séance (type et durée, jour et heure), carte « Effort de la séance »
// (échelle 0 à 10, libellés de Foster), bouton Enregistrer. Ouvert par la notification ou depuis
// la carte « Séances à noter » de l'onglet Sport ; une note déjà donnée peut être corrigée.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { cancelEffortReminder } from '@/background/effortReminder';
import { AppText } from '@/components/AppText';
import { PrimaryButton } from '@/components/Buttons';
import { Card } from '@/components/Card';
import { EffortScale } from '@/components/Controls';
import { formatDateTime, formatDuration } from '@/components/format';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { colors } from '@/components/theme';
import { loadExercises } from '@/db/healthData';
import { loadSessionEfforts, saveSessionEffort } from '@/db/sessionEffort';
import { exerciseTypeLabel } from '@/domain/exerciseTypes';
import type { ExerciseSession } from '@/domain/load';
import { sessionMinutes } from '@/domain/sessionEffort';
import { SETTINGS } from '@/domain/settings';
import { ERRORS } from '@/domain/texts/common';
import { EFFORT, effortLabel } from '@/domain/texts/sport';

const DAY_MS = 24 * 60 * 60 * 1000;

export default function EffortScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [session, setSession] = useState<ExerciseSession | null | undefined>(undefined);
  const [rpe, setRpe] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const since = Date.now() - (SETTINGS.evidence.sessionRpeListDays + 1) * DAY_MS;
      const [sessions, efforts] = await Promise.all([loadExercises(since), loadSessionEfforts(since)]);
      const found = sessions.find((s) => s.id === id) ?? null;
      setSession(found);
      if (found) setRpe(efforts.get(found.id)?.rpe ?? null);
    })().catch(() => setError(EFFORT.loadError));
  }, [id]);

  async function save() {
    if (!session || rpe === null) return;
    setSaving(true);
    setError(null);
    try {
      await saveSessionEffort(session, rpe, Date.now());
      await cancelEffortReminder(session.id);
      setSaved(true);
    } catch {
      setError(ERRORS.save);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen bottomInset>
      <BackHeader title={EFFORT.title} onBack={() => router.back()} />
      <AppText variant="small">{EFFORT.subtitle}</AppText>

      {session === undefined ? null : session === null ? (
        <Card>
          <AppText variant="bodySmall" style={styles.soft}>
            {EFFORT.notFound}
          </AppText>
        </Card>
      ) : (
        <>
          <Card style={styles.sessionCard}>
            <AppText variant="strong">
              {exerciseTypeLabel(session.exerciseType)} · {formatDuration(sessionMinutes(session))}
            </AppText>
            <AppText variant="bodySmall" style={styles.soft}>
              {formatDateTime(session.start)}
            </AppText>
          </Card>
          <Card style={styles.sessionCard}>
            <AppText variant="strong">{EFFORT.cardTitle}</AppText>
            <EffortScale
              value={rpe}
              onChange={(v) => {
                setSaved(false);
                setRpe(v);
              }}
              label={EFFORT.scaleLabel}
              describe={effortLabel}
            />
          </Card>
        </>
      )}

      {error && <RichText variant="bodySmall" text={error} style={{ color: colors.low }} />}

      <PrimaryButton
        title={saved ? EFFORT.saved : EFFORT.save}
        done={saved}
        busy={saving}
        disabled={!session || rpe === null}
        onPress={save}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  sessionCard: { gap: 8 },
  soft: { color: colors.textSoft },
});
