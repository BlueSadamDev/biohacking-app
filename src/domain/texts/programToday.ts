// Textes du programme du jour (lot 12, F19).

import { exerciseTypeLabel } from '../exerciseTypes';
import type { PlannedLift, TodayItem } from '../programToday';
import { KIND_TEXT, minutesText } from './programWeek';

export const TODAY_PLAN = {
  planned: (l: PlannedLift) => `Prévu : ${l.sets} × ${l.reps}${l.kg ? ` à ${String(l.kg).replace('.', ',')}\u00a0kg` : ''}`,
  recap: (items: readonly TodayItem[]) =>
    `Prévu aujourd’hui : ${items
      .map((i) => `${('kind' in i ? KIND_TEXT[i.kind] : exerciseTypeLabel(i.type)).toLowerCase()}, ${minutesText(i.minutes)}`)
      .join(' ; ')}.`,
  setting: { label: 'Séance du jour', help: 'Ce que ton programme prévoit aujourd’hui, dans le récap du matin.' },
};
