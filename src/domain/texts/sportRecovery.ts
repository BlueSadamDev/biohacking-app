// Récupération par sport (lot 6b, étape 4 ; DESIGN.md « Écrans du lot 6b »).

import { exerciseTypeLabel } from '../exerciseTypes';
import { SETTINGS } from '../settings';
import { weakest, type SportGroup, type SportRecovery } from '../sportRecovery';
import { countOf } from './common';
import { capitalize } from './journal';
import { CERTAINTY } from './insights';

/** Nom, « après … », « entre deux … dures ». */
const WORDS: Record<string, { name: string; after: string; between: string }> = {
  run: { name: 'Course', after: 'après une course', between: 'deux courses dures' },
  ride: { name: 'Vélo', after: 'après le vélo', between: 'deux sorties à vélo dures' },
  strength: { name: 'Musculation', after: 'après la musculation', between: 'deux séances de musculation dures' },
  'strength-upper': { name: 'Musculation du haut', after: 'après la musculation du haut', between: 'deux séances du haut dures' },
  'strength-lower': { name: 'Musculation du bas', after: 'après la musculation du bas', between: 'deux séances du bas dures' },
  'strength-full': { name: 'Musculation complète', after: 'après une séance complète', between: 'deux séances complètes dures' },
  swim: { name: 'Natation', after: 'après la natation', between: 'deux séances de natation dures' },
  hike: { name: 'Randonnée', after: 'après une randonnée', between: 'deux randonnées dures' },
  walk: { name: 'Marche', after: 'après une longue marche', between: 'deux longues marches' },
};

function words(sport: SportGroup) {
  if (WORDS[sport]) return WORDS[sport];
  const name = exerciseTypeLabel(Number(sport.slice('type-'.length)));
  return { name, after: `après une séance « ${name} »`, between: `deux séances « ${name} » dures` };
}

type Ready = Extract<SportRecovery, { status: 'ready' }>;

const MAX = SETTINGS.analyses.sportRecovery.maxDays;
const slowness = (s: Ready) => s.days ?? MAX + 1;
const delay = (days: number | null) => (days === null ? `plus de ${countOf(MAX, 'jour')}` : countOf(days, 'jour'));

export const SPORT_RECOVERY = {
  title: 'Récupération par sport',
  name: (sport: SportGroup) => words(sport).name,
  sessions: (n: number) => countOf(n, 'séance'),
  duration: delay,
  delay: (days: number | null) => (days === null ? `plus de ${MAX} j` : `${days} j`),
  gauge: (name: string, days: number | null) => `${name} : retour en ${delay(days)}`,
  /** Les trois sports les plus lents à récupérer (les lignes de la carte les donnent tous). */
  finding: (ready: readonly Ready[]) => {
    const list = [...ready].sort((a, b) => slowness(b) - slowness(a)).slice(0, 3);
    const parts = list.map((s, i) =>
      i === 0
        ? `${capitalize(words(s.sport).after)}, ta HRV revient dans ta norme en *${delay(s.days)}*`
        : `${words(s.sport).after}, en *${delay(s.days)}*`,
    );
    return `${parts.join(' ; ')}.`;
  },
  certainty: (ready: readonly Ready[]) => CERTAINTY[weakest(ready.map((s) => s.certainty))],
  action: (ready: readonly Ready[]) => {
    const slow = [...ready].sort((a, b) => slowness(b) - slowness(a))[0];
    if (slowness(slow) <= 1) return '*Rien à espacer : une nuit te suffit.*';
    return `*Laisse au moins ${countOf(slow.days ?? MAX, 'jour')} entre ${words(slow.sport).between}.*`;
  },
  /** Ligne « En préparation » d'un sport. */
  pending: (s: Extract<SportRecovery, { status: 'waiting' }>) => {
    const name = `Récupération, ${words(s.sport).name.toLowerCase()}`;
    return s.reason === 'sessions'
      ? `${name} : ${s.sessions} séances sur ${SETTINGS.analyses.sportRecovery.minSessions}`
      : `${name} : pas assez de nuits sans autre séance`;
  },
  check: {
    title: 'Récupération par sport',
    help: 'Écart moyen de la HRV à ta norme les nuits après chaque séance (en écarts-types : 0 = comme d’habitude).',
    none: 'Aucune séance sur la période.',
    line: (s: SportRecovery) => {
      const nights = s.nights
        .map((n) => `J+${n.offset} : ${n.gap === null ? '—' : n.gap.toFixed(1).replace('.', ',').replace('-', '−')} (${countOf(n.nights, 'nuit')})`)
        .join(' · ');
      return `${words(s.sport).name}, ${countOf(s.sessions, 'séance')} : ${nights}`;
    },
  },
} as const;
