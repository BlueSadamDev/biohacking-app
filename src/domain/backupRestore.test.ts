// Restauration d'une sauvegarde : relecture des CSV de l'export, sur données fictives.

import { backupFileParts, latestBackup, parseCsv, readTableCsv, type ColumnInfo } from './backupRestore';
import { toCsv } from './csv';

const col = (name: string, type: string, notNull = false, defaultValue: string | null = null): ColumnInfo => ({
  name,
  type,
  notNull,
  defaultValue,
});

const WEIGHT: ColumnInfo[] = [
  col('id', 'TEXT', true),
  col('time_ms', 'INTEGER', true),
  col('kg', 'REAL', true),
  col('source', 'TEXT', true),
  col('note', 'TEXT'),
];

describe('découpage CSV', () => {
  it('gère BOM, guillemets, séparateur et retour à la ligne dans une cellule', () => {
    const text = '﻿a;b\r\n"x;y";"il dit ""oui"""\r\n"deux\r\nlignes";\r\n';
    expect(parseCsv(text)).toEqual([
      ['a', 'b'],
      ['x;y', 'il dit "oui"'],
      ['deux\r\nlignes', ''],
    ]);
  });

  it('refuse un fichier tronqué au milieu d’une cellule entre guillemets', () => {
    expect(parseCsv('a;b\r\n"pas fini;x')).toBeNull();
  });
});

describe('relecture d’une table', () => {
  it('redonne exactement les lignes exportées (nombres à virgule, heures, textes, cases vides)', () => {
    const rows = [
      { id: 'p1', time_ms: 1_765_000_000_000, kg: 72.35, source: 'manual', note: 'après; "sport"' },
      { id: 'p2', time_ms: 1_765_086_400_000, kg: -0.5, source: 'zepp', note: null },
      { id: 'p3', time_ms: 1_765_172_800_000, kg: 1.5e-7, source: 'zepp', note: 'ligne\nsuivante' },
    ];
    const csv = '﻿' + toCsv(rows, WEIGHT.map((c) => c.name));
    const result = readTableCsv(csv, WEIGHT);
    expect(result).toEqual({
      ok: true,
      data: {
        columns: ['id', 'time_ms', 'kg', 'source', 'note'],
        rows: rows.map((r) => [r.id, r.time_ms, r.kg, r.source, r.note]),
      },
    });
  });

  it('sauvegarde plus ancienne : colonne absente laissée à la base, colonne inconnue ignorée', () => {
    const csv = toCsv([{ id: 'p1', time_ms: 5, kg: 70, source: 'manual', old: 'x' }], ['id', 'time_ms', 'kg', 'source', 'old']);
    const result = readTableCsv(csv, WEIGHT);
    expect(result).toEqual({ ok: true, data: { columns: ['id', 'time_ms', 'kg', 'source'], rows: [['p1', 5, 70, 'manual']] } });
  });

  it('refuse une sauvegarde sans colonne obligatoire', () => {
    const csv = toCsv([{ id: 'p1', kg: 70, source: 'manual' }], ['id', 'kg', 'source']);
    expect(readTableCsv(csv, WEIGHT)).toEqual({ ok: false, problem: { kind: 'missing-column', column: 'time_ms' } });
  });

  it('signale la ligne et la colonne d’un nombre illisible, sans la valeur', () => {
    const csv = 'id;time_ms;time_date;kg;source\r\np1;5;;72,3;manual\r\np2;6;;abc;manual\r\n';
    expect(readTableCsv(csv, WEIGHT)).toEqual({ ok: false, problem: { kind: 'number', line: 3, column: 'kg' } });
  });

  it('signale une ligne au mauvais nombre de cellules et une case obligatoire vide', () => {
    expect(readTableCsv('id;time_ms;kg;source\r\np1;5;70\r\n', WEIGHT)).toEqual({
      ok: false,
      problem: { kind: 'cell-count', line: 2 },
    });
    expect(readTableCsv('id;time_ms;kg;source\r\np1;;70;manual\r\n', WEIGHT)).toEqual({
      ok: false,
      problem: { kind: 'required', line: 2, column: 'time_ms' },
    });
  });

  it('case vide : valeur par défaut, texte vide ou null selon la colonne', () => {
    const cols = [col('a', 'INTEGER', true, '0'), col('b', 'TEXT', true), col('c', 'REAL'), col('d', 'TEXT', true, "'x'")];
    expect(readTableCsv('a;b;c;d\r\n;;;\r\n', cols)).toEqual({ ok: true, data: { columns: ['a', 'b', 'c', 'd'], rows: [[0, '', null, 'x']] } });
  });

  it('refuse un fichier vide', () => {
    expect(readTableCsv('', WEIGHT)).toEqual({ ok: false, problem: { kind: 'empty' } });
  });
});

describe('choix de la sauvegarde', () => {
  const f = (name: string, modifiedMs: number | null = null) => ({ name, modifiedMs });

  it('reconnaît les noms de l’export, extension répétée ou copie « (1) » comprises', () => {
    expect(backupFileParts('aube-2026-12-15-poids.csv')).toEqual({ day: '2026-12-15', category: 'poids' });
    expect(backupFileParts('aube-2026-12-15-fc-continue.csv.csv')).toEqual({ day: '2026-12-15', category: 'fc-continue' });
    expect(backupFileParts('aube-2026-12-15-poids (1).csv')).toEqual({ day: '2026-12-15', category: 'poids' });
    expect(backupFileParts('aube-2026-12-15-poids.csv (1).csv')).toEqual({ day: '2026-12-15', category: 'poids' });
    expect(backupFileParts('aube-2026-12-15-poids')).toBeNull();
    expect(backupFileParts('photo.jpg')).toBeNull();
  });

  it('prend le jour le plus récent et ignore les autres fichiers', () => {
    const names = [
      f('aube-2026-12-01-poids.csv'),
      f('aube-2026-12-01-sommeil.csv'),
      f('aube-2026-12-14-poids.csv.csv'),
      f('aube-2026-12-14-sommeil.csv.csv'),
      f('aube-2026-12-20-inconnu.csv'),
      f('photo.jpg'),
    ];
    const backup = latestBackup(names, ['poids', 'sommeil']);
    expect(backup?.day).toBe('2026-12-14');
    expect([...backup!.files.entries()]).toEqual([
      ['poids', 'aube-2026-12-14-poids.csv.csv'],
      ['sommeil', 'aube-2026-12-14-sommeil.csv.csv'],
    ]);
    expect(latestBackup([f('photo.jpg')], ['poids'])).toBeNull();
  });

  it('deux exports le même jour : garde le fichier modifié le plus tard', () => {
    const backup = latestBackup(
      [f('aube-2026-12-15-sommeil (1).csv.csv', 2000), f('aube-2026-12-15-sommeil.csv.csv', 1000)],
      ['sommeil'],
    );
    expect(backup?.files.get('sommeil')).toBe('aube-2026-12-15-sommeil (1).csv.csv');
  });
});
