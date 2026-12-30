// Réglages modifiables dans l'app (table `app_setting`, une ligne par réglage).
// Valeur absente de la table = valeur par défaut (src/domain/profile.ts).

import { cityById } from '@/domain/daylight';
import { DEFAULT_TIME, type TimeOfDay } from '@/domain/notification';
import { defaultUserSettings, type Sex, type UserSettings } from '@/domain/profile';

import { SETTINGS } from '@/domain/settings';
import { getDb } from './database';
import { upsertRows } from './healthData';

const NOTIFICATION_TIME = 'notification_time';

/** Nom de chaque réglage dans la table. */
const KEYS: Record<keyof UserSettings, string> = {
  targetWeightKg: 'target_weight_kg',
  proteinGPerKg: 'protein_g_per_kg',
  caloriesKcal: 'calories_kcal',
  sessionsPerWeek: 'sessions_per_week',
  zone2TargetMinutes: 'zone2_target_minutes',
  birthYear: 'birth_year',
  sex: 'sex',
  hrMaxBpm: 'hr_max_bpm',
  notificationTime: NOTIFICATION_TIME,
  quietStart: 'quiet_start',
  quietEnd: 'quiet_end',
  alertsEnabled: 'alerts_enabled',
  coachEnabled: 'coach_enabled',
  experimentReminderEnabled: 'experiment_reminder_enabled',
  sleepNeedMinutes: 'sleep_need_minutes',
  bedtimeReminderEnabled: 'bedtime_reminder_enabled',
  effortReachedEnabled: 'effort_reached_enabled',
  backupReminderEnabled: 'remind_backup',
  braceletReminderEnabled: 'remind_bracelet',
  proteinReminderEnabled: 'remind_protein',
  sessionsReminderEnabled: 'remind_sessions',
  reviewReminderEnabled: 'remind_review',
  fatigueLineEnabled: 'recap_fatigue',
  goodNewsLineEnabled: 'recap_good_news',
  plannedLineEnabled: 'recap_planned',
  cityId: 'city_id',
};

function parseTime(value: string | undefined): TimeOfDay | null {
  const match = value?.match(/^(\d{1,2}):(\d{2})$/);
  return match ? { hour: Number(match[1]), minute: Number(match[2]) } : null;
}

const timeText = (t: TimeOfDay) => `${t.hour}:${String(t.minute).padStart(2, '0')}`;

function parseNumberOrNull(value: string | undefined): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

/** Tous les réglages, avec les valeurs par défaut pour ceux jamais modifiés. */
export async function getUserSettings(): Promise<UserSettings> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM app_setting');
  const raw = new Map(rows.map((r) => [r.key, r.value]));
  const d = defaultUserSettings();
  const num = (k: keyof UserSettings, fallback: number | null) => {
    const v = parseNumberOrNull(raw.get(KEYS[k]));
    return v === undefined ? fallback : v;
  };
  const sex = raw.get(KEYS.sex);
  const flag = (k: keyof UserSettings, fallback: boolean) => (raw.has(KEYS[k]) ? raw.get(KEYS[k]) === '1' : fallback);
  return {
    targetWeightKg: num('targetWeightKg', d.targetWeightKg),
    proteinGPerKg: num('proteinGPerKg', d.proteinGPerKg) ?? d.proteinGPerKg,
    caloriesKcal: num('caloriesKcal', d.caloriesKcal),
    sessionsPerWeek: num('sessionsPerWeek', d.sessionsPerWeek) ?? d.sessionsPerWeek,
    zone2TargetMinutes: num('zone2TargetMinutes', d.zone2TargetMinutes) ?? d.zone2TargetMinutes,
    birthYear: num('birthYear', d.birthYear),
    sex: sex === 'male' || sex === 'female' ? (sex as Sex) : d.sex,
    hrMaxBpm: num('hrMaxBpm', d.hrMaxBpm),
    notificationTime: parseTime(raw.get(KEYS.notificationTime)) ?? d.notificationTime,
    quietStart: parseTime(raw.get(KEYS.quietStart)) ?? d.quietStart,
    quietEnd: parseTime(raw.get(KEYS.quietEnd)) ?? d.quietEnd,
    alertsEnabled: raw.has(KEYS.alertsEnabled) ? raw.get(KEYS.alertsEnabled) === '1' : d.alertsEnabled,
    coachEnabled: raw.has(KEYS.coachEnabled) ? raw.get(KEYS.coachEnabled) === '1' : d.coachEnabled,
    experimentReminderEnabled: raw.has(KEYS.experimentReminderEnabled)
      ? raw.get(KEYS.experimentReminderEnabled) === '1'
      : d.experimentReminderEnabled,
    sleepNeedMinutes: num('sleepNeedMinutes', d.sleepNeedMinutes) ?? d.sleepNeedMinutes,
    bedtimeReminderEnabled: raw.has(KEYS.bedtimeReminderEnabled)
      ? raw.get(KEYS.bedtimeReminderEnabled) === '1'
      : d.bedtimeReminderEnabled,
    effortReachedEnabled: raw.has(KEYS.effortReachedEnabled)
      ? raw.get(KEYS.effortReachedEnabled) === '1'
      : d.effortReachedEnabled,
    backupReminderEnabled: raw.has(KEYS.backupReminderEnabled)
      ? raw.get(KEYS.backupReminderEnabled) === '1'
      : d.backupReminderEnabled,
    braceletReminderEnabled: flag('braceletReminderEnabled', d.braceletReminderEnabled),
    proteinReminderEnabled: flag('proteinReminderEnabled', d.proteinReminderEnabled),
    sessionsReminderEnabled: flag('sessionsReminderEnabled', d.sessionsReminderEnabled),
    reviewReminderEnabled: flag('reviewReminderEnabled', d.reviewReminderEnabled),
    fatigueLineEnabled: flag('fatigueLineEnabled', d.fatigueLineEnabled),
    goodNewsLineEnabled: flag('goodNewsLineEnabled', d.goodNewsLineEnabled),
    plannedLineEnabled: flag('plannedLineEnabled', d.plannedLineEnabled),
    cityId: cityById(raw.get(KEYS.cityId), SETTINGS).id,
  };
}

/** Enregistre un réglage. null = « à définir » (ou valeur estimée pour la FC max). */
export async function setUserSetting<K extends keyof UserSettings>(key: K, value: UserSettings[K]): Promise<void> {
  let text: string;
  if (value === null) text = '';
  else if (typeof value === 'boolean') text = value ? '1' : '0';
  else if (typeof value === 'object') text = timeText(value as TimeOfDay);
  else text = String(value);
  await upsertRows('app_setting', ['key', 'value'], [[KEYS[key], text]]);
}

export async function getNotificationTime(): Promise<TimeOfDay> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_setting WHERE key = ?', NOTIFICATION_TIME);
  return parseTime(row?.value) ?? DEFAULT_TIME;
}

export async function setNotificationTime(time: TimeOfDay): Promise<void> {
  await setUserSetting('notificationTime', time);
}

const EFFORT_REACHED_KEY = 'effort_reached_date';

/** Jour de la dernière notification « cible d'effort atteinte » (AAAA-MM-JJ), ou null. */
export async function getEffortReachedDate(): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_setting WHERE key = ?', EFFORT_REACHED_KEY);
  return row?.value || null;
}

export async function setEffortReachedDate(date: string): Promise<void> {
  await upsertRows('app_setting', ['key', 'value'], [[EFFORT_REACHED_KEY, date]]);
}
