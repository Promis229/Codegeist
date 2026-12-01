import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createCipheriv, randomBytes } from 'node:crypto';
process.env.NODE_ENV = 'test';
process.env.DEMO_LOGIN = 'false';
const { buildApp } = await import('../src/app.js');
const { migrate } = await import('../src/db/migrate.js');
const { pool, tx } = await import('../src/db/pool.js');
const { outbox } = await import('../src/lib/mailer.js');
const { audit, auditAnchor, attestAnchor } = await import('../src/lib/audit.js');
const crypto = await import('../src/lib/crypto.js');
const ssrf = await import('../src/lib/ssrf.js');
const { PgRateStore } = await import('../src/lib/ratelimit-store.js');
const { deliverDue } = await import('../src/modules/webhooks.js');

let app;
const rid = Math.random().toString(36).slice(2, 8);
const call = async (method, url, { token, body } = {}) => {
  const res = await app.inject({ method, url: `/api/v1${url}`, payload: body, headers: token ? { authorization: `Bearer ${token}` } : {} });
  let json; try { json = res.json(); } catch { json = res.body; }
  return { status: res.statusCode, body: json };
};
const lastCode = (email) => [...outbox].reverse().find((m) => m.to === email)?.text.match(/\b(\d{6})\b/)?.[1];
async function newAccount(tag) {
  const email = `${tag}-${rid}@example.com`;
  const reg = await call('POST', '/auth/register', { body: { email, password: 'Str0ng-Passphrase!', acceptTerms: true, acceptPrivacy: true, displayName: tag, orgName: `Org ${tag} ${rid}` } });
  assert.equal(reg.status, 201);
  const ver = await call('POST', '/auth/verify-email', { body: { email, code: lastCode(email) } });
  assert.equal(ver.status, 200);
  return { token: ver.body.accessToken, orgId: (await call('GET', '/auth/me', { token: ver.body.accessToken })).body.activeOrgId };
}

before(async () => { await migrate(() => {}); app = await buildApp({ logger: false }); await app.ready(); });
after(async () => { await app.close(); await pool.end(); });

describe('Chiffrement au repos : trousseau, contexte, rotation', () => {
  it('chiffre en v2 avec identifiant de cle et relit', () => {
    const blob = crypto.encrypt('secret-totp', 'totp');
    assert.match(blob, /^v2\.[0-9a-f]{8}\./);
    assert.equal(crypto.decrypt(blob, 'totp'), 'secret-totp');
    assert.equal(crypto.needsRotation(blob), false);
  });
  it('un blob copie dans une autre colonne (autre contexte) est rejete', () => {
    const blob = crypto.encrypt('whsec_x', 'webhook');
    assert.throws(() => crypto.decrypt(blob, 'totp'));
    assert.throws(() => crypto.decrypt(blob)); // contexte par defaut
  });
  it('detecte toute alteration du blob', () => {
    const parts = crypto.encrypt('valeur', 'pii').split('.');
    const ct = Buffer.from(parts[4], 'base64url'); ct[0] ^= 1; parts[4] = ct.toString('base64url');
    assert.throws(() => crypto.decrypt(parts.join('.'), 'pii'));
    const swapKid = crypto.encrypt('valeur', 'pii').split('.'); swapKid[1] = '00000000';
    assert.throws(() => crypto.decrypt(swapKid.join('.'), 'pii'), /cle de chiffrement inconnue/);
  });
  it('lit encore les anciens blobs v1 et demande leur rotation', async () => {
    // Fabrique un blob au format historique (cle brute, sans contexte).
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', (await import('../src/config/env.js')).env.encryptionKey, iv);
    const ct = Buffer.concat([c.update('ancien', 'utf8'), c.final()]);
    const v1 = ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), ct.toString('base64url')].join('.');
    assert.equal(crypto.decrypt(v1, 'totp'), 'ancien');
    assert.equal(crypto.needsRotation(v1), true);
  });
  it('rotation : une nouvelle cle principale lit les donnees de l\'ancienne, et sans elle les donnees sont illisibles', () => {
    const oldKey = randomBytes(32).toString('hex');
    const newKey = randomBytes(32).toString('hex');
    const run = (envExtra, code) => execFileSync(process.execPath, ['--input-type=module', '-e', code], {
      env: { ...process.env, NODE_ENV: 'test', ...envExtra }, cwd: new URL('..', import.meta.url), encoding: 'utf8',
    }).trim();
    const blob = run({ ENCRYPTION_KEY: oldKey }, `const c = await import('./src/lib/crypto.js'); console.log(c.encrypt('donnee', 'pii'));`);
    const rotated = run({ ENCRYPTION_KEY: newKey, ENCRYPTION_KEYS_PREVIOUS: oldKey },
      `const c = await import('./src/lib/crypto.js'); const b = ${JSON.stringify(blob)}; console.log(JSON.stringify({ plain: c.decrypt(b, 'pii'), rot: c.needsRotation(b), re: c.needsRotation(c.encrypt(c.decrypt(b, 'pii'), 'pii')) }));`);
    assert.deepEqual(JSON.parse(rotated), { plain: 'donnee', rot: true, re: false });
    assert.throws(() => run({ ENCRYPTION_KEY: newKey },
      `const c = await import('./src/lib/crypto.js'); c.decrypt(${JSON.stringify(blob)}, 'pii');`), /Command failed/);
  });
});

