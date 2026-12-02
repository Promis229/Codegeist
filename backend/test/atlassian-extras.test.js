import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
process.env.NODE_ENV = 'test';
process.env.DEMO_LOGIN = 'false';
const { buildApp } = await import('../src/app.js');
const { migrate } = await import('../src/db/migrate.js');
const { pool } = await import('../src/db/pool.js');
const { outbox } = await import('../src/lib/mailer.js');
const { findLoomLinks } = await import('../src/lib/loom.js');

// Faux oEmbed Loom : enregistre les requetes recues.
const asked = [];
const stub = http.createServer((req, res) => {
  asked.push(req.url);
  res.setHeader('Content-Type', 'application/json');
  if (req.url.includes('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')) return res.end(JSON.stringify({ title: 'Erreur au paiement', thumbnail_url: 'https://cdn.loom.com/t.jpg', duration: 42.4 }));
  if (req.url.includes('cccccccccccccccccccccccccccccccc')) return res.end(JSON.stringify({ title: 'x', thumbnail_url: 'http://evil.example/t.jpg' }));
  res.statusCode = 404; res.end('{}');
});
await new Promise((r) => stub.listen(0, '127.0.0.1', r));
process.env.LOOM_OEMBED_BASE = `http://127.0.0.1:${stub.address().port}`;

let app; let token; let orgId;
const rid = Math.random().toString(36).slice(2, 8);
const call = async (method, url, { tok = token, body } = {}) => {
  const res = await app.inject({ method, url: `/api/v1${url}`, payload: body, headers: tok ? { authorization: `Bearer ${tok}` } : {} });
  let json; try { json = res.json(); } catch { json = res.body; }
  return { status: res.statusCode, body: json };
};
before(async () => {
  await migrate(() => {});
  app = await buildApp({ logger: false }); await app.ready();
  const email = `extras-${rid}@example.com`;
  await call('POST', '/auth/register', { tok: null, body: { email, password: 'Str0ng-Passphrase!', acceptTerms: true, acceptPrivacy: true, displayName: 'Extras', orgName: `Org extras ${rid}` } });
  const code = [...outbox].reverse().find((m) => m.to === email).text.match(/\b(\d{6})\b/)[1];
  token = (await call('POST', '/auth/verify-email', { tok: null, body: { email, code } })).body.accessToken;
  orgId = (await call('GET', '/auth/me')).body.activeOrgId;
});
after(async () => { await app.close(); stub.close(); await pool.end(); });

describe('Loom', () => {
  it('ne detecte que de vrais liens de partage Loom, sans doublon, plafonnes', () => {
    const id = 'a'.repeat(32);
    const links = findLoomLinks(`Voir https://www.loom.com/share/${id} et https://loom.com/share/${id.toUpperCase()} puis https://evil.com/loom.com/share/${id} et http://loom.com/share/${id} et https://www.loom.com/share/court`);
    assert.deepEqual(links, [`https://www.loom.com/share/${id}`]);
    assert.equal(findLoomLinks(Array.from({ length: 9 }, (_, i) => `https://www.loom.com/share/${String(i).repeat(32)}`).join(' ')).length, 5);
  });
  it('le triage Forge enrichit la video (titre, vignette HTTPS, duree) et n\'appelle que l\'hote Loom fixe', async () => {
    const r = await call('POST', '/forge/triage', { body: { summary: 'Erreur au paiement', description: 'Regardez https://www.loom.com/share/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa et http://169.254.169.254/ aussi' } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(r.body.videos, [{ url: `https://www.loom.com/share/${'a'.repeat(32)}`, title: 'Erreur au paiement', thumbnail: 'https://cdn.loom.com/t.jpg', durationSec: 42 }]);
    assert.ok(asked.every((u) => u.startsWith('/v1/oembed?url=https%3A%2F%2Fwww.loom.com%2Fshare%2F')), 'seules des URLs Loom canoniques sont interrogees');
  });
  it('une vignette non HTTPS est ecartee, un Loom injoignable ne casse pas le triage', async () => {
    const r = await call('POST', '/forge/videos', { body: { text: 'https://www.loom.com/share/cccccccccccccccccccccccccccccccc https://www.loom.com/share/dddddddddddddddddddddddddddddddd' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.videos[0].thumbnail, null);
    assert.equal(r.body.videos[1].title, null);
  });
});

describe('Compass : insights par composant', () => {
  it('compte les demandes et deploiements du composant, insensible a la casse, sans fuite entre organisations', async () => {
    for (const [title, prio] of [['Paiement refuse', 'high'], ['Page blanche au paiement', 'critical']]) {
      assert.equal((await call('POST', '/tickets', { body: { title: `${title} ${rid}`, body: 'details', priority: prio, component: 'Checkout' } })).status, 201);
    }
    await call('POST', '/deploys', { body: { name: 'checkout-svc', version: '9.1.0', component: 'checkout' } });
    const r = await call('GET', '/forge/component/insights?name=CHECKOUT');
    assert.equal(r.status, 200);
    assert.equal(r.body.tickets.open, 2);
    assert.equal(r.body.tickets.last7d, 2);
    assert.equal(r.body.topOpen[0].priority, 'critical');
    assert.equal(r.body.recentDeploys[0].version, '9.1.0');
    assert.equal((await call('GET', '/forge/component/insights')).status, 400);
    const email = `extras2-${rid}@example.com`;
    await call('POST', '/auth/register', { tok: null, body: { email, password: 'Str0ng-Passphrase!', acceptTerms: true, acceptPrivacy: true, displayName: 'B', orgName: `B ${rid}` } });
    const code = [...outbox].reverse().find((m) => m.to === email).text.match(/\b(\d{6})\b/)[1];
    const other = (await call('POST', '/auth/verify-email', { tok: null, body: { email, code } })).body.accessToken;
    assert.equal((await call('GET', '/forge/component/insights?name=checkout', { tok: other })).body.tickets.open, 0);
  });
});

describe('Teamwork Graph : documents de synthese', () => {
  it('produit un document par composant actif et la liste des demandes critiques, sans donnee nominative', async () => {
    const r = await call('GET', '/forge/graph/documents');
    assert.equal(r.status, 200);
    const ids = r.body.documents.map((d) => d.id);
    assert.ok(ids.includes('kairos-handoff'));
    assert.ok(ids.includes('kairos-component-checkout'));
    const handoff = r.body.documents.find((d) => d.id === 'kairos-handoff');
    assert.match(handoff.text, /\[critical\].*Page blanche au paiement/);
    const text = JSON.stringify(r.body);
    assert.ok(!/@/.test(text.replace(/@kairos/g, '')), 'aucune adresse e-mail dans les documents');
    for (const d of r.body.documents) assert.ok(d.id && d.title && d.text && d.updatedAt);
    const other = `x-${rid}@example.com`;
    await call('POST', '/auth/register', { tok: null, body: { email: other, password: 'Str0ng-Passphrase!', acceptTerms: true, acceptPrivacy: true, displayName: 'C', orgName: `C ${rid}` } });
    const code = [...outbox].reverse().find((m) => m.to === other).text.match(/\b(\d{6})\b/)[1];
    const tok2 = (await call('POST', '/auth/verify-email', { tok: null, body: { email: other, code } })).body.accessToken;
    const mine = (await call('GET', '/forge/graph/documents', { tok: tok2 })).body.documents;
    assert.deepEqual(mine.map((d) => d.id), ['kairos-handoff']);
    assert.match(mine[0].text, /No critical/);
  });
});
