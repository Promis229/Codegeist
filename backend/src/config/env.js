import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Loads backend/.env in development (no dependency). Variables already defined win.
const here = path.dirname(fileURLToPath(import.meta.url));
for (const envFile of [path.resolve(here, '../../.env'), path.resolve(here, '../../../.env')]) {
  if (!existsSync(envFile)) continue;
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined && m[2] !== '') process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const isTest = process.env.NODE_ENV === 'test';
const isProd = process.env.NODE_ENV === 'production';

function required(name, fallback) {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') throw new Error(`Variable d'environnement manquante: ${name}`);
  return v;
}

export function testDatabaseUrl(base) {
  if (process.env.DATABASE_URL_TEST) return process.env.DATABASE_URL_TEST;
  const u = new URL(base);
  if (!u.pathname.endsWith('_test')) u.pathname = `${u.pathname}_test`;
  return u.toString();
}

const jwtSecret = required('JWT_SECRET', isTest ? 'test-secret-test-secret-test-secret-00' : undefined);
const encKey = required('ENCRYPTION_KEY', isTest ? 'a'.repeat(64) : undefined);
if (jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
if (!/^[0-9a-f]{64}$/i.test(encKey)) throw new Error('ENCRYPTION_KEY must be 64 hexadecimal characters (32 bytes)');

// Rotation: old keys (read only), comma-separated. A key removed here makes its data unreadable.
const previousEncryptionKeys = (process.env.ENCRYPTION_KEYS_PREVIOUS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
for (const k of previousEncryptionKeys) if (!/^[0-9a-f]{64}$/i.test(k)) throw new Error('ENCRYPTION_KEYS_PREVIOUS: each key must be 64 hexadecimal characters');
// Token secret rotation: the old secret is only accepted for verification, until the tokens (15 min) expire.
const jwtSecretPrevious = (process.env.JWT_SECRET_PREVIOUS ?? '').trim();
if (jwtSecretPrevious && jwtSecretPrevious.length < 32) throw new Error('JWT_SECRET_PREVIOUS must be at least 32 characters');

export const env = Object.freeze({
  isTest,
  previousEncryptionKeys: previousEncryptionKeys.map((k) => Buffer.from(k, 'hex')),
  jwtSecretPrevious,
  isProd,
  port: Number(process.env.PORT ?? 4000),
  host: process.env.HOST ?? '0.0.0.0',
  // The tests ALWAYS use a separate database (<name>_test, or DATABASE_URL_TEST): they recreate and delete
  // demonstration data, which must never touch the real database.
  databaseUrl: isTest ? testDatabaseUrl(required('DATABASE_URL')) : required('DATABASE_URL'),
  jwtSecret,
  encryptionKey: Buffer.from(encKey, 'hex'),
  publicUrl: (process.env.PUBLIC_URL ?? 'http://localhost:4000').replace(/\/$/, ''),
  webUrl: (process.env.WEB_URL ?? 'http://localhost:5173').replace(/\/$/, ''),
  // Strict limit on the sensitive routes (per IP and per minute). Raised in tests so they do not block themselves.
  strictRate: Number(process.env.STRICT_RATE_MAX ?? (isTest ? 10_000 : 10)),
  accessTtlSec: 15 * 60,
  refreshTtlSec: 30 * 24 * 3600,
  google: { id: process.env.GOOGLE_CLIENT_ID ?? '', secret: process.env.GOOGLE_CLIENT_SECRET ?? '' },
  github: { id: process.env.GITHUB_CLIENT_ID ?? '', secret: process.env.GITHUB_CLIENT_SECRET ?? '' },
  forgeAppId: process.env.FORGE_APP_ID ?? '',
  // AI service (Kairos Brain) deployed separately. Optional: without it, the lexical analyses take over.
  mlUrl: (process.env.ML_URL ?? '').replace(/\/$/, ''),
  mlApiKey: process.env.ML_API_KEY ?? '',
  seedDemo: (process.env.SEED_DEMO ?? 'false') === 'true',
  // Public "try the demo" entry (AGENT session on the demonstration organization). Disabled by default.
  demoLogin: (process.env.DEMO_LOGIN ?? 'false') === 'true',
  // Row-level security: each authenticated request runs under the restricted kairos_app role, limited to its organization by the database.
  rlsEnforce: (process.env.RLS_ENFORCE ?? 'false') === 'true',
});