describe('Script de rotation des secrets stockes', () => {
  it('re-chiffre les anciennes valeurs (v1) sous la cle courante, sans perdre aucune donnee, et est idempotent', async () => {
    const { rotateEncryptedColumns } = await import('../src/lib/rotate.js');
    const { orgId } = await newAccount('rot');
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', (await import('../src/config/env.js')).env.encryptionKey, iv);
    const ct = Buffer.concat([c.update('valeur-historique', 'utf8'), c.final()]);
    const v1 = ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), ct.toString('base64url')].join('.');
    await pool.query(`INSERT INTO pii_vault(org_id, token, kind, value_enc) VALUES ($1,$2,'email',$3)`, [orgId, `<EMAIL_rot${rid}>`, v1]);
    const dry = await rotateEncryptedColumns({ apply: false });
    assert.ok(dry.remaining >= 1);
    assert.equal((await pool.query('SELECT value_enc FROM pii_vault WHERE org_id=$1', [orgId])).rows[0].value_enc, v1, 'la simulation ne modifie rien');
    const done = await rotateEncryptedColumns({ apply: true });
    assert.equal(done.remaining, 0);
    const after = (await pool.query('SELECT value_enc FROM pii_vault WHERE org_id=$1', [orgId])).rows[0].value_enc;
    assert.match(after, /^v2\./);
    assert.equal(crypto.decrypt(after, 'pii'), 'valeur-historique');
    assert.equal((await rotateEncryptedColumns({ apply: true })).remaining, 0);
  });
});

describe('Garde SSRF', () => {
  it('classe correctement les adresses internes et publiques', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1',
      '::1', '::', 'fe80::1', 'fc00::1', 'fd12::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:a9fe:a9fe', '64:ff9b::7f00:1', 'pas-une-ip']) {
      assert.equal(ssrf.isPrivateIp(ip), true, ip);
    }
    for (const ip of ['8.8.8.8', '1.1.1.1', '172.15.0.1', '172.32.0.1', '93.184.216.34', '2606:4700:4700::1111']) assert.equal(ssrf.isPrivateIp(ip), false, ip);
  });
  it('refuse les URLs dangereuses a l\'enregistrement', async () => {
    for (const u of ['http://169.254.169.254/latest/meta-data', 'http://127.0.0.1:5432', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://2130706433/',
      'http://0x7f.1/', 'file:///etc/passwd', 'ftp://example.com', 'http://user:pw@example.com/', 'http://localhost/']) {
      await assert.rejects(ssrf.assertPublicUrl(u), undefined, u);
    }
  });
  it('anti DNS-rebinding : le controle se refait a la connexion, sur l\'adresse reellement utilisee', async () => {
    await assert.rejects(new Promise((resolve, reject) => ssrf.safeLookup('localhost', {}, (e, a) => (e ? reject(e) : resolve(a)))), { code: 'ESSRF' });
    await assert.rejects(new Promise((resolve, reject) => ssrf.safeLookup('localhost', { all: true }, (e, a) => (e ? reject(e) : resolve(a)))), { code: 'ESSRF' });
  });
  it('safePost n\'atteint jamais une cible interne', async () => {
    await assert.rejects(ssrf.safePost('http://127.0.0.1:9/x', { body: '{}' }));
  });
});

