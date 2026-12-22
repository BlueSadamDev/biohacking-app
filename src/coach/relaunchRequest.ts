// « Relancer le bilan » depuis le bilan ouvert (refonte, étape 4) : la demande est lue par l'onglet Coach,
// seul endroit où le modèle est chargé et où la rédaction peut être arrêtée.

let requested = false;

export function requestRelaunch(): void {
  requested = true;
}

/** Vrai une seule fois après une demande. */
export function consumeRelaunchRequest(): boolean {
  const value = requested;
  requested = false;
  return value;
}
