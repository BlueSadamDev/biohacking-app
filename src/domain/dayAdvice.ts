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

/**
 * Échelle de l'effort commencé, sous le bas de la cible : « loin » ou « presque ». null : rien de fait, ou
 * cible atteinte.
 */
export function startedStep(t: OkTarget, settings: Settings = SETTINGS): 'far' | 'almost' | null {
  if (t.progress !== 'below') return null;
  return t.done < t.low * settings.effortTarget.almostShare ? 'far' : 'almost';
}

/**
 * Recommandation du jour selon la semaine et l'effort déjà fait. Un matin de corps fatigué ou une semaine
 * chargée, elle n'encourage jamais à bouger davantage.
 */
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
  if (week === 'heavy' || LEVELS.indexOf(week) >= LEVELS.indexOf(ZONE_LEVEL[rec.zone])) {
    const step = startedStep(target, settings);
    if (!step || rec.zone === 'low') return rec;
    // Semaine déjà chargée : jamais d'encouragement, seulement plus de « feu vert » pour une séance lourde.
    if (week !== 'heavy') return rec;
    return { ...rec, tempered: true, action: DAY_ADVICE.actions[step] };
  }
  const reason = rec.zone === 'good' ? DAY_ADVICE.fitButLoaded : `${rec.reason} ${DAY_ADVICE.loaded}`;
  return { ...rec, tempered: true, reason, action: DAY_ADVICE.actions[week] };
}

/**
 * Gêne forte (lot 11) : un conseil qui laissait de la place à l'effort devient prudent. Les conseils de
 * repos, et une cible déjà atteinte, restent tels quels.
 */
function quietForPain(rec: Recommendation, target: EffortTarget | null): Recommendation {
  if (rec.zone === 'neutral' || rec.zone === 'paused') return rec;
  if (target?.state === 'ok' && target.progress !== 'below') return rec;
  if (rec.action === DAY_ADVICE.actions.rest) return rec;
  return { ...rec, tempered: true, action: DAY_ADVICE.actions.pain };
}

/** Récap du jour avec le conseil unique. */
export function withDayAdvice(
  recap: MorningRecap,
  target: EffortTarget | null,
  settings: Settings = SETTINGS,
  strongPain = false,
): MorningRecap {
  const recommendation = dayAdvice(recap.recommendation, target, settings);
  return { ...recap, recommendation: strongPain ? quietForPain(recommendation, target) : recommendation };
}