describe('Journal d\'audit : ajout seul + ancrage externe', () => {
  let orgId;
  before(async () => {
    orgId = (await newAccount('audit')).orgId;
    for (let i = 0; i < 4; i++) await audit(orgId, null, 'test.event', 'x', String(i), { i });
  });
  it('la base refuse UPDATE, DELETE et TRUNCATE sur audit_log', async () => {
    await assert.rejects(pool.query(`UPDATE audit_log SET actor='x' WHERE org_id=$1`, [orgId]), /ajout seul/);
    await assert.rejects(pool.query(`DELETE FROM audit_log WHERE org_id=$1`, [orgId]), /ajout seul/);
    await assert.rejects(pool.query('TRUNCATE audit_log'), /ajout seul/);
  });
  it('un ancrage reste coherent quand l\'historique grandit', async () => {
    const anchor = await auditAnchor(orgId);
    assert.ok(anchor.count >= 4);
    await audit(orgId, null, 'test.after', 'x', 'z', {});
    const r = await attestAnchor(orgId, anchor);
    assert.deepEqual({ c: r.consistent, v: r.chainValid }, { c: true, v: true });
  });
  it('detecte une reecriture d\'historique MEME avec une chaine recalculee proprement', async () => {
    const anchor = await auditAnchor(orgId);
    // Attaquant avec acces SUPERUTILISATEUR a la base : desactive le declencheur, modifie une ligne ancree, recalcule toute la chaine.
    await tx(async (db) => {
      await db.query('ALTER TABLE audit_log DISABLE TRIGGER audit_log_append_only');
      const rows = await db.many('SELECT * FROM audit_log WHERE org_id=$1 ORDER BY id', [orgId]);
      let prev = null;
      for (const r of rows) {
        const data = r.action === 'test.event' && r.entity_id === '1' ? { i: 'REECRIT' } : r.data;
        const record = { orgId: r.org_id, actor: r.actor, action: r.action, entity: r.entity, entityId: r.entity_id, data, createdAt: r.created_at.toISOString() };
        const hash = crypto.chainHash(prev, record);
        await db.query('UPDATE audit_log SET data=$2, prev_hash=$3, hash=$4 WHERE id=$1', [r.id, JSON.stringify(data), prev, hash]);
        prev = hash;
      }
      await db.query('ALTER TABLE audit_log ENABLE TRIGGER audit_log_append_only');
    });
    const r = await attestAnchor(orgId, anchor);
    assert.equal(r.chainValid, true, 'la chaine recalculee est interne-coherente...');
    assert.equal(r.consistent, false, '...mais l\'ancrage externe revele la reecriture');
  });
  it('POST /forge/audit/attest enregistre l\'incident dans le journal', async () => {
    const s = await newAccount('attest');
    const a = (await call('GET', '/forge/audit/anchor', { token: s.token })).body;
    assert.ok(a.count >= 0);
    const bad = await call('POST', '/forge/audit/attest', { token: s.token, body: { count: a.count || 1, head: 'f'.repeat(64) } });
    assert.equal(bad.status, 200);
    assert.equal(bad.body.consistent, false);
    const log = await call('GET', '/audit', { token: s.token });
    assert.ok(log.body.entries.some((e) => e.action === 'audit.anchor_mismatch'));
    assert.equal((await call('POST', '/forge/audit/attest', { token: s.token, body: { count: -1, head: 'zz' } })).status, 400);
  });
});

