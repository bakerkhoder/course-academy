import path from 'node:path';
import crypto from 'node:crypto';

const env = process.env;
const isProd = env.NODE_ENV === 'production';

function required(name, devFallback) {
  const v = env[name];
  if (v) return v;
  if (!isProd && devFallback !== undefined) return devFallback;
  throw new Error(`Missing required environment variable ${name}`);
}

const dataDir = path.resolve(env.DATA_DIR || './data');

export const config = {
  isProd,
  port: Number(env.PORT || 5000),
  // Public URL of the site (used for payment redirects / OAuth callbacks)
  publicUrl: (env.PUBLIC_URL || 'http://localhost:5173').replace(/\/$/, ''),
  dataDir,
  dbFile: env.DB_FILE || path.join(dataDir, 'app.db'),
  uploadsDir: path.join(dataDir, 'uploads'),
  // Dev fallback is random per boot so an unset secret is never predictable
  jwtSecret: required('JWT_SECRET', crypto.randomBytes(32).toString('hex')),
  // Used to encrypt stored third‑party tokens (YouTube refresh token)
  encryptionKey: required('ENCRYPTION_KEY', 'dev-only-encryption-key-change-me'),
  sessionDays: Number(env.SESSION_DAYS || 14),
  // How many devices one customer account may be signed in on at once (staff are not limited)
  maxDevices: Math.max(1, Number(env.MAX_DEVICES || 2)),
  currency: env.CURRENCY || 'USD',
  staticDir: env.STATIC_DIR ? path.resolve(env.STATIC_DIR) : null,

  whish: {
    // mock | sandbox | production
    mode: env.WHISH_MODE || 'mock',
    baseUrl:
      env.WHISH_BASE_URL ||
      (env.WHISH_MODE === 'production'
        ? 'https://whish.money/itel-service/api'
        : 'https://lb.sandbox.whish.money/itel-service/api'),
    channel: env.WHISH_CHANNEL || '',
    secret: env.WHISH_SECRET || '',
    websiteUrl: env.WHISH_WEBSITE_URL || '',
  },

  youtube: {
    clientId: env.YOUTUBE_CLIENT_ID || '',
    clientSecret: env.YOUTUBE_CLIENT_SECRET || '',
    // Optional, enables automatic duration lookup for pasted links
    apiKey: env.YOUTUBE_API_KEY || '',
    maxUploadMb: Number(env.YOUTUBE_MAX_UPLOAD_MB || 2048),
  },
};

// The mock simulator lets anyone "approve" their own payment. On a live site it must never be reachable,
// so in production mock mode switches online checkout off (access codes still work), unless explicitly
// allowed for a private demo with ALLOW_MOCK_PAYMENTS=true.
config.whish.checkoutEnabled = !(isProd && config.whish.mode === 'mock' && env.ALLOW_MOCK_PAYMENTS !== 'true');

if (isProd) {
  // Refuse to start with weak or placeholder secrets: they protect every session and the YouTube token
  for (const [name, v] of [['JWT_SECRET', config.jwtSecret], ['ENCRYPTION_KEY', config.encryptionKey]]) {
    if (v.length < 32 || /change|example|dev-only|secret/i.test(v)) throw new Error(`Set a strong ${name} in production (generate one with: openssl rand -hex 32)`);
  }
}
