import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApiRouter } from './server/routes';
import { store } from './server/storage';

const PORT = Number(process.env.PORT ?? 3000);
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const DIST_DIR = path.resolve(process.cwd(), 'dist');

function loadEnvDefaults(): void {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fsSync.existsSync(envPath)) return;
  const parsed = dotenv.parse(fsSync.readFileSync(envPath, 'utf8'));
  const localOverrides = new Set(['SUPER_ADMIN_EMAIL', 'ADMIN_BOOTSTRAP_PASSCODE', 'ADMIN_BOOTSTRAP_SYNC']);
  for (const [key, value] of Object.entries(parsed)) {
    const existing = process.env[key]?.trim().replace(/^['"]|['"]$/g, '').trim() ?? '';
    if (!existing || /^MY_/i.test(existing) || (localOverrides.has(key) && value.trim().length > 0)) {
      process.env[key] = value;
    }
  }
}

async function startServer() {
  loadEnvDefaults();
  await store.init();
  await fs.mkdir(UPLOADS_DIR, { recursive: true });

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.use('/uploads', express.static(UPLOADS_DIR));
  app.use('/api', createApiRouter());

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SSF Mannancherry Student Conference server listening on port ${PORT} (${store.getBackendMode()} store)`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
