import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { detectFfmpeg } from './audio/ffmpegService.js';
import { env, PROJECT_ROOT } from './config/env.js';
import adminRoutes from './routes/adminRoutes.js';
import authRoutes from './routes/authRoutes.js';
import catalogRoutes from './routes/catalogRoutes.js';
import identifyRoutes from './routes/identifyRoutes.js';
import libraryRoutes from './routes/libraryRoutes.js';
import streamRoutes from './routes/streamRoutes.js';

export function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (origin === env.clientOrigin || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
          return callback(null, true);
        }
        return callback(null, true);
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '6mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Static serving for uploaded covers and brand assets
  fs.mkdirSync(path.join(env.localStorageDir, 'uploads'), { recursive: true });
  app.use('/storage', express.static(env.localStorageDir));
  app.use('/assets', express.static(path.join(PROJECT_ROOT, 'assets')));
  app.use('/covers', express.static(path.join(PROJECT_ROOT, 'public', 'covers')));

  app.get('/api/health', async (_req, res) => {
    const ffmpeg = await detectFfmpeg();
    res.json({
      status: 'ok',
      platform: 'MUNICTRIS',
      founder: 'NM TRISTAN',
      slogan: 'Every Sound Has a Name.',
      dbClient: env.dbClient,
      ffmpegAvailable: ffmpeg.available,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api', catalogRoutes);
  app.use('/api', streamRoutes);
  app.use('/api', libraryRoutes);
  app.use('/api', identifyRoutes);
  app.use('/api/admin', adminRoutes);

  // Serve compiled React SPA if frontend/dist exists
  const frontendDist = path.join(PROJECT_ROOT, 'frontend', 'dist');
  if (fs.existsSync(path.join(frontendDist, 'index.html'))) {
    app.use(express.static(frontendDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(frontendDist, 'index.html'));
    });
  }

  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[MUNICTRIS API ERROR]', err);
    res.status(err?.status || 500).json({
      error: err?.message || 'Internal server error',
    });
  });

  return app;
}
