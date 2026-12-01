import { z } from 'zod';
import { many, one, query } from '../db/pool.js';
import { audit } from '../lib/audit.js';
import { encrypt } from '../lib/crypto.js';
import { badRequest, notFound } from '../lib/errors.js';
import { CONNECTORS, loadConfig } from '../integrations/index.js';

const PUBLIC = 'id, kind, name, events, enabled, last_status, last_error, last_run_at, created_at';
const uuid = z.string().uuid();

/** Administration des connecteurs (Statuspage, Trello). Les secrets sont chiffres et ne ressortent jamais. */
export default async function integrationRoutes(app) {
  const admin = { preHandler: app.guard('admin') };

  app.get('/integrations', admin, async (req) => ({
    available: Object.values(CONNECTORS).map((c) => ({ kind: c.kind, events: c.events })),
    integrations: await many(`SELECT ${PUBLIC} FROM integrations WHERE org_id=$1 ORDER BY created_at DESC`, [req.auth.orgId]),
  }));

  app.post('/integrations', admin, async (req, reply) => {
    const b = z.object({ kind: z.enum(Object.keys(CONNECTORS)), name: z.string().trim().min(2).max(80), config: z.record(z.string(), z.unknown()), events: z.array(z.string().max(60)).max(10).optional() }).parse(req.body);
    const connector = CONNECTORS[b.kind];
    const parsed = connector.configSchema.safeParse(b.config);
    if (!parsed.success) throw badRequest(parsed.error.issues.map((i) => `${i.path.join('.')} : ${i.message}`).join(' ; '));
    // On ne sauvegarde jamais une configuration qu'on n'a pas pu verifier aupres du service.
    let check;
    try { check = await connector.verify(parsed.data); } catch (e) { throw badRequest(`Connexion refusee : ${String(e.message).slice(0, 160)}`); }
    const row = await one(
      `INSERT INTO integrations(org_id, kind, name, config_enc, events) VALUES ($1,$2,$3,$4,$5) RETURNING ${PUBLIC}`,
      [req.auth.orgId, b.kind, b.name, encrypt(JSON.stringify(parsed.data), 'integration'), b.events ?? connector.events],
    );
    await audit(req.auth.orgId, req.auth.userId, 'integration.created', 'integration', row.id, { kind: b.kind, name: b.name });
    reply.code(201);
    return { ...row, verified: check.detail };
  });

  app.patch('/integrations/:id', admin, async (req) => {
    const { id } = z.object({ id: uuid }).parse(req.params);
    const b = z.object({ enabled: z.boolean() }).parse(req.body);
    const row = await one(`UPDATE integrations SET enabled=$3 WHERE id=$1 AND org_id=$2 RETURNING ${PUBLIC}`, [id, req.auth.orgId, b.enabled]);
    if (!row) throw notFound();
    await audit(req.auth.orgId, req.auth.userId, b.enabled ? 'integration.enabled' : 'integration.disabled', 'integration', id);
    return row;
  });

  app.delete('/integrations/:id', admin, async (req) => {
    const { id } = z.object({ id: uuid }).parse(req.params);
    const r = await query('DELETE FROM integrations WHERE id=$1 AND org_id=$2', [id, req.auth.orgId]);
    if (!r.rowCount) throw notFound();
    await audit(req.auth.orgId, req.auth.userId, 'integration.deleted', 'integration', id);
    return { ok: true };
  });

  app.post('/integrations/:id/test', admin, async (req) => {
    const { id } = z.object({ id: uuid }).parse(req.params);
    const row = await one('SELECT * FROM integrations WHERE id=$1 AND org_id=$2', [id, req.auth.orgId]);
    if (!row) throw notFound();
    try { return { ok: true, ...(await CONNECTORS[row.kind].verify(loadConfig(row))) }; }
    catch (e) { return { ok: false, error: String(e.message).slice(0, 200) }; }
  });

  // Publier sur Statuspage est PUBLIC : action explicite d'un administrateur, avec confirmation obligatoire, journalisee.
  app.post('/integrations/:id/publish-incident', admin, async (req, reply) => {
    const { id } = z.object({ id: uuid }).parse(req.params);
    const b = z.object({
      name: z.string().trim().min(3).max(200), body: z.string().trim().max(4000).default(''),
      status: z.enum(['investigating', 'identified', 'monitoring']).default('investigating'),
      impact: z.enum(['none', 'minor', 'major', 'critical']).optional(), confirm: z.literal(true),
    }).parse(req.body);
    const row = await one(`SELECT * FROM integrations WHERE id=$1 AND org_id=$2 AND kind='statuspage' AND enabled`, [id, req.auth.orgId]);
    if (!row) throw notFound('Connecteur Statuspage introuvable ou desactive');
    let out;
    try { out = await CONNECTORS.statuspage.publishIncident(loadConfig(row), b); }
    catch (e) { throw badRequest(`Publication refusee : ${String(e.message).slice(0, 160)}`); }
    await audit(req.auth.orgId, req.auth.userId, 'integration.incident_published', 'integration', id, { name: b.name, status: b.status, impact: b.impact ?? null, incidentId: out.id });
    reply.code(201);
    return out;
  });
}
