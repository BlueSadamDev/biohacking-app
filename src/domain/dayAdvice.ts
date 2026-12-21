// Conseil unique du jour (refonte des écrans, étape 1) : la recommandation, tirée de la nuit, tient aussi
// compte de la semaine et de l'effort déjà fait (cible d'effort du jour, lot 5e). La prudence l'emporte :
// le conseil peut devenir plus léger, jamais plus dur. L'anneau et sa pastille gardent l'état de la nuit.
// Calcul pur ; utilisé par l'accueil et par la notification du matin.

import type { EffortTarget } from './effortTarget';
import type { MorningRecap } from './recap';
import type { Recommendation, Zone } from './recommendation';
import { SETTINGS, type Settings } from './settings';
import { DAY_ADVICE } from './texts/today';

type OkTarget = Extract<EffortTarget, { state: 'ok' }>;

/** Du plus léger au plus dur. */
const LEVELS = ['rest', 'light', 'moderate', 'heavy'] as const;
export type AdviceLevel = (typeof LEVELS)[number];

const ZONE_LEVEL: Record<Exclude<Zone, 'neutral' | 'paused'>, AdviceLevel> = { good: 'heavy', mid: 'moderate', low: 'light' };

/**
 * Séance que la semaine permet encore. Sans plafond appliqué : aucune limite. Sinon, selon la place qui
 * reste par rapport à une journée habituelle (mêmes parts que les tranches de la cible d'effort) ; et
 * jamais de séance lourde quand la semaine est déjà « en hausse ».
 */
export function weekLevel(t: OkTarget, settings: Settings = SETTINGS): AdviceLevel {
  if (t.high === 0) return 'rest';
  if (!t.capped) return 'heavy';
  const e = settings.effortTarget;
  const share = t.detail.rawHigh / t.detail.base;
  if (share <= e.lowScoreFactorMax) return 'light';
  if (share <= e.midScoreFactor[1] || t.detail.acuteYesterday / t.detail.base > e.maxRatio) return 'moderate';
  return 'heavy';
}

/** Recommandation du jour, adoucie si la semaine est chargée ou si l'effort du jour est déjà fait. */
export function dayAdvice(rec: Recommendation, target: EffortTarget | null, settings: Settings = SETTINGS): Recommendation {
  if (rec.zone === 'neutral' || rec.zone === 'paused' || target?.state !== 'ok') return rec;
  if (target.progress === 'above') {
    const reason = target.high === 0 ? DAY_ADVICE.loadedAndDone : DAY_ADVICE.above;
    return { ...rec, tempered: true, reason, action: DAY_ADVICE.actions.stop };
  }
  if (target.progress === 'within') {
    return { ...rec, tempered: true, reason: DAY_ADVICE.within, action: DAY_ADVICE.actions.enough };
  }
  const week = weekLevel(target, settings);
  if (week === 'heavy' || LEVELS.indexOf(week) >= LEVELS.indexOf(ZONE_LEVEL[rec.zone])) return rec;
  const reason = rec.zone === 'good' ? DAY_ADVICE.fitButLoaded : `${rec.reason} ${DAY_ADVICE.loaded}`;
  return { ...rec, tempered: true, reason, action: DAY_ADVICE.actions[week] };
}

/** Récap du jour avec le conseil unique. */
export function withDayAdvice(recap: MorningRecap, target: EffortTarget | null, settings: Settings = SETTINGS): MorningRecap {
  return { ...recap, recommendation: dayAdvice(recap.recommendation, target, settings) };
}
