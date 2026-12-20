import api, { invokeRemote, route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { graph } from '@forge/teamwork-graph';

/**
 * Forge functions: Rovo agent actions, event triggers and Confluence synchronisation.
 * They call the Kairos backend with the Forge Invocation Token (FIT) signed by Atlassian, like the panel and the console:
 * the backend reads the site (cloudId) from it and stores the data in the organization of THAT site. No shared key: each
 * installation is isolated, and a Rovo action can never read another site's data.
 */

async function kairos(path, { method = 'GET', body } = {}) {
  const res = await invokeRemote('kairos-backend', {
    path: `/api/v1${path}`,
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  if (!res.ok) throw new Error(`Kairos ${res.status} : ${json.message ?? text.slice(0, 200)}`);
  return json;
}

// ---------------------------------------------------------------- Actions Rovo
// The inputs are extracted by an LLM: they can be wrong. They are validated before use.
const str = (v, max = 4000) => (typeof v === 'string' ? v.slice(0, max) : '');
const int = (v, def, lo, hi) => { const n = Number.parseInt(v, 10); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def; };

export async function triageRequest(payload) {
  const summary = str(payload.summary, 300);
  if (summary.length < 3) return { error: 'Missing summary.' };
  return kairos('/forge/triage', { method: 'POST', body: { summary, description: str(payload.description, 20000) } });
}

export async function answer(payload) {
  const question = str(payload.question, 2000);
  if (question.length < 5) return { error: 'Question too short.' };
  const r = await kairos('/intel/answer', { method: 'POST', body: { question } });
  // Returned as is: the abstention (abstained) must stay visible to the agent.
  return r;
}

/**
 * Multilingual search with no embedding model to host: the Rovo agent's LLM (hosted by Atlassian) translates the
 * question; the backend searches with each version and merges the rankings.
 */
export async function findSimilar(payload) {
  const query = str(payload.query, 1000);
  if (query.length < 3) return { error: 'Question too short.' };
  const variants = str(payload.translations, 3000).split('|').map((s) => s.trim()).filter((s) => s.length >= 3 && s !== query).slice(0, 4);
  return kairos('/intel/semantic/search', { method: 'POST', body: { query, variants, scope: 'all', limit: 8 } });
}

export async function customersAtRisk(payload) {
  const r = await kairos('/intel/customers-at-risk');
  return { customers: r.customers.slice(0, int(payload.limit, 5, 1, 20)) };
}

export async function incidents() {
  return kairos('/intel/incidents/emerging');
}

export async function handoff(payload) {
  return kairos(`/intel/handoff?hours=${int(payload.hours, 8, 1, 48)}`);
}

export async function guardReply(payload) {
  const draft = str(payload.draft, 10000);
  if (!draft) return { error: 'Missing draft.' };
  return kairos('/intel/reply/guard', { method: 'POST', body: { body: draft } });
}

// ---------------------------------------------------------------- Evenements Jira
function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text ?? '';
  const inner = (node.content ?? []).map(adfToText).join(node.type === 'doc' ? '\n' : '');
  return ['paragraph', 'heading', 'listItem', 'codeBlock'].includes(node.type) ? `${inner}\n` : inner;
}

const PRIORITY = { highest: 'critical', critical: 'critical', blocker: 'critical', high: 'high', medium: 'medium', low: 'low', lowest: 'low' };

async function loadIssue(key) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${key}?fields=summary,description,priority,reporter,labels,components`);
  if (!res.ok) throw new Error(`Jira ${res.status}`);
  return res.json();
}

/** Synchronises Confluence at most once every `minutes`: a new request thus finds an up-to-date knowledge base. */
async function syncKnowledgeSoon(minutes = 10) {
  try {
    const last = await kvs.get('kb-synced-at');
    if (last && Date.now() - last < minutes * 60_000) return;
    await kvs.set('kb-synced-at', Date.now());
    await syncKnowledge();
  } catch (e) {
    console.error('[kairos] knowledge sync (on demand):', e?.message);
  }
}

export async function onIssueCreated(event) {
  const key = event.issue?.key;
  if (!key) return;
  await syncKnowledgeSoon();
  await anchorSoon();
  const issue = await loadIssue(key);
  const f = issue.fields;
  await kairos('/forge/issues', {
    method: 'POST',
    body: {
      issueKey: key,
      summary: str(f.summary, 300) || key,
      description: adfToText(f.description).slice(0, 20000),
      priority: PRIORITY[(f.priority?.name ?? '').toLowerCase()],
      component: f.components?.[0]?.name?.slice(0, 60),
      reporterEmail: f.reporter?.emailAddress,
      reporterName: f.reporter?.displayName?.slice(0, 100),
      labels: (f.labels ?? []).slice(0, 20),
    },
  });
}

const STATUS_BY_CATEGORY = { new: 'open', indeterminate: 'pending', done: 'resolved' };

/** The Jira status follows in Kairos: a request moved to "Done" becomes a resolution usable by the sourced answers. */
export async function onIssueUpdated(event) {
  const key = event.issue?.key;
  if (!key) return;
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${key}?fields=status`);
  if (!res.ok) throw new Error(`Jira ${res.status}`);
  const category = (await res.json()).fields?.status?.statusCategory?.key;
  const status = STATUS_BY_CATEGORY[category];
  if (!status) return;
  try {
    await kairos('/forge/status', { method: 'POST', body: { issueKey: key, status } });
  } catch (e) {
    if (!/Kairos 404/.test(String(e?.message))) throw e; // request not synchronised yet: the creation event takes care of it
  }
}

