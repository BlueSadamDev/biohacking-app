// Fabrique de fichiers FIT fictifs pour les tests (format binaire des montres). Aucune vraie séance.

export type FakeSession = {
  sport?: number;
  subSport?: number;
  start: number;
  elapsedMs?: number;
  distanceCm?: number;
  ascentM?: number;
  avgHr?: number;
};

const NIBBLES = [0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400];

function crc(bytes: readonly number[]): number {
  let c = 0;
  for (const b of bytes) {
    c = ((c >> 4) & 0x0fff) ^ NIBBLES[c & 0xf] ^ NIBBLES[b & 0xf];
    c = ((c >> 4) & 0x0fff) ^ NIBBLES[c & 0xf] ^ NIBBLES[(b >> 4) & 0xf];
  }
  return c;
}

/** `gps` : ajoute un point du parcours avant la séance ; `big` : ordre des octets inversé. */
export function fakeFit(sessions: readonly FakeSession[], options: { gps?: boolean; big?: boolean } = {}): Uint8Array {
  const num = (value: number, size: number) => {
    const list = Array.from({ length: size }, (_, i) => Math.floor(value / 256 ** i) % 256);
    return options.big ? list.reverse() : list;
  };
  const arch = options.big ? 1 : 0;
  const body: number[] = [];
  if (options.gps) {
    // Point du parcours : heure, latitude, longitude, avec un champ ajouté par une app (en-tête 0x61).
    body.push(0x61, 0, arch, ...num(20, 2), 3, 253, 4, 0x86, 0, 4, 0x85, 1, 4, 0x85, 1, 0, 2, 0);
    body.push(0x01, ...num(1_000, 4), ...num(123_456, 4), ...num(654_321, 4), 7, 7);
    // Le même avec une heure compressée dans l'en-tête (type local 1).
    body.push(0xa5, ...num(1_001, 4), ...num(123_457, 4), ...num(654_322, 4), 7, 7);
  }
  const fields = [[2, 4, 0x86], [5, 1, 0], [6, 1, 0], [7, 4, 0x86], [9, 4, 0x86], [22, 2, 0x84], [16, 1, 2]];
  body.push(0x40, 0, arch, ...num(18, 2), fields.length, ...fields.flat());
  for (const s of sessions) {
    body.push(
      0x00,
      ...num((s.start - Date.UTC(1989, 11, 31)) / 1000, 4),
      s.sport ?? 0xff,
      s.subSport ?? 0xff,
      ...num(s.elapsedMs ?? 0xffffffff, 4),
      ...num(s.distanceCm ?? 0xffffffff, 4),
      ...num(s.ascentM ?? 0xffff, 2),
      s.avgHr ?? 0xff,
    );
  }
  const size = body.length;
  const file = [14, 0x20, 0, 0, size & 0xff, (size >> 8) & 0xff, 0, 0, 0x2e, 0x46, 0x49, 0x54, 0, 0, ...body];
  const sum = crc(file);
  return Uint8Array.from([...file, sum & 0xff, sum >> 8]);
}
