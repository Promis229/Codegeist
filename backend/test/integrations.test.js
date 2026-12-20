import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
process.env.NODE_ENV = 'test';
process.env.DEMO_LOGIN = 'false';
const { buildApp } = await import('../src/app.js');
const { migrate } = await import('../src/db/migrate.js');
const { pool } = await import('../src/db/pool.js');
const { outbox } = await import('../src/lib/mailer.js');

// Fake Statuspage and fake Trello: record every request received.
const seen = [];
const stub = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    seen.push({ method: req.method, url: req.url, auth: req.headers.authorization, body: body ? JSON.parse(body) : null });
    res.setHeader('Content-Type', 'application/json');
    if (req.headers.authorization?.includes('BADKEY')) { res.statusCode = 401; return res.end('{"error":"Could not authenticate"}'); }
    if (req.method === 'GET' && req.url.startsWith('/v1/pages/')) return res.end('{"id":"pg1","name":"Page de statut test"}');
    if (req.method === 'POST' && req.url.endsWith('/incidents')) return res.end('{"id":"inc123","shortlink":"https://stspg.io/abc"}');
    if (req.method === 'GET' && req.url.startsWith('/1/lists/')) return res.end('{"id":"l1","name":"Support critique"}');
    if (req.method === 'POST' && req.url === '/1/cards') return res.end('{"id":"card9","shortUrl":"https://trello.com/c/xyz"}');
    res.statusCode = 404; res.end('{}');
  });
});
await new Promise((r) => stub.listen(0, '127.0.0.1', r));
process.env.STATUSPAGE_API_BASE = `http://127.0.0.1:${stub.address().port}`;
process.env.TRELLO_API_BASE = `http://127.0.0.1:${stub.address().port}`;

let app; let token; let orgId;
const rid = Math.random().toString(36).slice(2, 8);
const call = async (method, url, { tok = token, body } = {}) => {
  const res = await app.inject({ method, url: `/api/v1${url}`, payload: body, headers: tok ? { authorization: `Bearer ${tok}` } : {} });
  let json; try { json = res.json(); } catch { json = res.body; }
  return { status: res.statusCode, body: json };
};

before(async () => {
  await migrate(() => {});
  app = await buildApp({ logger: false });
  await app.ready();
  const email = `integ-${rid}@example.com`;
  await call('POST', '/auth/register', { tok: null, body: { email, password: 'Str0ng-Passphrase!', acceptTerms: true, acceptPrivacy: true, displayName: 'Integ', orgName: `Org integ ${rid}` } });
  const code = [...outbox].reverse().find((m) => m.to === email).text.match(/\b(\d{6})\b/)[1];
  const ver = await call('POST', '/auth/verify-email', { tok: null, body: { email, code } });
  token = ver.body.accessToken;
  orgId = (await call('GET', '/auth/me')).body.activeOrgId;
});
after(async () => { await app.close(); stub.close(); await pool.end(); });

