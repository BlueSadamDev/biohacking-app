// Heures de lever choisies : table `wake_time`.

import { dayKey } from '@/domain/dates';
import type { WakePlan } from '@/domain/wakePlan';

import { getDb, writeSql } from './database';

export async function loadWakePlan(): Promise<WakePlan> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; minutes: number }>('SELECT key, minutes FROM wake_time');
  const week: Record<number, number> = {};
  const dates: Record<string, number> = {};
  for (const r of rows) {
    if (/^w[0-6]$/.test(r.key)) week[Number(r.key.slice(1))] = r.minutes;
    else dates[r.key] = r.minutes;
  }
  return { week, dates };
}

async function save(key: string, minutes: number | null): Promise<void> {
  if (minutes === null) await writeSql('DELETE FROM wake_time WHERE key = ?', key);
  else await writeSql('INSERT OR REPLACE INTO wake_time (key, minutes) VALUES (?, ?)', key, minutes);
}

/** Semainier : `minutes` null = automatique. */
export const saveWeekWake = (weekday: number, minutes: number | null) => save(`w${weekday}`, minutes);

/** Exception pour un seul jour ; les exceptions passées sont effacées. */
export async function saveDateWake(date: string, minutes: number | null, today = dayKey(new Date())): Promise<void> {
  await writeSql("DELETE FROM wake_time WHERE key NOT LIKE 'w%' AND key < ?", today);
  await save(date, minutes);
}
