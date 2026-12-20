import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
process.env.NODE_ENV = 'test';
process.env.DEMO_LOGIN = 'false';
process.env.RLS_ENFORCE = 'true';
const { buildApp } = await import('../src/app.js');
const { migrate } = await import('../src/db/migrate.js');
const { pool, query, tx } = await import('../src/db/pool.js');
const { tenantStore } = await import('../src/db/tenant.js');
const { outbox } = await import('../src/lib/mailer.js');

let app;
const rid = Math.random().toString(36).slice(2, 8);
const call = async (method, url, { token, body } = {}) => {
  const res = await app.inject({ method, url: `/api/v1${url}`, payload: body, headers: token ? { authorization: `Bearer ${token}` } : {} });
  let json; try { json = res.json(); } catch { json = res.body; }
  return { status: res.statusCode, body: json };
};
async function account(tag) {
  const email = `${tag}-${rid}@example.com`;
  await call('POST', '/auth/register', { body: { email, password: 'Str0ng-Passphrase!', acceptTerms: true, acceptPrivacy: true, displayName: tag, orgName: `Org ${tag} ${rid}` } });
  const code = [...outbox].reverse().find((m) => m.to === email).text.match(/\b(\d{6})\b/)[1];
  const token = (await call('POST', '/auth/verify-email', { body: { email, code } })).body.accessToken;
  return { token, orgId: (await call('GET', '/auth/me', { token })).body.activeOrgId };
}
const asTenant = (orgId, fn) => tenantStore.run({ orgId }, fn);

let A; let B;
before(async () => {
  await migrate(() => {});
  app = await buildApp({ logger: false });
  await app.ready();
  A = await account('rlsa'); B = await account('rlsb');
  for (const [who, n] of [[A, 2], [B, 3]]) {
    for (let i = 0; i < n; i++) {
      const t = await call('POST', '/tickets', { token: who.token, body: { title: `Ticket RLS ${i} ${rid}`, body: 'contenu' } });
      assert.equal(t.status, 201, JSON.stringify(t.body));
      await call('POST', `/tickets/${t.body.id}/comments`, { token: who.token, body: { body: `commentaire ${i}` } });
    }
  }
});
after(async () => { await app.close(); await pool.end(); });

describe('Row-level security PostgreSQL', () => {
  it('every table carrying org_id is protected by a policy (guard against forgetting it on a future table)', async () => {
    const exempt = ['orgs', 'memberships', 'api_keys', 'audit_log', 'schema_migrations', 'rate_limits'];
    const { rows } = await pool.query(
      `SELECT c.table_name, cl.relrowsecurity AS rls,
              EXISTS (SELECT 1 FROM pg_policies p WHERE p.tablename = c.table_name AND p.policyname = 'tenant_isolation') AS policy
         FROM information_schema.columns c
         JOIN pg_class cl ON cl.relname = c.table_name AND cl.relnamespace = 'public'::regnamespace
        WHERE c.table_schema = 'public' AND c.column_name = 'org_id' AND c.data_type = 'uuid' AND c.table_name <> ALL($1)`, [exempt]);
    assert.ok(rows.length >= 10, `tables protegees : ${rows.length}`);
    const bad = rows.filter((r) => !r.rls || !r.policy).map((r) => r.table_name);
    assert.deepEqual(bad, [], `tables without RLS: ${bad.join(', ')}`);
  });

  it('a query that FORGETS the organization filter only sees its own organization', async () => {
    const all = (await pool.query('SELECT count(*)::int AS n FROM tickets WHERE title LIKE $1', [`%${rid}`])).rows[0].n;
    assert.equal(all, 5, 'outside any context (owner): everything is visible');
    const seenByA = await asTenant(A.orgId, async () => (await query('SELECT count(*)::int AS n FROM tickets WHERE title LIKE $1', [`%${rid}`])).rows[0].n);
    const seenByB = await asTenant(B.orgId, async () => (await query('SELECT count(*)::int AS n FROM tickets WHERE title LIKE $1', [`%${rid}`])).rows[0].n);
    assert.equal(seenByA, 2);
    assert.equal(seenByB, 3);
  });

  it('child tables (comments, events) follow the parent row', async () => {
    const own = await asTenant(A.orgId, async () => (await query(`SELECT count(*)::int AS n FROM ticket_comments c JOIN tickets t ON t.id=c.ticket_id WHERE t.title LIKE $1`, [`%${rid}`])).rows[0].n);
    assert.equal(own, 2);
    const raw = await asTenant(A.orgId, async () => (await query(`SELECT count(*)::int AS n FROM ticket_comments WHERE body LIKE 'commentaire %'`)).rows[0].n);
    assert.ok(raw >= 2);
    const leak = await asTenant(A.orgId, async () => (await query(
      `SELECT count(*)::int AS n FROM ticket_comments WHERE ticket_id IN (SELECT id FROM tickets WHERE org_id = $1)`, [B.orgId])).rows[0].n);
    assert.equal(leak, 0);
  });

  it('writing, updating or deleting in another organization is refused by the database', async () => {
    const upd = await asTenant(A.orgId, () => query(`UPDATE tickets SET title='pirate' WHERE org_id=$1`, [B.orgId]));
    assert.equal(upd.rowCount, 0);
    const del = await asTenant(A.orgId, () => query(`DELETE FROM tickets WHERE org_id=$1`, [B.orgId]));
    assert.equal(del.rowCount, 0);
    await assert.rejects(
      asTenant(A.orgId, () => query(`INSERT INTO kb_articles(org_id, title, body) VALUES ($1,'intrus','x')`, [B.orgId])),
      /row-level security/,
    );
    assert.equal((await pool.query(`SELECT count(*)::int AS n FROM tickets WHERE org_id=$1 AND title='pirate'`, [B.orgId])).rows[0].n, 0);
  });

  it('transactions (tx) also run under the restricted role', async () => {
    const who = await asTenant(A.orgId, () => tx(async (db) => (await db.one('SELECT current_user AS u, current_setting(\'app.org_id\') AS org'))));
    assert.equal(who.u, 'kairos_app');
    assert.equal(who.org, A.orgId);
  });

  it('without a known organization, no restricted role or implicit access: the anonymous query sees nothing more', async () => {
    const r = await call('GET', '/tickets');
    assert.equal(r.status, 401);
  });

  it('the whole application works under RLS: read, write and isolation through the API', async () => {
    const list = await call('GET', '/tickets', { token: A.token });
    assert.equal(list.status, 200);
    assert.equal(list.body.tickets.filter((t) => t.title.endsWith(rid)).length, 2);
    const foreign = (await call('GET', '/tickets', { token: B.token })).body.tickets.find((t) => t.title.endsWith(rid));
    assert.equal((await call('GET', `/tickets/${foreign.id}`, { token: A.token })).status, 404);
  });
});
