/**
 * Configuration d'environnement centralisée.
 *
 * Le mode démo est un opt-in explicite : sans DEMO_MODE=true (ou NODE_ENV=demo),
 * aucune donnée fictive n'est semée et aucun compte démo n'est exposé.
 * Les valeurs sont lues à chaque appel (pas de figement au chargement du module).
 */
export function isDemoMode(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.DEMO_MODE === 'true' || env.NODE_ENV === 'demo';
}

/** PIN utilisé pour les comptes de démonstration (surchargeable via DEMO_PIN, 4 chiffres). */
export function getDemoPin(env: NodeJS.ProcessEnv = process.env): string {
  const pin = env.DEMO_PIN?.trim();
  return pin && /^\d{4}$/.test(pin) ? pin : '1234';
}
