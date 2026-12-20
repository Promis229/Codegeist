import api, { invokeRemote, route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { graph } from '@forge/teamwork-graph';

/**
 * Fonctions Forge : actions de l'agent Rovo, declencheurs d'evenements et synchronisation Confluence.
 * Elles parlent au backend Kairos avec le Forge Invocation Token (FIT) signe par Atlassian, comme le panneau et la console :
 * le backend en tire le site (cloudId) et range les donnees dans l'organisation de CE site. Aucune cle partagee : chaque
 * installation est isolee, et une action Rovo ne peut jamais lire les donnees d'un autre site.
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
// Les entrees sont extraites par un LLM : elles peuvent etre fausses. On les valide avant usage.
const str = (v, max = 4000) => (typeof v === 'string' ? v.slice(0, max) : '');
const int = (v, def, lo, hi) => { const n = Number.parseInt(v, 10); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def; };

export async function triageRequest(payload) {
  const summary = str(payload.summary, 300);
  if (summary.length < 3) return { error: 'Resume manquant.' };
  return kairos('/forge/triage', { method: 'POST', body: { summary, description: str(payload.description, 20000) } });
}

export async function answer(payload) {
  const question = str(payload.question, 2000);
  if (question.length < 5) return { error: 'Question trop courte.' };
  const r = await kairos('/intel/answer', { method: 'POST', body: { question } });
  // On renvoie tel quel : l'abstention (abstained) doit rester visible pour l'agent.
  return r;
}

/**
 * Recherche multilingue sans modele d'embedding a heberger : le LLM de l'agent Rovo (heberge par Atlassian) traduit la
 * question ; le backend cherche avec chaque version et fusionne les classements.
 */
export async function findSimilar(payload) {
  const query = str(payload.query, 1000);
  if (query.length < 3) return { error: 'Question trop courte.' };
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
  if (!draft) return { error: 'Brouillon manquant.' };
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

export async function onIssueCreated(event) {
  const key = event.issue?.key;
  if (!key) return;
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

/** Le statut Jira suit dans Kairos : une demande passee en "Termine" devient une resolution exploitable pour les reponses sourcees. */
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
    if (!/Kairos 404/.test(String(e?.message))) throw e; // demande pas encore synchronisee : l'evenement de creation s'en charge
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

// ---------------------------------------------------------------- Ancrage externe du journal d'audit
/**
 * Toutes les heures : (1) verifie que l'ancrage precedent est toujours un prefixe de l'historique du backend, (2) range
 * l'ancrage courant dans Forge storage (chez Atlassian, hors de notre base). Une reecriture de l'historique, meme avec une
 * chaine de hachage recalculee proprement, est detectee ici. En cas d'ecart, l'ancrage de reference est CONSERVE (preuve).
 */
export async function anchorAudit() {
  const previous = await kvs.get('audit-anchor');
  if (previous) {
    const r = await kairos('/forge/audit/attest', { method: 'POST', body: { count: previous.count, head: previous.head } });
    if (!r.consistent || !r.chainValid) {
      await kvs.set('audit-alert', { at: new Date().toISOString(), anchored: previous, result: r });
      console.error('[kairos] ALERTE INTEGRITE : le journal d\'audit ne correspond plus a l\'ancrage externe', JSON.stringify(r));
      return;
    }
  }
  const current = await kairos('/forge/audit/anchor');
  if (current.head) await kvs.set('audit-anchor', { count: current.count, head: current.head, at: current.at });
}

// ---------------------------------------------------------------- Teamwork Graph
/**
 * Connecteur Teamwork Graph : les syntheses Kairos (demandes critiques, sante du support par composant) deviennent des objets
 * du graphe d'equipe Atlassian, donc retrouvables par Rovo Search et Chat. Aucune donnee client nominative : cles de demande,
 * titres deja masques par le bouclier PII, compteurs. Droits : tout le workspace Atlassian (donnees internes).
 */
const WEB_URL = 'https://kairos-web-pi-lilac.vercel.app';

/** Appele par Atlassian quand un administrateur cree, modifie ou supprime la connexion. On retient les identifiants de connexion. */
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
  updateSequenceNumber: now.getTime(), // plus grand = plus recent : l'objet existant est remplace (upsert)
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

/** Toutes les heures : pousse les syntheses vers chaque connexion Teamwork Graph active. */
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

// ---------------------------------------------------------------- Confluence -> base de connaissances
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
