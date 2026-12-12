import { classifyWriteError, parseWriteError } from './writeErrors';

const AT = Date.parse('2026-01-12T08:00:00.000Z');

describe('classifyWriteError', () => {
  it('reconnaît la base occupée, par le texte ou par le code', () => {
    expect(classifyWriteError('Error code 5: database is locked', 'journal', AT)).toEqual({
      kind: 'busy',
      code: 5,
      screen: 'journal',
      atMs: AT,
    });
    expect(classifyWriteError('SQLITE_BUSY', 'journal', AT).kind).toBe('busy');
  });

  it('reconnaît le stockage plein, et range le reste dans « autre »', () => {
    expect(classifyWriteError('Error code : 13 database or disk is full', 'journal', AT).kind).toBe('disk');
    expect(classifyWriteError('quelque chose', 'journal', AT)).toEqual({ kind: 'other', code: null, screen: 'journal', atMs: AT });
  });

  it('ne garde jamais le texte de l’erreur', () => {
    const saved = JSON.stringify(classifyWriteError('code 19: valeur 78,4 refusée', 'journal', AT));
    expect(saved).not.toContain('78');
  });
});

describe('parseWriteError', () => {
  it('relit ce qui a été enregistré et ignore une valeur illisible', () => {
    const e = classifyWriteError('database is locked', 'journal', AT);
    expect(parseWriteError(JSON.stringify(e))).toEqual(e);
    expect(parseWriteError('{"kind":"x"}')).toBeNull();
    expect(parseWriteError('pas du json')).toBeNull();
    expect(parseWriteError(null)).toBeNull();
  });
});