export async function onIssueCommented(event) {
  const key = event.issue?.key;
  const c = event.comment;
  if (!key || !c) return;
  const issue = await loadIssue(key);
  await kairos('/forge/comments', {
    method: 'POST',
    body: {
      issueKey: key,
      body: adfToText(c.body).slice(0, 10000) || '(vide)',
      fromCustomer: !!c.author?.accountId && c.author.accountId === issue.fields.reporter?.accountId,
      internal: c.jsdPublic === false,
    },
  });
}

// ---------------------------------------------------------------- External anchoring of the audit log
/**
 * Every hour: (1) checks that the previous anchor is still a prefix of the backend history, (2) stores
 * the current anchor in Forge storage (at Atlassian, outside our database). A rewrite of the history, even with a
 * properly recomputed hash chain, is detected here. On a mismatch, the reference anchor is KEPT (evidence).
 */
// Anchors taken before the organizations became per-site (version 4.2) belong to the old shared organization:
// they are not a prefix of this site's log. They carry no `scope`, so they are retired once and replaced.
const ANCHOR_SCOPE = 'site-org';

export async function anchorAudit() {
  let previous = await kvs.get('audit-anchor');
  const legacy = !!previous && previous.scope !== ANCHOR_SCOPE;
  if (legacy) { previous = null; await kvs.delete('audit-alert'); }
  if (previous) {
    const r = await kairos('/forge/audit/attest', { method: 'POST', body: { count: previous.count, head: previous.head } });
    if (!r.consistent || !r.chainValid) {
      await kvs.set('audit-alert', { at: new Date().toISOString(), anchored: previous, result: r });
      console.error('[kairos] INTEGRITY ALERT: the audit log no longer matches the external anchor', JSON.stringify(r));
      return;
    }
  }
  const current = await kairos('/forge/audit/anchor');
  if (!current.head) return;
  await kvs.set('audit-anchor', { scope: ANCHOR_SCOPE, count: current.count, head: current.head, at: current.at });
  // A fresh anchor is consistent by construction: refresh the integrity status shown in Jira right away.
  if (!previous) await kairos('/forge/audit/attest', { method: 'POST', body: { count: current.count, head: current.head } });
}

