// Chaque chemin ouvert par un bouton ou une notification doit correspondre à un écran de `src/app/`
// (refonte des écrans : Réglages a quitté la barre d'onglets, des écrans ont changé de place).

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const SRC = join(__dirname, '..');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return files(full);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
  });
}

/** Chemins des écrans : « (tabs)/ » et « index » ne comptent pas, « [metric] » accepte toute valeur. */
const ROUTES = files(join(SRC, 'app'))
  .map((f) => relative(join(SRC, 'app'), f).split(sep).join('/').replace(/\.tsx?$/, ''))
  .filter((f) => !f.endsWith('_layout'))
  .map((f) => '/' + f.replace(/\(tabs\)\//, '').replace(/(^|\/)index$/, ''))
  .map((r) => (r === '/' ? r : r.replace(/\/$/, '')))
  .map((r) => new RegExp('^' + r.replace(/\[[^\]]+\]/g, '[^/]+') + '$'));

const PATTERNS = [
  /router\.(?:push|navigate|replace|dismissTo)\(\s*['"`](\/[^'"`]*)/g,
  /(?:pathname|url):\s*['"`](\/[^'"`]*)/g,
];

const LINKS = files(SRC).flatMap((f) => {
  const code = readFileSync(f, 'utf8');
  return PATTERNS.flatMap((p) => [...code.matchAll(p)].map((m) => ({ file: relative(SRC, f), path: m[1].split('?')[0] })));
});

describe('liens vers les écrans', () => {
  it('trouve les liens et les écrans', () => {
    expect(LINKS.length).toBeGreaterThan(20);
    expect(LINKS.map((l) => l.path)).toContain('/reglages');
  });

  it('chaque lien mène à un écran existant', () => {
    expect(LINKS.filter((l) => !ROUTES.some((r) => r.test(l.path)))).toEqual([]);
  });
});
