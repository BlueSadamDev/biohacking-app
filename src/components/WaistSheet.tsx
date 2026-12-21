// Feuille « Tour de taille » (bas d'écran, lot 6 étape 3, DESIGN.md « Tendances : composition
// corporelle ») : un champ en cm (40 à 200), le protocole de mesure, « Enregistrer ». Une mesure par
// jour au plus : la dernière remplace.

import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { parseWaist } from '@/domain/bodyMeasures';
import { SETTINGS } from '@/domain/settings';
import { BODY_MEASURES } from '@/domain/texts/bodyMeasures';

import { AppText } from './AppText';
import { PrimaryButton, SecondaryButton } from './Buttons';
import { RichText } from './RichText';
import { colors, fonts, radius } from './theme';

export function WaistSheet({
  visible,
  onSave,
  onClose,
}: {
  visible: boolean;
  /** Renvoie true quand la mesure est enregistrée. */
  onSave: (cm: number) => Promise<boolean>;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {visible && <Content onSave={onSave} onClose={onClose} />}
    </Modal>
  );
}

function Content({ onSave, onClose }: { onSave: (cm: number) => Promise<boolean>; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const b = SETTINGS.bodyMeasures;

  async function submit() {
    const value = parseWaist(text);
    if (value === null || value === 'invalid') {
      setError(BODY_MEASURES.sheetInvalid(b.waistMin, b.waistMax));
      return;
    }
    setBusy(true);
    const ok = await onSave(value);
    setBusy(false);
    if (!ok) setError('Pas enregistré. Réessaie dans un instant.');
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fermer" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.handle} />
        <AppText style={styles.title}>{BODY_MEASURES.sheetTitle}</AppText>
        <RichText variant="bodySmall" text={BODY_MEASURES.sheetProtocol} style={{ color: colors.textSoft }} />
        <AppText variant="small">{BODY_MEASURES.sheetFrequency}</AppText>
        <View style={styles.field}>
          <AppText variant="small">{BODY_MEASURES.sheetField}</AppText>
          <TextInput
            value={text}
            onChangeText={(t) => {
              setText(t);
              setError(null);
            }}
            keyboardType="decimal-pad"
            style={styles.input}
            accessibilityLabel={BODY_MEASURES.sheetField}
          />
        </View>
        {error && <AppText variant="bodySmall" style={{ color: colors.low }}>{error}</AppText>}
        <PrimaryButton title={BODY_MEASURES.sheetSave} onPress={submit} busy={busy} />
        <SecondaryButton title={BODY_MEASURES.sheetCancel} onPress={onClose} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { backgroundColor: 'rgba(0, 0, 0, 0.55)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 12,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 4 },
  title: { fontFamily: fonts.display600, fontSize: 18, color: colors.text },
  field: { gap: 6 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    paddingHorizontal: 14,
    color: colors.text,
    fontFamily: fonts.display600,
    fontSize: 18,
    backgroundColor: colors.bg,
  },
});
