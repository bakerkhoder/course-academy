import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';
import { config } from './config.js';
import { loadUser } from './lib/auth.js';
import { HttpError } from './lib/errors.js';
import authRoutes from './routes/auth.js';
import courseRoutes from './routes/courses.js';
import learnRoutes from './routes/learn.js';
import paymentRoutes, { redeemRouter } from './routes/payments.js';
import studioRoutes, { youtubeAdminRouter } from './routes/studio.js';
import adminRoutes from './routes/admin.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // Behind Caddy/Nginx in production: trust the first proxy for correct client IPs (rate limits)
  app.set('trust proxy', config.isProd ? 1 : false);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", 'https://www.youtube.com', 'https://s.ytimg.com'],
          frameSrc: ['https://www.youtube-nocookie.com', 'https://www.youtube.com'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https://i.ytimg.com', 'https:'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          connectSrc: ["'self'"],
          mediaSrc: ["'self'", 'blob:'],
          workerSrc: ["'self'", 'blob:'],
          upgradeInsecureRequests: config.isProd ? [] : null,
        },
      },
      crossOriginEmbedderPolicy: false,
      // YouTube's embedded player refuses to talk to a page that sends no referrer (helmet's default is
      // no-referrer). This sends only "https://our-site" to other sites, never the page path.
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );
  if (!config.isProd && process.env.NODE_ENV !== 'test') app.use(morgan('dev'));
  else if (config.isProd) app.use(morgan('combined'));

  app.use(express.json({ limit: '200kb' }));
  app.use(express.urlencoded({ extended: false, limit: '50kb' }));
  app.use(cookieParser());

  // CSRF defence: session cookie is SameSite=Lax, and state-changing API calls must come from our own origin
  app.use('/api', (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || req.path === '/payments/callback') return next();
    const origin = req.get('origin');
    if (origin && new URL(origin).host !== req.get('host') && origin !== config.publicUrl)
      return res.status(403).json({ error: 'Cross-site request blocked' });
    next();
  });

  app.use('/api', rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }));
  app.use(loadUser);

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  // Public, non-secret settings the website needs
  app.get('/api/config', (_req, res) => res.json({ checkoutEnabled: config.whish.checkoutEnabled, currency: config.currency }));
  app.use('/api/auth', authRoutes);
  app.use('/api/courses', courseRoutes);
  app.use('/api/learn', learnRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/codes', redeemRouter);
  app.use('/api/studio', studioRoutes);
  app.use('/api/admin/youtube', youtubeAdminRouter);
  app.use('/api/admin', adminRoutes);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  // Uploaded thumbnails
  app.use('/uploads', express.static(config.uploadsDir, { maxAge: '30d', immutable: true, fallthrough: false }));

  // Built frontend (single deployable). In development Vite serves the frontend instead.
  if (config.staticDir && fs.existsSync(config.staticDir)) {
    app.use(express.static(config.staticDir, { maxAge: '1y', index: false, setHeaders: (res, p) => p.endsWith('.html') && res.setHeader('Cache-Control', 'no-cache') }));
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(config.staticDir, 'index.html'));
    });
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, fields: err.details });
    if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'That file is too large' });
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
    console.error(`[error] ${req.method} ${req.originalUrl}`, err);
    res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
  });

  return app;
}
