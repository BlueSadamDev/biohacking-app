// Lignes de l'onglet Sport (refonte, étape 3). Données FICTIVES.

import type { FatTrend, WaistTrend } from '../bodyMeasures';
import type { LoadSummary } from '../load';
import { CATALOG } from '../sportCatalog';
import { textProblems } from './guard';
import { fatRow, ideaRow, loadLine, strengthRow, waistRow, weightRow, zone2Shown } from './sportRows';

const load = (status: 'balanced' | 'rising' | 'under' | 'high', ratio: number): LoadSummary => ({
  state: 'ok', acute: 50, chronic: 40, ratio, status, sessions7d: 3, sessionsWithoutHr: 0, estimated7d: 0,
});
const waist = (last: WaistTrend['last']): WaistTrend => ({ last, ageDays: null, reminderDue: false, change: null, direction: null, months: [] });
const fat = (direction: 'up' | 'down' | 'stable' | null): FatTrend => ({ state: 'ok', average: 17.4, count: 6, change: null, direction, curve: [] });

describe('charge en une phrase', () => {
  it('décrit la charge sans donner de conseil, même trop haute', () => {
    const lines = [load('balanced', 1), load('rising', 1.4), load('under', 0.6), load('high', 1.8)].map(loadLine);
    for (const line of lines) {
      expect(line).toMatch(/^Tu t’entraînes .*ces derniers jours/);
      expect(line).not.toMatch(/Allège|\*/);
      expect(textProblems(line!)).toEqual([]);
    }
  });
  it('dit pourquoi quand elle n’est pas calculable', () => {
    expect(loadLine({ state: 'calibrating', days: 12, required: 28 })).toBe('Charge en calibration : 12 / 28 jours.');
    expect(loadLine({ state: 'profile-missing', missing: ['sex'] })).toContain('Réglages');
    expect(loadLine({ state: 'unreliable', unmeasured: 100, total: 200 })).not.toContain('*');
    expect(loadLine(null)).toBeNull();
  });
});

describe('zone 2 de la semaine', () => {
  it('zéro sans séance, inconnue si rien n’a pu être mesuré', () => {
    expect(zone2Shown({ zone2Minutes: 0, sessions: 0, sessionsWithoutHr: 0 })).toBe(0);
    expect(zone2Shown({ zone2Minutes: 44.6, sessions: 2, sessionsWithoutHr: 1 })).toBe(45);
    expect(zone2Shown({ zone2Minutes: 0, sessions: 2, sessionsWithoutHr: 2 })).toBeNull();
    expect(zone2Shown({ zone2Minutes: null, sessions: 2, sessionsWithoutHr: 0 })).toBeNull();
  });
});

describe('une ligne par mesure', () => {
  it('force', () => {
    expect(strengthRow({ exercise: 'squat', current: 90.4, trend: 'rising', weekly: [] })).toEqual({ title: 'Squat', detail: 'En hausse', value: '90 kg' });
    expect(strengthRow({ exercise: 'bench', current: null, trend: 'insufficient', weekly: [] }).value).toBe('—');
  });
  it('poids', () => {
    expect(weightRow({ average7d: 71.84, trend: 'loss' })).toEqual({ title: 'Poids', detail: 'En baisse', value: '71,8 kg' });
    expect(weightRow({ average7d: 72, trend: null })).toEqual({ title: 'Poids', detail: undefined, value: '72,0 kg' });
    expect(weightRow({ average7d: null, trend: null })).toEqual({ title: 'Poids', detail: 'Pas de pesée récente' });
  });
  it('masse grasse : toujours dite estimation', () => {
    expect(fatRow(fat('stable'))).toEqual({ title: 'Masse grasse', detail: 'Estimation · stable', value: 'environ 17 %' });
    expect(fatRow(fat(null)).detail).toBe('Estimation');
    expect(fatRow({ state: 'not-enough', count: 2, required: 4 }).detail).toContain('2 sur 4');
  });
  it('tour de taille : la mesure et sa date, sinon « Mesurer »', () => {
    expect(waistRow(waist({ date: '2026-12-12', value: 84.2 }))).toEqual({ title: 'Tour de taille', detail: '12 déc.', value: '84,2 cm' });
    expect(waistRow(waist(null))).toEqual({ title: 'Tour de taille', value: 'Mesurer' });
  });
  it('idée : absente s’il ne manque rien', () => {
    expect(ideaRow(null)).toBeNull();
    expect(ideaRow({ primary: { gap: CATALOG[0].gap, activity: CATALOG[0], reason: '' }, secondary: null })?.detail).toBe(CATALOG[0].title);
  });
});
