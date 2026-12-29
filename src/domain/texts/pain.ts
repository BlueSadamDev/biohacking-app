// Textes du suivi d'une gêne (lot 11, F18).

import type { ActivePain, PainLevel, PainZone } from '../pain';
import type { PainStage } from '../programPain';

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

const YOUR_ZONE: Record<PainZone, string> = {
  knee: 'Ton genou te gêne',
  foot: 'Ton pied ou ta cheville te gêne',
  hip: 'Ta hanche te gêne',
  back: 'Ton dos te gêne',
  shoulder: 'Ton épaule te gêne',
  other: 'Tu as noté une autre gêne',
};

export const PAIN_PROGRAM = {
  sentence: (p: ActivePain) => `${YOUR_ZONE[p.zone]}${p.days > 1 ? ` depuis ${p.days}\u00a0jours` : ' aujourd’hui'}.`,
  advice: (stage: PainStage, flagged: boolean) =>
    !flagged
      ? 'Aucune séance prévue ne sollicite directement cette zone : *reste à l’écoute*.'
      : stage === 'soft'
        ? '*Reste doux* sur les séances signalées.'
        : 'Une sortie douce sans impact peut remplacer les séances signalées. *Rien ne change sans toi.*',
  skip: 'Celles qui ne se remplacent pas, tu peux les *laisser passer*.',
  professional: 'Parles-en à un professionnel de santé.',
  see: 'Voir le remplacement',
  replaceHint: 'Proposition : une sortie douce sans impact. Tu peux choisir autre chose, ou garder la séance.',
};
