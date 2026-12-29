// Identifiants des notifications (lot 5d, étape 1). Chaque notification porte un identifiant propre à son
// type (« recap:2026-12-02 ») : reprogrammer un type n'annule que ce type. Calculs purs.

// Lot 5e : « experiment » (rappel du jour d'une expérience, clé = date). Lot 6 : « bedtime » (rappel du coucher, clé = date).
export type NotificationKind = 'recap' | 'alert' | 'strength-reminder' | 'period-reminder' | 'session-rpe' | 'experiment' | 'bedtime' | 'effort-reached' | 'backup' | 'bracelet' | 'protein' | 'sessions' | 'review';

const KINDS: readonly NotificationKind[] = ['recap', 'alert', 'strength-reminder', 'period-reminder', 'session-rpe', 'experiment', 'bedtime', 'effort-reached', 'backup', 'bracelet', 'protein', 'sessions', 'review'];

/** Identifiant d'une notification : type, puis clé propre (date, identifiant d'alerte, de séance…). */
export function notificationId(kind: NotificationKind, key: string): string {
  return `${kind}:${key}`;
}

/** Type d'une notification d'après son identifiant ; null pour un identifiant d'avant le lot 5d. */
export function kindOf(id: string): NotificationKind | null {
  const kind = id.slice(0, id.indexOf(':'));
  return (KINDS as readonly string[]).includes(kind) ? (kind as NotificationKind) : null;
}

/**
 * Notifications programmées à annuler avant de reprogrammer `kind`. Avant le lot 5d, seuls les récaps
 * étaient programmés à l'avance (les autres partent tout de suite) : un identifiant sans type est donc un
 * ancien récap, annulé avec les récaps.
 */
export function idsToCancel(scheduled: readonly string[], kind: NotificationKind): string[] {
  return scheduled.filter((id) => {
    const k = kindOf(id);
    return k === kind || (k === null && kind === 'recap');
  });
}
