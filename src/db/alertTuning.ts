// Ajustements des seuils d'alerte (table `alert_tuning`, lot 5c, étape 4). Seulement sur le téléphone ;
// inclus dans l'export CSV et dans l'effacement des données.

import { isTunable, thresholdAt, type TuningDecision, type TuningKind, type TunableRule } from '@/domain/alertTuning';

import { getDb, writeSql } from './database';

type Row = {
  rule: string;
  day: string;
  kind: TuningKind;
  from_level: number;
  to_level: number;
  feedback_total: number;
  false_alarms: number;
};

/** Toutes les décisions, dans l'ordre d'enregistrement. */
export async function loadTuningDecisions(): Promise<TuningDecision[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    'SELECT rule, day, kind, from_level, to_level, feedback_total, false_alarms FROM alert_tuning ORDER BY id',
  );
  return rows
    .filter((r): r is Row & { rule: TunableRule } => isTunable(r.rule as TunableRule))
    .map((r) => ({
      rule: r.rule,
      day: r.day,
      kind: r.kind,
      fromLevel: r.from_level,
      toLevel: r.to_level,
      total: r.feedback_total,
      falseAlarm: r.false_alarms,
    }));
}

/** Enregistre une décision (Ajuster, Garder tel quel, Rétablir l'ancien seuil). */
export async function saveTuningDecision(decision: TuningDecision, test: boolean, nowMs: number = Date.now()): Promise<void> {
  await writeSql(
    `INSERT INTO alert_tuning (rule, day, kind, from_level, to_level, from_value, to_value, feedback_total, false_alarms, test, created_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    decision.rule,
    decision.day,
    decision.kind,
    decision.fromLevel,
    decision.toLevel,
    thresholdAt(decision.rule, decision.fromLevel),
    thresholdAt(decision.rule, decision.toLevel),
    decision.total,
    decision.falseAlarm,
    test ? 1 : 0,
    nowMs,
  );
}

const TEST_KEY = 'alert_tuning_test';

/** Alerte choisie pour une proposition forcée (bouton de test de l'APK de développement), ou null. */
export async function getForcedTuningRule(): Promise<TunableRule | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_setting WHERE key = ?', TEST_KEY);
  const rule = row?.value as TunableRule | undefined;
  return rule && isTunable(rule) ? rule : null;
}

export async function setForcedTuningRule(rule: TunableRule | null): Promise<void> {
  if (rule === null) await writeSql('DELETE FROM app_setting WHERE key = ?', TEST_KEY);
  else await writeSql('INSERT OR REPLACE INTO app_setting (key, value) VALUES (?, ?)', TEST_KEY, rule);
}
