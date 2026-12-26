// Import des séances de la montre Suunto (lot 7, étape 2 ; DESIGN.md, « Écrans du lot 7 ») : choix des fichiers FIT,
// résultat de l'import, dernières séances importées. Un seul fichier importé ouvre directement sa séance.

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

import { AppText } from '@/components/AppText';
import { PrimaryButton } from '@/components/Buttons';
import { Card } from '@/components/Card';
import { formatDateTime } from '@/components/format';
import { ListRow, RowGroup, Section } from '@/components/ListRows';
import { RichText } from '@/components/RichText';
import { BackHeader, Screen } from '@/components/Screen';
import { colors } from '@/components/theme';
import { reloadFromDb } from '@/components/useHealthData';
import { loadLatestWatchSessions } from '@/db/watchSessions';
import { SETTINGS } from '@/domain/settings';
import { importSummary, SUUNTO, totalsText, watchTypeLabel } from '@/domain/texts/suunto';
import type { WatchSession } from '@/domain/watchSessions';
import { importSuuntoFiles, type ImportResult } from '@/sources/suuntoFiles';

export default function SuuntoImportScreen() {
  const router = useRouter();
  const [sessions, setSessions] = useState<WatchSession[]>([]);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    loadLatestWatchSessions(SETTINGS.watch.listCount)
      .then(setSessions)
      .catch(() => setSessions([]));
  }, []);
  useFocusEffect(refresh);

  const open = (id: string) => router.push({ pathname: '/seance-suunto', params: { id } });

  async function choose() {
    setBusy(true);
    setError(null);
    try {
      const imported = await importSuuntoFiles();
      if (!imported) return;
      setResult(imported);
      refresh();
      if (imported.added.length > 0) await reloadFromDb();
      const read = [...imported.added, ...imported.known];
      if (read.length === 1 && imported.refused.length === 0) open(read[0]);
    } catch {
      setError(SUUNTO.failed);
    } finally {
      setBusy(false);
    }
  }

  const summary = result ? importSummary(result.added.length, result.known.length) : '';
  return (
    <Screen bottomInset>
      <BackHeader title={SUUNTO.importTitle} onBack={() => router.back()} />
      <AppText variant="bodySmall" style={{ color: colors.textSoft }}>
        {SUUNTO.intro}
      </AppText>
      <PrimaryButton title={SUUNTO.choose} busy={busy} onPress={choose} />
      {error && <RichText variant="bodySmall" text={error} style={{ color: colors.low }} />}
      {result && (
        <Card style={{ gap: 8 }}>
          {summary !== '' && <AppText variant="strong">{summary}</AppText>}
          {result.refused.map((r, i) => (
            <AppText key={i} variant="bodySmall">
              {r.file} : {SUUNTO.problem[r.problem]}
            </AppText>
          ))}
        </Card>
      )}
      {sessions.length > 0 && (
        <Section title={SUUNTO.listTitle}>
          <RowGroup>
            {sessions.map((w) => (
              <ListRow
                key={w.id}
                row={{ title: watchTypeLabel(w), detail: [formatDateTime(w.start), totalsText(w)].filter(Boolean).join(' · ') }}
                onPress={() => open(w.id)}
              />
            ))}
          </RowGroup>
        </Section>
      )}
      <AppText variant="small">{SUUNTO.footnote}</AppText>
    </Screen>
  );
}
