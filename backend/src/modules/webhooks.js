import { z } from 'zod';
import { many, one, query } from '../db/pool.js';
import { audit } from '../lib/audit.js';
import { decrypt, encrypt, hmac, randomToken } from '../lib/crypto.js';
import { notFound } from '../lib/errors.js';
import { assertPublicUrl, safePost } from '../lib/ssrf.js';
import { dispatch } from '../integrations/index.js';
import { tenantStore } from '../db/tenant.js';

export { assertPublicUrl };

export const signPayload = (secret, ts, body) => `t=${ts},v1=${hmac(secret, `${ts}.${body}`)}`;

/** Verification cote recepteur : signature valide ET horodatage < 5 min (anti-rejeu). */
export function verifySignature(secret, header, body, toleranceSec = 300, now = Date.now()) {
  const m = String(header ?? '').match(/^t=(\d+),v1=([0-9a-f]{64})$/);
  if (!m) return false;
  if (Math.abs(now / 1000 - Number(m[1])) > toleranceSec) return false;
  return hmac(secret, `${m[1]}.${body}`) === m[2];
}

/** File un evenement pour chaque webhook abonne de l'organisation. */
export async function emit(orgId, event, payload) {
  const hooks = await many('SELECT id FROM webhooks WHERE org_id=$1 AND active=true AND ($2 = ANY(events) OR \'*\' = ANY(events))', [orgId, event]);
  for (const h of hooks) {
    await query('INSERT INTO webhook_deliveries(webhook_id, event, payload) VALUES ($1,$2,$3)', [h.id, event, JSON.stringify({ event, orgId, at: new Date().toISOString(), data: payload })]);
  }
  // Connecteurs first-party (Trello...) : jamais bloquants, jamais une cause d'echec de l'ecriture d'origine.
  await dispatch(orgId, event, payload).catch(() => {});
}

const BACKOFF_SEC = [30, 120, 600, 3600, 6 * 3600];

// Le worker traite TOUTES les organisations : il s'execute hors de tout contexte d'organisation (donc hors RLS), jamais sous celui de la requete qui l'a declenche.
export const deliverDue = (limit = 20, log = console) => tenantStore.run({ orgId: null }, () => deliverBatch(limit, log));

async function deliverBatch(limit, log) {
  // Bail atomique : chaque livraison est reservee 2 minutes par UN seul worker (SKIP LOCKED dans une seule instruction).
  // Sans cela, deux instances serverless simultanees enverraient le meme evenement deux fois.
  const due = await many(
    `WITH picked AS (
       SELECT d.id FROM webhook_deliveries d JOIN webhooks w ON w.id=d.webhook_id
        WHERE d.status='pending' AND d.next_attempt_at <= now() AND w.active=true
        ORDER BY d.next_attempt_at LIMIT $1 FOR UPDATE OF d SKIP LOCKED)
     UPDATE webhook_deliveries d SET next_attempt_at = now() + interval '2 minutes'
       FROM picked, webhooks w WHERE d.id = picked.id AND w.id = d.webhook_id
     RETURNING d.*, w.url, w.secret_enc`,
    [limit],
  ).catch(() => []);
  for (const d of due) {
    try {
      const body = JSON.stringify(d.payload);
      const ts = Math.floor(Date.now() / 1000);
      // safePost verifie l'URL, puis chaque adresse resolue au moment de la connexion (anti DNS-rebinding), sans redirection.
      const res = await safePost(d.url, {
        timeoutMs: 8000,
        headers: { 'Content-Type': 'application/json', 'Kairos-Event': d.event, 'Kairos-Delivery': d.id, 'Kairos-Signature': signPayload(decrypt(d.secret_enc, 'webhook'), ts, body) },
        body,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await query(`UPDATE webhook_deliveries SET status='delivered', attempts=attempts+1, last_error=NULL WHERE id=$1`, [d.id]);
    } catch (e) {
      const attempts = d.attempts + 1;
      const dead = attempts > BACKOFF_SEC.length;
      await query(
        `UPDATE webhook_deliveries SET attempts=$2, last_error=$3, status=$4, next_attempt_at = now() + make_interval(secs => $5) WHERE id=$1`,
        [d.id, attempts, String(e.message).slice(0, 300), dead ? 'dead' : 'pending', BACKOFF_SEC[Math.min(attempts - 1, BACKOFF_SEC.length - 1)]],
      );
      log.warn?.(`webhook ${d.id} echec #${attempts}: ${e.message}`);
    }
  }
  return due.length;
}

export function startWebhookWorker(log) {
  const t = setInterval(() => deliverDue(20, log).catch((e) => log.error(e)), 10_000);
  t.unref();
  return () => clearInterval(t);
}

export default async function webhookRoutes(app) {
  app.get('/webhooks', { preHandler: app.guard('admin') }, async (req) => ({
    webhooks: await many('SELECT id, url, events, active, created_at FROM webhooks WHERE org_id=$1 ORDER BY created_at DESC', [req.auth.orgId]),
  }));

  app.post('/webhooks', { preHandler: app.guard('admin') }, async (req, reply) => {
    const b = z.object({ url: z.string().url().max(500), events: z.array(z.string().max(60)).min(1).max(20).default(['*']) }).parse(req.body);
    await assertPublicUrl(b.url);
    const secret = `whsec_${randomToken(24)}`;
    const w = await one(
      'INSERT INTO webhooks(org_id, url, secret_enc, events) VALUES ($1,$2,$3,$4) RETURNING id, url, events, active, created_at',
      [req.auth.orgId, b.url, encrypt(secret, 'webhook'), b.events],
    );
    await audit(req.auth.orgId, req.auth.userId, 'webhook.created', 'webhook', w.id, { url: b.url });
    reply.code(201);
    return { ...w, secret }; // montre une seule fois
  });

  app.delete('/webhooks/:id', { preHandler: app.guard('admin') }, async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const r = await query('DELETE FROM webhooks WHERE id=$1 AND org_id=$2', [id, req.auth.orgId]);
    if (!r.rowCount) throw notFound();
    await audit(req.auth.orgId, req.auth.userId, 'webhook.deleted', 'webhook', id);
    return { ok: true };
  });

  app.get('/webhooks/deliveries', { preHandler: app.guard('admin') }, async (req) => {
    const { status } = z.object({ status: z.enum(['pending', 'delivered', 'dead']).optional() }).parse(req.query);
    return {
      deliveries: await many(
        `SELECT d.id, d.event, d.status, d.attempts, d.last_error, d.next_attempt_at, d.created_at, w.url
           FROM webhook_deliveries d JOIN webhooks w ON w.id=d.webhook_id
          WHERE w.org_id=$1 AND ($2::text IS NULL OR d.status=$2) ORDER BY d.created_at DESC LIMIT 100`,
        [req.auth.orgId, status ?? null],
      ),
    };
  });

  // File des lettres mortes : rejouer manuellement une livraison abandonnee.
  app.post('/webhooks/deliveries/:id/replay', { preHandler: app.guard('admin') }, async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const r = await query(
      `UPDATE webhook_deliveries d SET status='pending', attempts=0, next_attempt_at=now(), last_error=NULL
         FROM webhooks w WHERE d.id=$1 AND w.id=d.webhook_id AND w.org_id=$2`,
      [id, req.auth.orgId],
    );
    if (!r.rowCount) throw notFound();
    return { ok: true };
  });

  app.post('/webhooks/deliveries/process', { preHandler: app.guard('admin') }, async () => ({ processed: await deliverDue(50) }));
}
