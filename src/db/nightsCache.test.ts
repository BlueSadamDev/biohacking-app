// Calcul partagé des nuits (lot 5b) : un seul calcul tant que rien ne change, mais renouvelé dès
// qu'une synchro est enregistrée en base, même par la tâche de fond dans un autre moteur JavaScript.

import { loadNights } from './healthData';

const mockDb = { stamp: 1000, reads: 0 };

jest.mock('./database', () => ({
  getDb: async () => ({
    getFirstAsync: async (sql: string) => (sql.includes('sync_state') ? { s: mockDb.stamp } : null),
    getAllAsync: async (sql: string) => {
      if (sql.includes('FROM hc_sleep WHERE')) mockDb.reads += 1;
      return [];
    },
  }),
  writeTransaction: async () => undefined,
}));
jest.mock('./syncRuns', () => ({ currentRecorder: () => null }));


it('un seul calcul tant que la base n’a pas changé', async () => {
  await loadNights();
  await loadNights();
  expect(mockDb.reads).toBe(1);
});

it('une synchro enregistrée ailleurs (tâche de fond) renouvelle le calcul', async () => {
  const before = mockDb.reads;
  mockDb.stamp = 2000; // la tâche de fond a synchronisé dans son propre moteur
  await loadNights();
  expect(mockDb.reads).toBe(before + 1);
});
