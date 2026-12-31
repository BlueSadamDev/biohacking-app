// Textes de la proposition d'échange (lot 12, F19).

import { exerciseTypeLabel } from '../exerciseTypes';
import type { SwapOffer } from '../programSwap';
import type { PlannedState } from '../programWeek';
import { KIND_TEXT } from './programWeek';

const nameOf = (s: PlannedState) => (s.replacement ? exerciseTypeLabel(s.replacement.type) : KIND_TEXT[s.kind]).toLowerCase();

export const SWAP = {
  title: 'Aujourd’hui',
  reason: (s: PlannedState) => `Ta nuit conseille d’y aller doucement, et ta séance du jour (${nameOf(s)}) est exigeante.`,
  proposal: (target: NonNullable<SwapOffer['target']>, day: string) =>
    target.easy
      ? `Je te propose de *l’échanger avec ${day}* (${nameOf(target.easy)}).`
      : `Je te propose de *la déplacer à ${day}*, un jour libre.`,
  none: '*Fais-la en douceur*, ou laisse-la passer.',
  swap: 'Échanger',
  move: 'Déplacer',
  keep: 'Garder',
  home: 'Une proposition t’attend',
};
