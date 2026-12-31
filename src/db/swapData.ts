// Proposition d'échange de la séance du jour (lot 12) : lecture, et ma réponse, valable pour la journée.

import { activePains } from '@/domain/pain';
import { hasStrongPain } from '@/domain/programPain';
import { swapOffer, type SwapOffer } from '@/domain/programSwap';
import type { ProgramWeekView } from '@/domain/programWeek';
import { buildRecap } from '@/domain/recap';
import { SETTINGS } from '@/domain/settings';

import { getDb, writeSql } from './database';
import { loadNights } from './healthData';
import { loadPainEntries } from './pain';
import { loadPeriods } from './periods';
import type { StoredProgram } from './program';
import { saveMoves } from './programData';

export async function loadSwapOffer(program: StoredProgram, view: ProgramWeekView, today: string): Promise<SwapOffer | null> {
  if (today < program.plan.start) return null;
  const db = await getDb();
  const [answer, nights, periods, pains] = await Promise.all([
    db.getFirstAsync<{ swapped: number }>('SELECT swapped FROM program_swap_answer WHERE program_id = ? AND day = ?', program.id, today),
    loadNights(),
    loadPeriods(),
    loadPainEntries(today),
  ]);
  return swapOffer(program.plan, view.current, {
    today,
    night: buildRecap(nights, today, SETTINGS, periods).recommendation.zone,
    paused: view.paused,
    answered: !!answer,
    strongPain: hasStrongPain(activePains(pains, today)),
  });
}

/** « Échanger » (ou « Déplacer ») et « Garder ». */
export async function answerSwap(programId: string, offer: SwapOffer, today: string, accept: boolean, now = Date.now()): Promise<void> {
  if (accept && offer.target) {
    const { day, easy } = offer.target;
    await saveMoves(programId, [[offer.session.id, day], ...(easy ? [[easy.id, today] as const] : [])], now);
  }
  await writeSql('INSERT OR REPLACE INTO program_swap_answer (program_id, day, swapped, saved_ms) VALUES (?, ?, ?, ?)', programId, today, accept ? 1 : 0, now);
}
