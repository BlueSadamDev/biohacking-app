// Lecteur de fichiers FIT (lot 7, étape 2) : format binaire des montres de sport. Calcul pur.
// Ne lit que le message « session » (totaux de la sortie). Les points du parcours (message « record », qui contient
// le tracé GPS) sont sautés sans être décodés.

export type FitSession = {
  sport: number;
  subSport: number | null;
  start: number;
  end: number;
  distanceM: number | null;
  elevationM: number | null;
  avgHr: number | null;
};

export type FitProblem = 'not-fit' | 'damaged' | 'no-session';
export type FitResult = { ok: true; sessions: FitSession[] } | { ok: false; problem: FitProblem };

/** Les dates FIT comptent les secondes depuis le 31 décembre 1989 (UTC). */
const FIT_EPOCH_MS = Date.UTC(1989, 11, 31);
const SESSION_MESSAGE = 18;
/** Numéros des champs du message « session ». */
const FIELD = { start: 2, sport: 5, subSport: 6, elapsedMs: 7, timerMs: 8, distanceCm: 9, avgHr: 16, ascentM: 22 } as const;
const CRC_TABLE = [
  0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400,
];

function crc16(bytes: Uint8Array, end: number): number {
  let crc = 0;
  for (let i = 0; i < end; i++) {
    for (const nibble of [bytes[i] & 0xf, bytes[i] >> 4]) crc = (crc >> 4) ^ CRC_TABLE[crc & 0xf] ^ CRC_TABLE[nibble];
  }
  return crc;
}

type Definition = { global: number; little: boolean; fields: { num: number; size: number }[]; size: number };

/** Entier positif de 1, 2 ou 4 octets ; null si absent (tous les bits à 1) ou d'une autre taille. */
function readUint(view: DataView, at: number, size: number, little: boolean): number | null {
  if (size === 1) return view.getUint8(at) === 0xff ? null : view.getUint8(at);
  if (size === 2) return view.getUint16(at, little) === 0xffff ? null : view.getUint16(at, little);
  if (size === 4) return view.getUint32(at, little) === 0xffffffff ? null : view.getUint32(at, little);
  return null;
}

function toSession(values: ReadonlyMap<number, number>): FitSession | null {
  const start = values.get(FIELD.start);
  const elapsed = values.get(FIELD.elapsedMs) ?? values.get(FIELD.timerMs);
  if (start === undefined || !elapsed) return null;
  const startMs = FIT_EPOCH_MS + start * 1000;
  const distance = values.get(FIELD.distanceCm);
  return {
    sport: values.get(FIELD.sport) ?? 0,
    subSport: values.get(FIELD.subSport) ?? null,
    start: startMs,
    end: startMs + elapsed,
    distanceM: distance ? distance / 100 : null,
    elevationM: values.get(FIELD.ascentM) ?? null,
    avgHr: values.get(FIELD.avgHr) || null,
  };
}

export function parseFit(bytes: Uint8Array): FitResult {
  if (bytes.length < 14 || String.fromCharCode(...bytes.subarray(8, 12)) !== '.FIT') return { ok: false, problem: 'not-fit' };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerSize = bytes[0];
  const end = headerSize + view.getUint32(4, true);
  if (headerSize < 12 || end + 2 > bytes.length) return { ok: false, problem: 'damaged' };
  // Somme de contrôle : 0 = non calculée par l'app qui a écrit le fichier.
  const crc = view.getUint16(end, true);
  if (crc !== 0 && crc !== crc16(bytes, end)) return { ok: false, problem: 'damaged' };

  const definitions = new Map<number, Definition>();
  const sessions: FitSession[] = [];
  let at = headerSize;
  try {
    while (at < end) {
      const header = bytes[at++];
      const compressed = (header & 0x80) !== 0;
      if (!compressed && header & 0x40) {
        // Définition : la forme des messages de ce type qui suivent.
        const little = bytes[at + 1] === 0;
        const global = view.getUint16(at + 2, little);
        const count = bytes[at + 4];
        at += 5;
        const fields: Definition['fields'] = [];
        let size = 0;
        for (let i = 0; i < count; i++, at += 3) {
          fields.push({ num: bytes[at], size: bytes[at + 1] });
          size += bytes[at + 1];
        }
        if (header & 0x20) {
          const extra = bytes[at++];
          for (let i = 0; i < extra; i++, at += 3) size += bytes[at + 1];
        }
        definitions.set(header & 0xf, { global, little, fields, size });
        continue;
      }
      const def = definitions.get(compressed ? (header >> 5) & 0x3 : header & 0xf);
      if (!def || at + def.size > end) return { ok: false, problem: 'damaged' };
      if (def.global === SESSION_MESSAGE) {
        const values = new Map<number, number>();
        let p = at;
        for (const f of def.fields) {
          const value = readUint(view, p, f.size, def.little);
          if (value !== null) values.set(f.num, value);
          p += f.size;
        }
        const session = toSession(values);
        if (session) sessions.push(session);
      }
      at += def.size;
    }
  } catch {
    return { ok: false, problem: 'damaged' };
  }
  return sessions.length ? { ok: true, sessions } : { ok: false, problem: 'no-session' };
}
