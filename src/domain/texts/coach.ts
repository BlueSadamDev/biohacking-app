// Textes affichés du coach (lot 5a.1, DESIGN.md « Textes ») : écran Coach, bilan de la semaine,
// Modèle du coach. Les consignes données au modèle restent dans coachPrompt.ts.

export const COACH = {
  /** Écran Coach (refonte, étape 4). */
  yourWeek: 'Ta semaine',
  todo: 'À faire cette semaine',
  seeFigures: 'Voir les chiffres',
  askCoach: 'Demande-lui',
  yourQuestions: 'Tes questions',
  today: 'Aujourd’hui',
  historyButton: 'Bilans et conversations précédents',
  historyTitle: 'Historique',
  firstReview: 'Ton premier bilan arrivera dimanche.',
  separateAnswers: 'Il répond à chaque question séparément, sans se souvenir des précédentes.',
  privacyNotice: 'Tout reste sur ton téléphone. Il n’invente pas de chiffre, et ce n’est pas un avis médical.',
  weeklyFailed: 'Le bilan de la semaine n’a pas pu être rédigé. Il sera réessayé à ta prochaine visite.',
  /** Bilans (lot 5b, étape 3). */
  writtenAt: (day: string, time: string) => `Rédigé le ${day} à ${time}`,
  provisional: 'provisoire',
  newData: 'De nouvelles données sont arrivées depuis ce bilan.',
  relaunch: 'Relancer le bilan',
  relaunchFailed: 'Le bilan n’a pas pu être rédigé. Réessaie dans un instant.',
  writingWeek: 'Rédaction de ton bilan de la semaine…',
  writingOnDemand: 'Rédaction de ton bilan des 7 derniers jours…',
  previousReviews: 'Bilans précédents',
  noReview: 'Aucun bilan pour l’instant. Le premier arrivera dimanche.',
  onDemand: 'à la demande',
  sundayReview: 'Bilan du dimanche',
  reviewTitle: 'Bilan',
  reviewMissing: 'Ce bilan n’existe plus.',
  /** Conversation (lot 5b, étape 3). */
  previousConversations: 'Conversations précédentes',
  noConversation: 'Aucune conversation pour l’instant.',
  stoppedAnswer: 'Réponse arrêtée.',
  /** Pendant la rédaction, seul l'état est montré (décembre 2026 : plus de brouillon affiché puis effacé). */
  preparingAnswer: 'Le coach prépare sa réponse…',
  preparingWhy: 'Le coach prépare son explication…',
  /** Essai en cours, montré à partir du deuxième (le texte n'apparaît qu'une fois validé). */
  attempt: (n: number) => (n >= 2 ? `${n}ᵉ essai, pour respecter les consignes` : null),
} as const;

export const COACH_MODEL = {
  ready: 'Le coach est *prêt*.',
  weeklyWhen: 'le dimanche, quand tu ouvres le coach',
  deleteBody: (size: string) => `Le coach ne fonctionnera plus tant que tu ne l’auras pas réinstallé. Cela libère ${size}.`,
  step1: (fileName: string) => `Sur l’ordinateur, télécharge le fichier ${fileName} (lien dans le README du projet).`,
} as const;

/**
 * Bilan de la semaine écrit par l'app (quand le modèle n'a pas pu formuler de conseil sûr) :
 * des phrases, sans dire comment le bilan a été produit. `worked` et `stuck` sont des propositions
 * en minuscules (« ton sommeil a atteint la durée visée »).
 */
export function weeklySynthesis(worked: string[], stuck: string[], join: (items: string[]) => string): string {
  const cap = (t: string) => (/^[A-ZÀ-Ý]{2}/.test(t) ? t : t.charAt(0).toUpperCase() + t.slice(1));
  if (worked.length && stuck.length) return `${cap(join(worked))}. En revanche, ${join(stuck)}.`;
  if (stuck.length) {
    return `Cette semaine, ${join(stuck)}. Concentre-toi sur ${stuck.length > 1 ? 'ces points' : 'ce point'} la semaine prochaine.`;
  }
  if (worked.length) return `${cap(join(worked))}. Rien ne coince d’après tes chiffres.`;
  return 'Pas assez de données cette semaine pour un bilan détaillé.';
}