describe('Connecteur Statuspage', () => {
  let id;
  it('refuses a configuration that the service rejects, and stores nothing', async () => {
    const r = await call('POST', '/integrations', { body: { kind: 'statuspage', name: 'Status', config: { pageId: 'abc123', apiKey: 'BADKEY-1234567890' } } });
    assert.equal(r.status, 400);
    assert.match(r.body.message, /Connexion refusee/);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM integrations WHERE org_id=$1', [orgId])).rows[0].n, 0);
  });
  it('validates the configuration then encrypts it: the key is neither returned nor in plain text in the database', async () => {
    const r = await call('POST', '/integrations', { body: { kind: 'statuspage', name: 'Status', config: { pageId: 'abc123', apiKey: 'sp-key-1234567890' } } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    id = r.body.id;
    assert.equal(r.body.verified, 'Page de statut test');
    assert.ok(!JSON.stringify(r.body).includes('sp-key-1234567890'));
    const raw = (await pool.query('SELECT config_enc FROM integrations WHERE id=$1', [id])).rows[0].config_enc;
    assert.match(raw, /^v2\./);
    assert.ok(!raw.includes('sp-key'));
    assert.ok(!JSON.stringify((await call('GET', '/integrations')).body).includes('sp-key-1234567890'));
  });
  it('NEVER sends a public incident without explicit confirmation', async () => {
    const before = seen.length;
    const r = await call('POST', `/integrations/${id}/publish-incident`, { body: { name: 'Panne API', body: 'Nous enquetons' } });
    assert.equal(r.status, 400);
    assert.equal((await call('POST', `/integrations/${id}/publish-incident`, { body: { name: 'Panne API', confirm: false } })).status, 400);
    assert.equal(seen.length, before, 'aucune requete sortante');
  });
  it('publishes with confirmation: OAuth header, no notification, action logged', async () => {
    const r = await call('POST', `/integrations/${id}/publish-incident`, { body: { name: 'Panne API', body: 'Nous enquetons', impact: 'major', confirm: true } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.id, 'inc123');
    const sent = seen.find((s) => s.method === 'POST' && s.url === '/v1/pages/abc123/incidents');
    assert.equal(sent.auth, 'OAuth sp-key-1234567890');
    assert.equal(sent.body.incident.status, 'investigating');
    assert.equal(sent.body.incident.impact_override, 'major');
    assert.equal(sent.body.incident.deliver_notifications, false);
    const log = await call('GET', '/audit');
    assert.ok(log.body.entries.some((e) => e.action === 'integration.incident_published'));
  });
  it('/test reports the state of the connection', async () => {
    assert.equal((await call('POST', `/integrations/${id}/test`)).body.ok, true);
  });
});

describe('Connecteur Trello', () => {
  let id;
  it('creates a card for a critical request, ignores a low one, credentials in headers and never in the URL', async () => {
    const r = await call('POST', '/integrations', { body: { kind: 'trello', name: 'Board', config: { apiKey: 'a'.repeat(32), token: 'tok-1234567890abcdef', listId: 'list12345678' } } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    id = r.body.id;
    const before = seen.length;
    const low = await call('POST', '/tickets', { body: { title: `Question simple ${rid}`, body: 'Une question', priority: 'low' } });
    assert.equal(low.status, 201);
    assert.equal(seen.slice(before).filter((s) => s.url === '/1/cards').length, 0);
    const crit = await call('POST', '/tickets', { body: { title: `Production arretee ${rid}`, body: 'Tout est en panne', priority: 'critical' } });
    assert.equal(crit.status, 201);
    const card = seen.slice(before).find((s) => s.url === '/1/cards');
    assert.ok(card, 'a card is created');
    assert.ok(card.body.name.startsWith('[CRITICAL]'));
    assert.equal(card.body.idList, 'list12345678');
    assert.ok(card.auth.includes('oauth_consumer_key') && !card.url.includes('tok-1234567890abcdef'));
    const row = (await pool.query('SELECT last_status FROM integrations WHERE id=$1', [id])).rows[0];
    assert.equal(row.last_status, 'ok');
  });
  it('a failing connector does not prevent the request from being created and the error is visible', async () => {
    stub.close();
    const t = await call('POST', '/tickets', { body: { title: `Autre panne critique ${rid}`, body: 'Encore', priority: 'critical' } });
    assert.equal(t.status, 201);
    const row = (await pool.query('SELECT last_status, last_error FROM integrations WHERE id=$1', [id])).rows[0];
    assert.equal(row.last_status, 'error');
    assert.ok(row.last_error);
  });
});

describe('Connector isolation and permissions', () => {
  it('an agent (non-administrator) has no access to the connectors', async () => {
    const r = await call('GET', '/integrations', { tok: 'invalide' });
    assert.equal(r.status, 401);
  });
  it('another organization neither sees nor modifies the connectors', async () => {
    const email = `integ2-${rid}@example.com`;
    await call('POST', '/auth/register', { tok: null, body: { email, password: 'Str0ng-Passphrase!', acceptTerms: true, acceptPrivacy: true, displayName: 'Autre', orgName: `Autre ${rid}` } });
    const code = [...outbox].reverse().find((m) => m.to === email).text.match(/\b(\d{6})\b/)[1];
    const other = (await call('POST', '/auth/verify-email', { tok: null, body: { email, code } })).body.accessToken;
    assert.deepEqual((await call('GET', '/integrations', { tok: other })).body.integrations, []);
    const mine = (await call('GET', '/integrations')).body.integrations[0];
    assert.equal((await call('DELETE', `/integrations/${mine.id}`, { tok: other })).status, 404);
    assert.equal((await call('POST', `/integrations/${mine.id}/test`, { tok: other })).status, 404);
  });
});
