// Textes des notifications et phrases du récap du lot 10 (F17).

import type { Exercise } from '../strength';

export const REMINDER_NOTIFICATION = {
  bracelet: { title: 'Bracelet silencieux', body: 'Aucune donnée du bracelet depuis hier. Ouvre Zepp pour synchroniser.' },
  protein: {
    title: 'Protéines',
    body: (grams: number) => `Il te reste environ ${grams}\u00a0g de protéines à prendre aujourd’hui.`,
  },
  sessions: {
    title: 'Séances de la semaine',
    body: (count: number, long: boolean) => {
      if (count === 1) return long ? 'Il te reste 1 séance cette semaine\u00a0: la sortie longue.' : 'Il te reste 1 séance cette semaine.';
      return `Il te reste ${count} séances cette semaine${long ? ', dont la sortie longue' : ''}.`;
    },
  },
  review: { title: 'Bilan de la semaine', body: 'Ton bilan de la semaine est prêt.' },
};

export const REMINDER_SETTINGS = {
  bracelet: { label: 'Bracelet silencieux', help: 'Quand rien n’arrive du bracelet depuis 24\u00a0heures.' },
  protein: { label: 'Protéines du soir', help: 'Vers 19\u00a0h, s’il te manque au moins 30\u00a0g.' },
  sessions: { label: 'Séances restantes', help: 'Le vendredi midi, avec un programme en cours.' },
  review: { label: 'Bilan de la semaine prêt', help: 'Le dimanche vers 18\u00a0h.' },
};

export const RECAP_SETTINGS = {
  group: 'Récap du matin',
  fatigue: { label: 'Fatigue légère', help: 'Pouls au repos un peu haut et HRV sous ta norme la même nuit.' },
  goodNews: { label: 'Bonne nouvelle', help: 'Record de force, ou semaine du programme réussie.' },
};

const EXERCISE: Record<Exercise, string> = {
  squat: 'au squat',
  bench: 'au développé couché',
  deadlift: 'au soulevé de terre',
  legpress: 'à la presse à cuisses',
  hipthrust: 'au hip thrust',
};

export const RECAP_LINES = {
  fatigue: 'Pouls au repos et HRV un peu inhabituels cette nuit.',
  record: (exercise: Exercise) => `Nouveau record ${EXERCISE[exercise]} hier.`,
  week: 'Semaine du programme réussie.',
};
