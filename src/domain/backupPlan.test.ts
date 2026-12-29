// Données fictives.
import { backupReminder, isBackupDue, NO_BACKUP, rotate, type BackupState } from './backupPlan';

const on: BackupState = { ...NO_BACKUP, enabled: true, folderUri: 'content://dossier' };

describe('isBackupDue', () => {
  it('demande un dossier et l’interrupteur', () => {
    expect(isBackupDue(NO_BACKUP, '2027-03-10')).toBe(false);
    expect(isBackupDue({ ...on, enabled: false }, '2027-03-10')).toBe(false);
    expect(isBackupDue(on, '2027-03-10')).toBe(true);
  });
  it('attend 7 jours après une réussite', () => {
    expect(isBackupDue({ ...on, lastSuccess: '2027-03-04' }, '2027-03-10')).toBe(false);
    expect(isBackupDue({ ...on, lastSuccess: '2027-03-03' }, '2027-03-10')).toBe(true);
  });
  it('réessaie une fois par jour après un échec', () => {
    const failed = { ...on, lastSuccess: '2027-03-09', failingSince: '2027-03-10', lastAttempt: '2027-03-10' };
    expect(isBackupDue(failed, '2027-03-10')).toBe(false);
    expect(isBackupDue(failed, '2027-03-11')).toBe(true);
  });
});

describe('rotate', () => {
  it('garde les 4 plus récentes', () => {
    const folders = ['05', '01', '04', '02', '03'].map((d) => ({ day: `2027-03-${d}`, uri: d }));
    const { kept, removed } = rotate(folders);
    expect(removed.map((f) => f.uri)).toEqual(['01']);
    expect(kept.map((f) => f.uri)).toEqual(['02', '03', '04', '05']);
  });
});

describe('backupReminder', () => {
  it('prévient d’un échec qui dure 14 jours', () => {
    const state = { ...on, lastSuccess: '2027-03-01', failingSince: '2027-03-08' };
    expect(backupReminder(state, '2027-03-21')).toBeNull();
    expect(backupReminder(state, '2027-03-22')).toBe('failing');
  });
  it('prévient après 30 jours sans sauvegarde, manuelle comprise', () => {
    const state = { ...NO_BACKUP, trackingSince: '2027-03-01' };
    expect(backupReminder(state, '2027-03-30')).toBeNull();
    expect(backupReminder(state, '2027-03-31')).toBe('never');
    expect(backupReminder({ ...state, manualDay: '2027-03-20' }, '2027-03-31')).toBeNull();
    expect(backupReminder({ ...state, manualDay: '2027-03-01' }, '2027-03-31')).toBe('stale');
  });
  it('ne prévient pas plus d’une fois par semaine', () => {
    const state = { ...NO_BACKUP, trackingSince: '2027-01-01', notifiedDay: '2027-03-25' };
    expect(backupReminder(state, '2027-03-31')).toBeNull();
    expect(backupReminder(state, '2027-04-01')).toBe('never');
  });
});
