// Textes des changements de fond (lot 8).

import type { Background, BackgroundChange } from '../backgroundChanges';
import { hoursMinutes } from './common';

export const BACKGROUND = {
  title: 'Changements de fond',
  calibrating: 'Pas encore assez de nuits : il en faut environ 11 semaines.',
  none: 'Aucun changement durable sur les 3 dernières semaines.',
  note: '3 dernières semaines, comparées aux 8 semaines d’avant. Un constat, pas un avis médical.',
} as const;

export function backgroundText({ metric, direction, recent, previous }: BackgroundChange): string {
  const up = direction === 'up';
  if (metric === 'sleep') {
    return `Tu dors *${up ? 'plus' : 'moins'}* depuis 3 semaines : ${hoursMinutes(Math.round(recent))} par nuit, contre ${hoursMinutes(Math.round(previous))} avant.`;
  }
  const [name, unit] = metric === 'hrv' ? ['Ta HRV', 'ms'] : ['Ta FC au repos', 'bpm'];
  return `${name} est *plus ${up ? 'haute' : 'basse'}* depuis 3 semaines : ${Math.round(recent)} ${unit}, contre ${Math.round(previous)} ${unit} avant.`;
}

/** Lignes affichées : les changements, ou la phrase qui dit pourquoi il n'y en a pas. */
export function backgroundLines(background: Background): string[] {
  if (background.changes.length) return background.changes.map(backgroundText);
  return [background.ready ? BACKGROUND.none : BACKGROUND.calibrating];
}
