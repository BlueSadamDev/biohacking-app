// Export CSV et effacement (lot 5e) : les tables des expériences sont bien comprises. Listes seulement :
// la base de l'app n'est pas ouverte ici (jest.mock est remonté avant l'import par Jest).

import { ERASE_TABLES, EXPORT_TABLES } from './dataAdmin';

jest.mock('expo-sqlite', () => ({}));
jest.mock('expo-file-system', () => ({ Directory: class {} }));
jest.mock('./healthData', () => ({ invalidateNights: () => undefined }));

describe('export et effacement', () => {
  it('exportent et effacent les corrections d’activités, les séances de la montre et les programmes', () => {
    for (const table of ['activity_correction', 'activity_rule', 'watch_session', 'program', 'program_link', 'program_move', 'program_adjustment', 'sport_review', 'sport_action']) {
      expect(EXPORT_TABLES.map((t) => t.table)).toContain(table);
      expect(ERASE_TABLES).toContain(table);
    }
  });

  it('exportent et effacent les expériences et leurs jours', () => {
    const exported = EXPORT_TABLES.map((t) => t.table);
    for (const table of ['experiment', 'experiment_day']) {
      expect(exported).toContain(table);
      expect(ERASE_TABLES).toContain(table);
    }
  });

  it('donne un nom de fichier différent à chaque table exportée', () => {
    const files = EXPORT_TABLES.map((t) => t.file);
    expect(new Set(files).size).toBe(files.length);
  });
});
