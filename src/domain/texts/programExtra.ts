// Textes de la séance ajoutée à la semaine (lot 12, F19).

export const ADD_SESSION = {
  button: 'Ajouter une séance',
  title: 'Ajouter une séance',
  help: 'En plus de ton programme, pour cette semaine seulement. Ni ton verdict ni tes cibles n’en dépendent.',
  what: 'Quoi ?',
  all: 'Toutes les activités',
  fewer: 'Voir moins',
  day: 'Quel jour ?',
  duration: 'Durée',
  intensity: 'Intensité',
  easy: 'Douce',
  hard: 'Intense',
  confirm: 'Ajouter',
  pill: 'Ajoutée',
  done: 'Ajoutée · faite',
  missed: 'Pas faite',
  detail: (minutes: string, intense: boolean) => `${minutes} · ${intense ? 'intense' : 'douce'}`,
  removeTitle: 'Retirer cette séance ?',
  remove: 'Retirer',
  keep: 'Garder',
  warning: {
    'hard-in-a-row': 'Elle touche une séance exigeante : *garde l’une des deux facile* si tu es fatigué.',
    'too-intense': 'Avec elle, *plus d’un quart* de ton temps d’endurance serait en intense.',
  },
};