/** Runs the anchoring at most once every `minutes`, so the integrity status heals without waiting for the hourly trigger. */
async function anchorSoon(minutes = 5) {
  try {
    const last = await kvs.get('anchor-at');
    if (last && Date.now() - last < minutes * 60_000) return;
    await kvs.set('anchor-at', Date.now());
    await anchorAudit();
  } catch (e) {
    console.error('[kairos] audit anchor (on demand):', e?.message);
  }
}

// ---------------------------------------------------------------- Teamwork Graph
/**
 * Teamwork Graph connector: Kairos summaries (critical requests, support health per component) become objects
 * of the Atlassian team graph, hence findable by Rovo Search and Chat. No named customer data: request keys,
 * titles already masked by the PII shield, counters. Permissions: the whole Atlassian workspace (internal data).
 */
const WEB_URL = 'https://kairos-web-pi-lilac.vercel.app';

/** Called by Atlassian when an administrator creates, changes or deletes the connection. We keep the connection ids. */
export async function onConnectionChange(request) {
  try {
    const req = request?.body ?? request ?? {};
    const id = String(req.connectionId ?? '');
    if (!id) return { success: false, message: 'connectionId manquant' };
    const known = new Set((await kvs.get('graph-connections')) ?? []);
    if (req.action === 'DELETED') known.delete(id); else known.add(id);
    await kvs.set('graph-connections', [...known]);
    return { success: true, message: `Connection ${req.action} handled successfully` };
  } catch (e) {
    console.error('[kairos] onConnectionChange', e?.message);
    return { success: false, message: 'Connection change failed.' };
  }
}

export const toGraphDocument = (d, now = new Date()) => ({
  schemaVersion: '2.0',
  id: String(d.id).slice(0, 100),
  updateSequenceNumber: now.getTime(), // larger = more recent: the existing object is replaced (upsert)
  displayName: String(d.title).slice(0, 200),
  url: WEB_URL,
  createdAt: new Date(d.updatedAt).toISOString(),
  lastUpdatedAt: new Date(d.updatedAt).toISOString(),
  permissions: [{ accessControls: [{ principals: [{ type: 'ATLASSIAN_WORKSPACE' }] }] }],
  'atlassian:document': {
    type: { category: 'document', mimeType: 'text/plain' },
    content: { mimeType: 'text/plain', text: String(d.text).slice(0, 20000) },
  },
});

/** Every hour: pushes the summaries to every active Teamwork Graph connection. */
export async function syncGraph() {
  const connections = (await kvs.get('graph-connections')) ?? [];
  if (!connections.length) return;
  const { documents } = await kairos('/forge/graph/documents');
  const objects = documents.map((d) => toGraphDocument(d));
  for (const connectionId of connections) {
    const res = await graph.setObjects({ objects, connectionId });
    if (!res.success || res.results?.rejected?.length) console.error('[kairos] Teamwork Graph :', res.error ?? JSON.stringify(res.results?.rejected?.slice(0, 3)));
  }
}

// ---------------------------------------------------------------- Confluence -> knowledge base
const htmlToText = (h) => String(h ?? '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

export async function syncKnowledge() {
  const res = await api.asApp().requestConfluence(route`/wiki/api/v2/pages?body-format=storage&limit=50&sort=-modified-date`);
  if (!res.ok) throw new Error(`Confluence ${res.status}`);
  const data = await res.json();
  const base = data._links?.base ?? '';
  const pages = (data.results ?? [])
    .map((p) => ({ id: String(p.id), title: str(p.title, 200), body: htmlToText(p.body?.storage?.value).slice(0, 100000), url: p._links?.webui ? `${base}${p._links.webui}` : undefined, space: String(p.spaceId ?? '') }))
    .filter((p) => p.title && p.body.length > 40);
  if (pages.length) await kairos('/forge/kb/sync', { method: 'POST', body: { pages } });
  console.log(`[kairos] knowledge sync: ${pages.length} Confluence page(s) sent`);
}
