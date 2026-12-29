// Carte « Gêne » du journal du matin (lot 11, DESIGN.md « Écrans du lot 11 ») : gênes en cours à confirmer
// (« Toujours là » ou « Partie »), nouvelles zones, et intensité de chacune.

import { StyleSheet, View } from 'react-native';

import { PAIN_ZONES, type ActivePain, type PainAnswer, type PainLevel, type PainZone } from '@/domain/pain';
import { PAIN_JOURNAL, PAIN_LEVEL_NAMES, PAIN_ZONE_NAMES } from '@/domain/texts/pain';

import { AppText } from './AppText';
import { BehaviorChips, ChoiceChips } from './JournalViews';

export type PainAnswers = Partial<Record<PainZone, PainAnswer>>;

const LEVELS = (Object.keys(PAIN_LEVEL_NAMES) as PainLevel[]).map((value) => ({ value, name: PAIN_LEVEL_NAMES[value] }));

export function PainCard({
  carried,
  answers,
  onChange,
}: {
  /** Gênes encore en cours d'après les jours précédents : proposées d'avance. */
  carried: readonly ActivePain[];
  answers: PainAnswers;
  onChange: (next: PainAnswers) => void;
}) {
  const carriedZones = new Set(carried.map((p) => p.zone));
  const fresh = PAIN_ZONES.filter((z) => !carriedZones.has(z));
  const set = (zone: PainZone, level: PainAnswer | null) => {
    const next = { ...answers };
    if (level === null) delete next[zone];
    else next[zone] = level;
    onChange(next);
  };
  const levelChips = (zone: PainZone) => {
    const level = answers[zone];
    if (level === undefined || level === 'gone') return null;
    return (
      <ChoiceChips
        label={PAIN_JOURNAL.levelOf(zone)}
        items={LEVELS}
        value={level}
        // Retirer l'intensité n'a pas de sens : on garde le choix.
        onChange={(v) => set(zone, v ?? level)}
      />
    );
  };

  return (
    <View style={styles.field}>
      <AppText variant="label">{PAIN_JOURNAL.title}</AppText>
      {carried.map((p) => {
        const answer = answers[p.zone];
        return (
          <View key={p.zone} style={styles.zone}>
            <AppText variant="bodySmall">{PAIN_JOURNAL.since(p.zone, p.days)}</AppText>
            <ChoiceChips
              label={PAIN_JOURNAL.since(p.zone, p.days)}
              items={[
                { value: 'still', name: PAIN_JOURNAL.still },
                { value: 'gone', name: PAIN_JOURNAL.gone },
              ]}
              value={answer === undefined ? null : answer === 'gone' ? 'gone' : 'still'}
              onChange={(v) => set(p.zone, v === null ? null : v === 'gone' ? 'gone' : p.level)}
            />
            {levelChips(p.zone)}
          </View>
        );
      })}
      <AppText variant="bodySmall">{PAIN_JOURNAL.question}</AppText>
      <BehaviorChips
        items={fresh.map((id) => ({ id, name: PAIN_ZONE_NAMES[id] }))}
        checked={new Set(Object.keys(answers))}
        onToggle={(id) => set(id as PainZone, answers[id as PainZone] === undefined ? 'light' : null)}
      />
      {fresh.map((zone) =>
        answers[zone] === undefined ? null : (
          <View key={zone} style={styles.zone}>
            <AppText variant="bodySmall">{PAIN_ZONE_NAMES[zone]}</AppText>
            {levelChips(zone)}
          </View>
        ),
      )}
      <AppText variant="small">{PAIN_JOURNAL.help}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  zone: { gap: 6 },
});
