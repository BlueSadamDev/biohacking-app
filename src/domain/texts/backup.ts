// Textes de la sauvegarde automatique (lot 10, F17).

import type { BackupReminder } from '../backupPlan';

export const BACKUP = {
  group: 'Sauvegarde automatique',
  toggle: 'Sauvegarde chaque semaine',
  choose: 'Choisir le dossier',
  change: 'Changer de dossier',
  needFolder: 'Choisis d’abord un dossier.',
  running: 'Sauvegarde en cours…',
  never: 'Aucune sauvegarde automatique pour le moment.',
  last: (date: string) => `Dernière sauvegarde : ${date}.`,
  failed: 'La dernière sauvegarde a échoué. Choisis de nouveau le dossier.',
  empty: 'Il n’y a pas encore de données à sauvegarder.',
  warning: 'Les fichiers ne sont pas chiffrés. Un dossier du téléphone ne protège pas d’une perte : copie-le aussi ailleurs.',
};

export const BACKUP_SETTING = {
  label: 'Sauvegarde',
  help: 'Te prévient si la sauvegarde échoue, ou après un mois sans sauvegarde.',
};

export const BACKUP_NOTIFICATION = {
  title: 'Sauvegarde',
  body: {
    failing: 'La sauvegarde automatique échoue. Choisis de nouveau le dossier.',
    stale: 'Ta dernière sauvegarde date de plus d’un mois.',
    never: 'Tu n’as fait aucune sauvegarde depuis un mois.',
  } satisfies Record<BackupReminder, string>,
};
