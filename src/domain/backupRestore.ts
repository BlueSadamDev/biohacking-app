// Restauration d'une sauvegarde (décembre 2026) : relecture des fichiers CSV écrits par l'export.
// Calculs purs : découpage du texte CSV, choix de la sauvegarde la plus récente d'un dossier,
// conversion des cellules selon le type des colonnes de la base. Aucune écriture ici.
//
// Inverse exact de `toCsv` (csv.ts) : séparateur et virgule décimale des réglages, colonne lisible
// « …_date » ajoutée après chaque colonne « …_ms » (ignorée à la relecture).

import { SETTINGS, type Settings } from './settings';

/** Guillemet et apostrophe du format CSV et du SQL (caractères techniques, jamais affichés). */
const QUOTE = String.fromCharCode(34);
const APOSTROPHE = String.fromCharCode(39);

export type Value = string | number | null;

/** Colonne d'une table de la base (d'après `PRAGMA table_info`). */
export type ColumnInfo = {
  name: string;
  /** Type déclaré : « INTEGER », « REAL », « TEXT »… */
  type: string;
  notNull: boolean;
  /** Valeur par défaut (texte SQL, par exemple « 0 » ou « 'abc' »), ou null. */
  defaultValue: string | null;
};

/** Problème qui empêche la restauration d'un fichier (jamais la valeur fautive : ce sont des données de santé). */
export type RestoreProblem =
  | { kind: 'empty' }
  | { kind: 'quotes' }
  | { kind: 'missing-column'; column: string }
  | { kind: 'cell-count'; line: number }
  | { kind: 'number'; line: number; column: string }
  | { kind: 'required'; line: number; column: string };

export type TableData = { columns: string[]; rows: Value[][] };

/** Découpe un texte CSV en lignes de cellules (guillemets, retours à la ligne dans une cellule, BOM). */
export function parseCsv(text: string, settings: Settings = SETTINGS): string[][] | null {
  const sep = settings.csv.separator;
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const lines: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (quoted) {
      if (ch === QUOTE) {
        if (src[i + 1] === QUOTE) {
          cell += QUOTE;
          i += 2;
          continue;
        }
        quoted = false;
      } else cell += ch;
      i += 1;
      continue;
    }
    if (ch === QUOTE && cell === '') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      row.push(cell);
      lines.push(row);
      row = [];
      cell = '';
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
    } else cell += ch;
    i += 1;
  }
  if (quoted) return null; // guillemet jamais refermé : fichier tronqué
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    lines.push(row);
  }
  return lines;
}

const NUMERIC = /INT|REAL|FLOA|DOUB|NUM|DEC/i;

function isNumeric(column: ColumnInfo): boolean {
  return NUMERIC.test(column.type);
}

/** Valeur par défaut SQL d'une colonne, convertie (null si absente ou non reconnue). */
function defaultOf(column: ColumnInfo): Value {
  const d = column.defaultValue;
  if (d === null) return null;
  if (d.length >= 2 && d.startsWith(APOSTROPHE) && d.endsWith(APOSTROPHE)) {
    return d.slice(1, -1).split(APOSTROPHE + APOSTROPHE).join(APOSTROPHE);
  }
  const n = Number(d);
  return Number.isFinite(n) ? n : null;
}

function parseNumber(text: string, settings: Settings): number | null {
  const normalized = settings.csv.decimalComma ? text.replace(',', '.') : text;
  if (!/^-?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(normalized.trim())) return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

/**
 * Relit le CSV d'une table et convertit chaque cellule selon le type de sa colonne.
 * Colonnes de la sauvegarde inconnues de la base : ignorées. Colonnes de la base absentes de la
 * sauvegarde (sauvegarde plus ancienne) : laissées à leur valeur par défaut, sauf si elles sont
 * obligatoires sans valeur par défaut (problème « missing-column »).
 */
export function readTableCsv(
  text: string,
  columns: readonly ColumnInfo[],
  settings: Settings = SETTINGS,
): { ok: true; data: TableData } | { ok: false; problem: RestoreProblem } {
  const lines = parseCsv(text, settings);
  if (lines === null) return { ok: false, problem: { kind: 'quotes' } };
  if (lines.length === 0) return { ok: false, problem: { kind: 'empty' } };
  const header = lines[0];

  // Position de chaque colonne réelle dans le fichier (la colonne lisible « …_date » qui suit une
  // colonne « …_ms » est sautée).
  const positions: { column: ColumnInfo; at: number }[] = [];
  const byName = new Map(columns.map((c) => [c.name, c]));
  for (let at = 0; at < header.length; at += 1) {
    const name = header[at];
    const prev = at > 0 ? header[at - 1] : null;
    if (prev !== null && prev.endsWith('_ms') && name === `${prev.slice(0, -3)}_date`) continue;
    const column = byName.get(name);
    if (column && !positions.some((p) => p.column.name === name)) positions.push({ column, at });
  }
  for (const column of columns) {
    const present = positions.some((p) => p.column.name === column.name);
    if (!present && column.notNull && column.defaultValue === null) {
      return { ok: false, problem: { kind: 'missing-column', column: column.name } };
    }
  }

  const rows: Value[][] = [];
  for (let l = 1; l < lines.length; l += 1) {
    const cells = lines[l];
    if (cells.length === 1 && cells[0] === '') continue; // ligne vide
    if (cells.length !== header.length) return { ok: false, problem: { kind: 'cell-count', line: l + 1 } };
    const row: Value[] = [];
    for (const { column, at } of positions) {
      const raw = cells[at];
      if (raw === '') {
        if (!column.notNull) row.push(null);
        else if (column.defaultValue !== null) row.push(defaultOf(column));
        else if (!isNumeric(column)) row.push('');
        else return { ok: false, problem: { kind: 'required', line: l + 1, column: column.name } };
        continue;
      }
      if (isNumeric(column)) {
        const n = parseNumber(raw, settings);
        if (n === null) return { ok: false, problem: { kind: 'number', line: l + 1, column: column.name } };
        row.push(n);
      } else row.push(raw);
    }
    rows.push(row);
  }
  return { ok: true, data: { columns: positions.map((p) => p.column.name), rows } };
}

const BACKUP_NAME = /^aube-(\d{4}-\d{2}-\d{2})-(.+)\.csv$/;

/**
 * Sauvegarde la plus récente d'un dossier : jour de l'export et fichier de chaque catégorie connue.
 * Les fichiers d'autres noms (copies « (1) », autres applis) sont ignorés. Null s'il n'y en a aucune.
 */
export function latestBackup(
  fileNames: readonly string[],
  knownFiles: readonly string[],
): { day: string; files: Map<string, string> } | null {
  const known = new Set(knownFiles);
  const byDay = new Map<string, Map<string, string>>();
  for (const name of fileNames) {
    const m = BACKUP_NAME.exec(name);
    if (!m || !known.has(m[2])) continue;
    const files = byDay.get(m[1]) ?? new Map<string, string>();
    files.set(m[2], name);
    byDay.set(m[1], files);
  }
  const days = [...byDay.keys()].sort();
  const day = days[days.length - 1];
  return day === undefined ? null : { day, files: byDay.get(day)! };
}
