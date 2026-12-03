import fs from 'node:fs';
import path from 'node:path';
import type { Context } from 'hono';

/**
 * Intégration Umami (analytics sans cookie) côté serveur.
 *
 * Variables d'environnement lues à l'exécution (pas au build) :
 * - UMAMI_SCRIPT_URL  : ex. https://stats.pulsation.cloud/script.js
 * - UMAMI_WEBSITE_ID  : UUID du site dans le dashboard Umami
 *
 * Si l'une des deux est absente (ou si le website ID est un placeholder),
 * le script n'est PAS injecté : aucun appel externe, aucun tracking.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface UmamiConfig {
  scriptUrl: string;
  websiteId: string;
}

export function getUmamiConfig(env: NodeJS.ProcessEnv = process.env): UmamiConfig | null {
  const scriptUrl = env.UMAMI_SCRIPT_URL?.trim();
  const websiteId = env.UMAMI_WEBSITE_ID?.trim();
  if (!scriptUrl || !websiteId) return null;
  if (!UUID_RE.test(websiteId)) return null; // ignore les placeholders
  try {
    const url = new URL(scriptUrl);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  } catch {
    return null;
  }
  return { scriptUrl, websiteId };
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildUmamiTag(config: UmamiConfig): string {
  return `<script defer src="${escapeAttr(config.scriptUrl)}" data-website-id="${escapeAttr(config.websiteId)}"></script>`;
}

/** Injecte le tag Umami juste avant </head> (no-op si non configuré). */
export function injectUmami(html: string, env: NodeJS.ProcessEnv = process.env): string {
  const config = getUmamiConfig(env);
  if (!config) return html;
  const tag = buildUmamiTag(config);
  return html.includes('</head>') ? html.replace('</head>', `    ${tag}\n  </head>`) : html;
}

/**
 * Handler Hono qui sert index.html (SPA) avec le script Umami injecté.
 * Le fichier est relu à chaque requête uniquement si son mtime change.
 */
export function createIndexHtmlHandler(indexPath: string = path.resolve(process.cwd(), 'dist/client/index.html')) {
  let cachedMtime = 0;
  let cachedHtml = '';

  return (c: Context) => {
    const stat = fs.statSync(indexPath);
    if (stat.mtimeMs !== cachedMtime) {
      cachedHtml = fs.readFileSync(indexPath, 'utf8');
      cachedMtime = stat.mtimeMs;
    }
    c.header('Cache-Control', 'no-cache');
    return c.html(injectUmami(cachedHtml));
  };
}
