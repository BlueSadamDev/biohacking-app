// Échec d'enregistrement d'une saisie (journal…) : seul le type d'erreur est gardé, pour l'écran
// Contrôle des données. Jamais le contenu de la saisie ni le texte complet de l'erreur.

export type WriteErrorKind = 'busy' | 'disk' | 'other';

export type WriteError = {
  kind: WriteErrorKind;
  /** Code d'erreur SQLite s'il figure dans le message (ex. 5 = base occupée), sinon null. */
  code: number | null;
  /** Écran où l'enregistrement a échoué (ex. « journal »). */
  screen: string;
  atMs: number;
};

/** Classe une erreur d'après son message : base occupée, stockage plein ou autre. */
export function classifyWriteError(text: string, screen: string, atMs: number): WriteError {
  const match = /code\s*:?\s*(\d+)/i.exec(text);
  const code = match ? Number(match[1]) : null;
  const kind: WriteErrorKind =
    /locked|busy/i.test(text) || code === 5 || code === 6
      ? 'busy'
      : /full|disk|space/i.test(text) || code === 13
        ? 'disk'
        : 'other';
  return { kind, code, screen, atMs };
}

/** Relit l'erreur enregistrée ; null si absente ou illisible. */
export function parseWriteError(text: string | null | undefined): WriteError | null {
  if (!text) return null;
  try {
    const v = JSON.parse(text) as Partial<WriteError>;
    if ((v.kind === 'busy' || v.kind === 'disk' || v.kind === 'other') && typeof v.screen === 'string' && typeof v.atMs === 'number') {
      return { kind: v.kind, code: typeof v.code === 'number' ? v.code : null, screen: v.screen, atMs: v.atMs };
    }
  } catch {
    // illisible : comme absente
  }
  return null;
}
