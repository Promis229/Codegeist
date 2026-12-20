import { createRemoteJWKSet, jwtVerify, decodeProtectedHeader } from 'jose';
import { env } from '../config/env.js';
import { one } from '../db/pool.js';
import { slugify } from './service.js';
import { unauthorized } from '../lib/errors.js';

// Public signing keys of the Forge Invocation Tokens (FIT). See the "Forge remote - essentials" docs.
const JWKS_URL = process.env.FORGE_JWKS_URL ?? 'https://forge.cdn.prod.atlassian-dev.net/.well-known/jwks.json';
let jwks;
let override = null;

/** Lets the tests inject a verifier without calling the network. */
export const setForgeVerifier = (fn) => { override = fn; };

/**
 * Audiences accepted for our application. The token carries the full ARI (ari:cloud:ecosystem::app/<uuid>);
 * the bare UUID is accepted too, in case the FORGE_APP_ID variable only holds the identifier.
 */
export function forgeAudiences(appId) {
  const id = String(appId ?? '').trim();
  if (!id) return [];
  const uuid = id.split('/').pop();
  return [...new Set([id, uuid, `ari:cloud:ecosystem::app/${uuid}`])];
}

export function looksLikeForgeToken(token) {
  try { return decodeProtectedHeader(token).alg === 'RS256'; } catch { return false; }
}

export async function verifyForgeToken(token) {
  if (override) return override(token);
  jwks ??= createRemoteJWKSet(new URL(JWKS_URL), { cooldownDuration: 30_000 });
  try {
    const opts = { issuer: 'forge/invocation-token', algorithms: ['RS256'] };
    if (env.forgeAppId) opts.audience = forgeAudiences(env.forgeAppId); // the audience MUST be our application
    else if (env.isProd) throw new Error('FORGE_APP_ID requis en production');
    const { payload } = await jwtVerify(token, jwks, opts);
    return payload;
  } catch (e) {
    // Rejection reason in the logs (never the token itself): helps diagnose a misconfiguration.
    console.warn('[forge] jeton refuse :', e?.code ?? e?.name, e?.claim ?? '', e?.message);
    throw unauthorized('Forge Invocation Token invalide');
  }
}

/** Finds (or provisions) the organization linked to an Atlassian site (cloudId). */
export async function orgForCloud(cloudId) {
  if (!cloudId) throw unauthorized('cloudId missing from the Forge token');
  const found = await one('SELECT id FROM orgs WHERE forge_cloud_id=$1', [cloudId]);
  if (found) return found.id;
  const created = await one(
    `INSERT INTO orgs(name, slug, forge_cloud_id, settings) VALUES ($1,$2,$3,'{"portalEnabled":false}')
     ON CONFLICT (forge_cloud_id) DO UPDATE SET forge_cloud_id = EXCLUDED.forge_cloud_id RETURNING id`,
    [`Atlassian ${cloudId.slice(0, 8)}`, `${slugify('atl')}-${cloudId.slice(0, 8)}`, cloudId],
  );
  return created.id;
}
