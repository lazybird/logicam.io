/**
 * Wrapper Umami côté client.
 *
 * Le script Umami est injecté côté serveur (Hono) uniquement si UMAMI_SCRIPT_URL
 * et UMAMI_WEBSITE_ID sont configurés ; sinon `window.umami` est absent et
 * toutes les fonctions ci-dessous sont des no-op silencieux.
 *
 * RGPD : ne jamais envoyer de données personnelles (téléphone, PIN, nom, email).
 */

type EventData = Record<string, string | number | boolean | null>;

interface UmamiApi {
  track: (event: string, data?: EventData) => void;
  identify: (id: string | EventData, data?: EventData) => void;
}

declare global {
  interface Window {
    umami?: UmamiApi;
  }
}

function getUmami(): UmamiApi | undefined {
  return typeof window !== 'undefined' ? window.umami : undefined;
}

/** Envoie un évènement personnalisé (ex: track('fleet_import', { rows: 12 })). */
export function track(event: string, data?: EventData): void {
  try {
    getUmami()?.track(event, data);
  } catch {
    /* l'analytics ne doit jamais casser l'application */
  }
}

/** Associe la session à un identifiant pseudonyme (ID interne, jamais de PII). */
export function identify(id: string, data?: EventData): void {
  try {
    getUmami()?.identify(id, data);
  } catch {
    /* no-op */
  }
}
