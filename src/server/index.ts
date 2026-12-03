import fs from 'node:fs';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import dotenv from 'dotenv';
import { app } from './app.js';
import { ensureSchema } from './db/migrate.js';
import { ensureSeedData } from './db/seed.js';
import { ensureBootstrapAdmin } from './db/bootstrap.js';
import { createIndexHtmlHandler, getUmamiConfig } from './analytics.js';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;

async function bootstrap() {
  // 1. Initialisation auto du schéma et des données si base configurée
  try {
    console.log('🔄 Initialisation de la base de données...');
    await ensureSchema();
    await ensureSeedData();
    await ensureBootstrapAdmin();
  } catch (err) {
    console.error('⚠️ Avertissement : échec lors de l’initialisation DB :', err);
  }

  // 2. En production, servir les fichiers statiques du build client
  const clientDist = path.resolve(process.cwd(), 'dist/client');
  if (fs.existsSync(clientDist)) {
    console.log(`📦 Fichiers frontend détectés dans ${clientDist}, activation du mode SPA.`);
    // index.html est servi par Hono pour y injecter le script Umami (UMAMI_SCRIPT_URL / UMAMI_WEBSITE_ID)
    const indexHandler = createIndexHtmlHandler(path.join(clientDist, 'index.html'));
    app.get('/', indexHandler);
    app.get('/index.html', indexHandler);
    app.use('/*', serveStatic({ root: './dist/client' }));
    app.get('*', indexHandler);
    console.log(getUmamiConfig() ? '📈 Umami activé.' : 'ℹ️ Umami désactivé (UMAMI_SCRIPT_URL / UMAMI_WEBSITE_ID non définis ou invalides).');
  }

  // 3. Lancement du serveur Hono
  serve(
    {
      fetch: app.fetch,
      port: PORT,
    },
    (info) => {
      console.log(`🚀 LogiCam Industrial OS démarré sur le port ${info.port}`);
    }
  );
}

bootstrap().catch((err) => {
  console.error('❌ Erreur critique au démarrage du serveur :', err);
  process.exit(1);
});
