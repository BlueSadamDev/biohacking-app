// Une gêne prise en compte par le programme (lot 11, F18). Calculs purs : quelles séances sollicitent la
// zone, et ce que l'app propose. Rien n'est jamais changé sans accord.

import type { ActivePain, PainZone } from './pain';
import type { SessionKind } from './program';
import { canReplace, type Replacement } from './programReplace';
import { SETTINGS, type Settings } from './settings';
import type { Exercise } from './strength';

/** `soft` : rester doux ; `replace` : remplacer les séances ; `professional` : en parler aussi. */
export type PainStage = 'soft' | 'replace' | 'professional';

export function painStage(p: ActivePain, settings: Settings = SETTINGS): PainStage {
  if (p.days >= settings.pain.professionalDays) return 'professional';
  return p.level === 'strong' || p.days >= settings.pain.replaceDays ? 'replace' : 'soft';
}

/** Une gêne forte fait taire les encouragements à bouger. */
export const hasStrongPain = (pains: readonly ActivePain[]): boolean => pains.some((p) => p.level === 'strong');

type Session = {
  id: string;
  kind: SessionKind;
  day: string;
  fixed: 'relief' | 'walk' | null;
  run?: boolean;
  exercise?: Exercise;
  activity: unknown;
  movedAway?: boolean;
  replacement?: Replacement;
};

function loadsZone(s: Session, zone: PainZone, settings: Settings): boolean {
  // Remplacée par une activité sans impact : la zone n'est plus sollicitée.
  if (s.replacement && settings.pain.noImpactTypes.includes(s.replacement.type)) return false;
  if (s.kind === 'strength') return !!s.exercise && zone !== 'other' && settings.program.strength.painExcludes[s.exercise].includes(zone);
  return settings.pain.sessions[zone].includes(s.kind);
}

export type ProgramPain = {
  pains: (ActivePain & { stage: PainStage })[];
  /** Séances à venir concernées : identifiant, zone signalée (la plus gênante). */
  flagged: Map<string, PainZone>;
  /** Première séance concernée qu'on peut remplacer ; null : aucune, ou gêne légère et récente. */
  replaceId: string | null;
  /** Séances concernées qu'on ne peut pas remplacer (relief, étape, force) : à laisser passer. */
  skip: boolean;
};

export function programPain(
  sessions: readonly Session[],
  pains: readonly ActivePain[],
  today: string,
  settings: Settings = SETTINGS,
): ProgramPain {
  const order: PainStage[] = ['soft', 'replace', 'professional'];
  const ranked = pains
    .map((p) => ({ ...p, stage: painStage(p, settings) }))
    .sort((a, b) => order.indexOf(b.stage) - order.indexOf(a.stage) || b.days - a.days);
  const flagged = new Map<string, PainZone>();
  let replaceId: string | null = null;
  let skip = false;
  const upcoming = sessions.filter((s) => !s.activity && !s.movedAway && s.day >= today).sort((a, b) => a.day.localeCompare(b.day));
  for (const s of upcoming) {
    const concerned = ranked.filter((p) => loadsZone(s, p.zone, settings));
    if (concerned.length === 0) continue;
    flagged.set(s.id, concerned[0].zone);
    if (!concerned.some((p) => p.stage !== 'soft')) continue;
    // Une séance déjà remplacée n'est pas reproposée.
    if (canReplace(s) && !s.replacement) replaceId ??= s.id;
    else skip = true;
  }
  return { pains: ranked, flagged, replaceId, skip };
}
