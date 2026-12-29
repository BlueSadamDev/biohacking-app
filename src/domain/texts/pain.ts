// Textes du suivi d'une gêne (lot 11, F18).

import type { PainLevel, PainZone } from '../pain';

export const PAIN_ZONE_NAMES: Record<PainZone, string> = {
  knee: 'Genou',
  foot: 'Pied ou cheville',
  hip: 'Hanche',
  back: 'Dos',
  shoulder: 'Épaule',
  other: 'Autre',
};

export const PAIN_LEVEL_NAMES: Record<PainLevel, string> = { light: 'Légère', strong: 'Forte' };

export const PAIN_JOURNAL = {
  title: 'Gêne',
  question: 'Une gêne quelque part ?',
  help: 'Facultatif. Touche de nouveau une zone pour la retirer.',
  still: 'Toujours là',
  gone: 'Partie',
  since: (zone: PainZone, days: number) => `${PAIN_ZONE_NAMES[zone]}, depuis ${days}\u00a0jour${days > 1 ? 's' : ''}`,
  levelOf: (zone: PainZone) => `Intensité : ${PAIN_ZONE_NAMES[zone]}`,
};