describe('Integration Atlassian : integrite et usage Confluence', () => {
  it('/forge/audit/status renvoie la verification en direct et le dernier controle d\'ancrage', async () => {
    const s = await newAccount('status');
    const a = (await call('GET', '/forge/audit/anchor', { token: s.token })).body;
    await call('POST', '/forge/audit/attest', { token: s.token, body: { count: a.count, head: a.head } });
    const st = await call('GET', '/forge/audit/status', { token: s.token });
    assert.equal(st.status, 200);
    assert.equal(st.body.chainValid, true);
    assert.equal(st.body.lastAnchorCheck.consistent, true);
    assert.match(st.body.encryption.keyId, /^[0-9a-f]{8}$/);
    assert.equal(JSON.stringify(st.body).includes('secret'), false);
  });
  it('/forge/kb/usage compte les demandes qui ont utilise la page Confluence, sans fuite entre organisations', async () => {
    const A = await newAccount('usea'); const B = await newAccount('useb');
    const art = (await call('POST', '/kb', { token: A.token, body: { title: `Page Confluence ${rid}`, body: 'Reinitialiser le mot de passe depuis les parametres.', source: 'confluence', sourceId: `cf-${rid}` } })).body;
    for (let i = 0; i < 2; i++) {
      const t = (await call('POST', '/tickets', { token: A.token, body: { title: `Mot de passe perdu ${i} ${rid}`, body: 'Je ne peux plus me connecter' } })).body;
      await pool.query(`INSERT INTO ticket_kb_links(ticket_id, article_id, relation) VALUES ($1,$2,'cited')`, [t.id, art.id]);
    }
    const r = await call('GET', `/forge/kb/usage?sourceId=cf-${rid}`, { token: A.token });
    assert.equal(r.body.tracked, true);
    assert.equal(r.body.usedInTickets, 2);
    assert.equal(r.body.usedLast30Days, 2);
    assert.equal((await call('GET', `/forge/kb/usage?sourceId=cf-${rid}`, { token: B.token })).body.tracked, false); // l'autre organisation ne voit rien
    assert.equal((await call('GET', '/forge/kb/usage', { token: A.token })).status, 400);
  });
});

describe('Limiteur de debit partage entre instances', () => {
  it('deux instances (deux magasins) partagent le meme compteur dans PostgreSQL', async () => {
    const opts = { distributed: true, routeInfo: { method: 'POST', url: `/t-${rid}` } };
    const a = new PgRateStore().child(opts);
    const b = new PgRateStore().child(opts);
    const incr = (s) => new Promise((resolve) => s.incr('1.2.3.4', (e, r) => resolve(r), 60_000, 5));
    assert.equal((await incr(a)).current, 1);
    assert.equal((await incr(b)).current, 2); // l'autre instance voit le premier essai
    assert.equal((await incr(a)).current, 3);
  });
  it('la fenetre expire et le compteur repart de 1', async () => {
    const s = new PgRateStore().child({ distributed: true, routeInfo: { method: 'GET', url: `/w-${rid}` } });
    const incr = () => new Promise((resolve) => s.incr('9.9.9.9', (e, r) => resolve(r), 120, 5));
    assert.equal((await incr()).current, 1);
    assert.equal((await incr()).current, 2);
    await new Promise((r) => setTimeout(r, 160));
    assert.equal((await incr()).current, 1);
  });
  it('les routes non marquees restent en memoire (aucun aller-retour base)', async () => {
    const s = new PgRateStore().child({ routeInfo: { method: 'GET', url: `/m-${rid}` } });
    const before = (await pool.query('SELECT count(*)::int AS n FROM rate_limits')).rows[0].n;
    await new Promise((resolve) => s.incr('5.5.5.5', (e, r) => resolve(r), 60_000, 5));
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM rate_limits')).rows[0].n, before);
  });
});

describe('Webhooks : une livraison n\'est prise que par un seul worker', () => {
  it('deux workers simultanes ne traitent pas la meme livraison deux fois', async () => {
    await pool.query('DELETE FROM webhook_deliveries'); // base de TEST uniquement : evite les livraisons laissees par d'autres tests
    const { orgId } = await newAccount('hook');
    const w = (await pool.query(`INSERT INTO webhooks(org_id, url, secret_enc, events) VALUES ($1,'https://hote-inexistant.invalid/h',$2,'{*}') RETURNING id`, [orgId, crypto.encrypt('whsec_t', 'webhook')])).rows[0];
    await pool.query(`INSERT INTO webhook_deliveries(webhook_id, event, payload) VALUES ($1,'t','{}')`, [w.id]);
    const [x, y] = await Promise.all([deliverDue(10, { warn() {} }), deliverDue(10, { warn() {} })]);
    assert.equal(x + y, 1);
    const d = (await pool.query('SELECT attempts, next_attempt_at > now() AS later FROM webhook_deliveries WHERE webhook_id=$1', [w.id])).rows[0];
    assert.equal(d.attempts, 1);
    assert.equal(d.later, true);
  });
});

describe('Isolation entre organisations (aucune fuite inter-tenant)', () => {
  let A; let B; const marker = `ZQXMARK${rid}`;
  const ids = {};
  before(async () => {
    A = await newAccount('tenanta');
    B = await newAccount('tenantb');
    const t = await call('POST', '/tickets', { token: A.token, body: { title: `Panne ${marker}`, body: `Corps ${marker}`, customerEmail: `cust-${rid}@client-a.example`, customerName: `Client ${marker}` } });
    assert.equal(t.status, 201, JSON.stringify(t.body));
    ids.ticket = t.body.id;
    ids.customer = t.body.customer_id;
    const k = await call('POST', '/kb', { token: A.token, body: { title: `Article ${marker}`, body: `Contenu ${marker}` } });
    assert.equal(k.status, 201);
    ids.kb = k.body.id;
  });
  const routes = () => app.printRoutes({ commonPrefix: false }).split('\n')
    .map((l) => l.match(/(\/api\/v1\S*) \(([^)]*)\)/)).filter(Boolean)
    .map((m) => ({ url: m[1].replace('/api/v1', ''), methods: m[2].split(', ') }));

  it('l\'organisation B ne voit AUCUNE donnee de A sur toute route GET sans parametre', async () => {
    const getRoutes = routes().filter((r) => r.methods.includes('GET') && !r.url.includes(':') && !r.url.startsWith('/auth') && !r.url.startsWith('/docs'));
    assert.ok(getRoutes.length > 20, `routes GET trouvees : ${getRoutes.length}`);
    for (const r of getRoutes) {
      const res = await call('GET', r.url, { token: B.token });
      const text = JSON.stringify(res.body);
      assert.ok(!text.includes(marker), `${r.url} fuit des donnees de A`);
      assert.ok(!text.includes(A.orgId), `${r.url} fuit l'identifiant de l'organisation A`);
      assert.ok(!text.includes(ids.ticket) && !text.includes(ids.kb), `${r.url} fuit un identifiant de A`);
    }
  });
  it('l\'acces direct par identifiant a une ressource de A est refuse a B', async () => {
    assert.equal((await call('GET', `/tickets/${ids.ticket}`, { token: B.token })).status, 404);
    assert.equal((await call('GET', `/kb/${ids.kb}`, { token: B.token })).status, 404);
    assert.equal((await call('PATCH', `/tickets/${ids.ticket}`, { token: B.token, body: { status: 'closed' } })).status, 404);
    assert.equal((await call('DELETE', `/tickets/${ids.ticket}`, { token: B.token })).status, 404);
    assert.equal((await call('DELETE', `/kb/${ids.kb}`, { token: B.token })).status, 404);
    assert.equal((await call('POST', `/tickets/${ids.ticket}/comments`, { token: B.token, body: { body: 'intrus' } })).status, 404);
    assert.equal((await call('GET', `/tickets/${ids.ticket}`, { token: A.token })).status, 200); // A, lui, y accede
  });
  it('un jeton d\'API de B ne peut pas lire A', async () => {
    const k = await call('POST', '/api-keys', { token: B.token, body: { name: 'iso', scopes: ['read'] } });
    if (k.status === 404) return; // route absente : rien a verifier
    assert.equal(k.status, 201, JSON.stringify(k.body));
    const res = await call('GET', '/tickets', { token: k.body.key });
    assert.ok(!JSON.stringify(res.body).includes(marker));
  });
});
