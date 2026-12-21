import { z } from 'zod';
import { many, one, query } from '../db/pool.js';
import { audit, auditAnchor, attestAnchor, verifyAuditChain } from '../lib/audit.js';
import { currentKeyId } from '../lib/crypto.js';
import { loomVideos } from '../lib/loom.js';
import { frustration, jaccard, minhash, minhashSimilarity, sentiment, trigrams } from '../lib/text.js';
import { searchKb } from './core.js';
import { createTicket, addComment, updateTicket } from './tickets.js';
import { loadRules, runRules } from './rules.js';

/**
 * Endpoints called by the Forge app (Forge Remote). Authentication: Forge Invocation Token.
 * All the /intel/* endpoints are also reachable with this same token.
 */
export default async function forgeRoutes(app) {
  const g = { preHandler: app.guard('agent') };

  // Read-only triage: used by the Rovo "triage-request" action and the JSM panel.
  app.post('/forge/triage', g, async (req) => {
    const b = z.object({ issueKey: z.string().max(30).optional(), summary: z.string().min(3).max(300), description: z.string().max(20000).default(''), component: z.string().max(60).optional(), priority: z.enum(['low', 'medium', 'high', 'critical']).optional() }).parse(req.body);
    const text = `${b.summary}\n${b.description}`;
    const mh = minhash(text), tri = trigrams(b.summary);
    const [kbAll, cands, rules] = await Promise.all([
      searchKb(req.auth.orgId, text, 3),
      // The request that opens the panel must never come back as its own duplicate.
      many(`SELECT id, key, jira_issue_key, title, status, minhash FROM tickets WHERE org_id=$1 AND created_at > now() - interval '180 days' AND ($2::text IS NULL OR jira_issue_key IS DISTINCT FROM $2) LIMIT 1500`, [req.auth.orgId, b.issueKey ?? null]),
      loadRules(req.auth.orgId),
    ]);
    // The best article is always scored 1 relative to the others: only offer it when it really covers the request
    // (absolute idf-weighted term coverage), otherwise the panel reports a documentation gap instead of a false match.
    const kb = kbAll.filter((a) => a.coverage >= 0.15);
    const dups = cands.map((c) => ({ key: c.jira_issue_key ?? c.key, title: c.title, status: c.status, score: Number((0.6 * minhashSimilarity(mh, c.minhash) + 0.4 * jaccard(tri, trigrams(c.title))).toFixed(3)) }))
      // A request already resolved is worth showing earlier than an open one: it carries the answer.
      .filter((d) => d.score >= (d.status === 'resolved' || d.status === 'closed' ? 0.28 : 0.4)).sort((a, c) => c.score - a.score).slice(0, 3);
    // Close the loop with Confluence: the article proposed to the agent is recorded as "suggested" for this request,
    // so the page's byline can tell how many requests it served and how many were then resolved.
    if (b.issueKey && kb[0] && kb[0].score >= 0.5) {
      const tk = await one('SELECT id FROM tickets WHERE org_id=$1 AND jira_issue_key=$2', [req.auth.orgId, b.issueKey]);
      if (tk) await query(`INSERT INTO ticket_kb_links(ticket_id, article_id, relation, score) VALUES ($1,$2,'suggested',$3) ON CONFLICT DO NOTHING`, [tk.id, kb[0].id, kb[0].score]);
    }
    const { patch, fired } = runRules(rules, { title: b.summary, body: b.description, priority: b.priority ?? 'medium', status: 'open', component: b.component ?? null, tags: [], sentiment: sentiment(text), frustration: frustration(text), at: new Date() });
    return {
      sentiment: sentiment(text), frustration: frustration(text), suggestedPriority: patch.priority ?? b.priority ?? 'medium', suggestedTags: patch.tags ?? [], suggestedRoute: patch.assign ?? 'least_loaded',
      videos: await loomVideos(text), // Loom videos attached by the customer (title, thumbnail, duration)
      rulesFired: fired.map((f) => f.name), knowledge: kb.map((a) => ({ id: a.id, title: a.title, url: a.url, relevance: a.score })), possibleDuplicates: dups,
    };
  });

  // Reception d'un evenement Jira (issue creee) depuis un declencheur Forge.
  app.post('/forge/issues', g, async (req, reply) => {
    const b = z.object({
      issueKey: z.string().max(30), summary: z.string().min(3).max(300), description: z.string().max(20000).default(''),
      priority: z.enum(['low', 'medium', 'high', 'critical']).optional(), component: z.string().max(60).optional(),
      reporterEmail: z.string().email().optional(), reporterName: z.string().max(100).optional(), labels: z.array(z.string().max(40)).max(20).optional(),
    }).parse(req.body);
    const existing = await one('SELECT id, key FROM tickets WHERE org_id=$1 AND jira_issue_key=$2', [req.auth.orgId, b.issueKey]);
    if (existing) return { ...existing, deduplicated: true }; // idempotent: a replayed trigger does not create a duplicate
    const t = await createTicket(req.auth.orgId, { title: b.summary, body: b.description, priority: b.priority, component: b.component, tags: b.labels, customerEmail: b.reporterEmail, customerName: b.reporterName, channel: 'jira', jiraIssueKey: b.issueKey }, null);
    reply.code(201);
    return t;
  });

  // Jira status -> Kairos status (status category: new = open, indeterminate = pending, done = resolved).
  app.post('/forge/status', g, async (req, reply) => {
    const b = z.object({ issueKey: z.string().max(30), status: z.enum(['open', 'pending', 'resolved']) }).parse(req.body);
    const t = await one('SELECT id, status FROM tickets WHERE org_id=$1 AND jira_issue_key=$2', [req.auth.orgId, b.issueKey]);
    if (!t) { reply.code(404); return { error: 'not_found', message: 'Issue not synchronised' }; }
    if (t.status === b.status || (b.status === 'resolved' && t.status === 'closed')) return { id: t.id, status: t.status, unchanged: true };
    const u = await updateTicket(req.auth.orgId, t.id, { status: b.status }, null);
    return { id: u.id, status: u.status };
  });

  app.post('/forge/comments', g, async (req, reply) => {
    const b = z.object({ issueKey: z.string().max(30), body: z.string().min(1).max(10000), fromCustomer: z.boolean().default(false), internal: z.boolean().default(false) }).parse(req.body);
    const t = await one('SELECT id FROM tickets WHERE org_id=$1 AND jira_issue_key=$2', [req.auth.orgId, b.issueKey]);
    if (!t) { reply.code(404); return { error: 'not_found', message: 'Issue not synchronised' }; }
    reply.code(201);
    return addComment(req.auth.orgId, t.id, { body: b.body, internal: b.internal, authorIsCustomer: b.fromCustomer });
  });

  // External anchoring of the audit log. The scheduled Forge function reads the current anchor, stores it in Forge storage
  // (at Atlassian, outside our database), then on each run asks to check that the previous anchor is still
  // a prefix of the history. If someone rewrites the log, even by recomputing the chain, the gap is detected.
  app.get('/forge/audit/anchor', g, async (req) => auditAnchor(req.auth.orgId));
  app.post('/forge/audit/attest', g, async (req) => {
    const b = z.object({ count: z.number().int().min(0).max(100_000_000), head: z.string().regex(/^[0-9a-f]{64}$/).nullable() }).parse(req.body);
    const r = await attestAnchor(req.auth.orgId, b);
    if (!r.consistent || !r.chainValid) await audit(req.auth.orgId, null, 'audit.anchor_mismatch', 'audit', null, { anchored: b.count, chainValid: r.chainValid });
    // Last result remembered for Jira's integrity screen (not an audit write: that would be one row per hour).
    await query(
      `UPDATE orgs SET settings = jsonb_set(settings, '{integrity}', $2::jsonb) WHERE id=$1`,
      [req.auth.orgId, JSON.stringify({ checkedAt: new Date().toISOString(), anchoredCount: r.anchored, consistent: r.consistent, chainValid: r.chainValid })],
    );
    return r;
  });
  // Integrity state for display (Jira): LIVE chain verification + last check of the external anchor.
  app.get('/forge/audit/status', g, async (req) => {
    const [chain, anchor, org] = await Promise.all([verifyAuditChain(req.auth.orgId), auditAnchor(req.auth.orgId), one('SELECT settings FROM orgs WHERE id=$1', [req.auth.orgId])]);
    return { chainValid: chain.valid, entries: chain.checked, head: anchor.head, lastAnchorCheck: org?.settings?.integrity ?? null, encryption: { keyId: currentKeyId() } };
  });

  // Confluence: how many requests used this page, and is it still reliable? (closes the Confluence -> tickets -> Confluence loop)
  app.get('/forge/kb/usage', g, async (req) => {
    const { sourceId } = z.object({ sourceId: z.string().max(60) }).parse(req.query);
    const a = await one(`SELECT id, title, views, helpful, unhelpful, last_verified_at FROM kb_articles WHERE org_id=$1 AND source='confluence' AND source_id=$2`, [req.auth.orgId, sourceId]);
    if (!a) return { tracked: false };
    const u = await one(
      `SELECT count(DISTINCT l.ticket_id) FILTER (WHERE l.relation IN ('cited','used'))::int AS used,
              count(DISTINCT l.ticket_id) FILTER (WHERE l.relation='suggested')::int AS suggested,
              count(DISTINCT l.ticket_id) FILTER (WHERE l.relation IN ('cited','used') AND t.created_at > now() - interval '30 days')::int AS used30,
              count(DISTINCT l.ticket_id)::int AS linked,
              count(DISTINCT l.ticket_id) FILTER (WHERE t.status IN ('resolved','closed'))::int AS resolved_with
         FROM ticket_kb_links l JOIN tickets t ON t.id = l.ticket_id WHERE l.article_id=$1 AND t.org_id=$2`,
      [a.id, req.auth.orgId],
    );
    const votes = a.helpful + a.unhelpful;
    const verifiedDays = a.last_verified_at ? Math.floor((Date.now() - new Date(a.last_verified_at)) / 86_400_000) : null;
    return {
      tracked: true, usedInTickets: u.used, suggestedInTickets: u.suggested, usedLast30Days: u.used30, linkedTickets: u.linked, resolvedWith: u.resolved_with,
      helpfulRate: votes >= 3 ? Number((a.helpful / votes).toFixed(2)) : null, votes, verifiedDaysAgo: verifiedDays,
      // A heavily used but unhelpful page, or one not verified for a long time: to review first.
      needsReview: (votes >= 3 && a.helpful / votes < 0.5) || (u.used30 >= 3 && (verifiedDays ?? 999) > 90),
    };
  });

  // Synchronisation of Confluence pages into the knowledge base (upsert by source_id).
  app.post('/forge/kb/sync', g, async (req) => {
    const b = z.object({ pages: z.array(z.object({ id: z.string().max(60), title: z.string().min(1).max(200), body: z.string().max(100000), url: z.string().url().max(500).optional(), space: z.string().max(60).optional() })).min(1).max(100) }).parse(req.body);
    let upserted = 0;
    for (const p of b.pages) {
      const r = await one(
        `UPDATE kb_articles SET title=$3, body=$4, url=$5, space=$6, last_verified_at=now() WHERE org_id=$1 AND source='confluence' AND source_id=$2 RETURNING id`,
        [req.auth.orgId, p.id, p.title, p.body, p.url ?? null, p.space ?? null],
      );
      if (!r) await one(`INSERT INTO kb_articles(org_id, title, body, url, space, source, source_id, last_verified_at) VALUES ($1,$2,$3,$4,$5,'confluence',$6, now()) RETURNING id`, [req.auth.orgId, p.title, p.body, p.url ?? null, p.space ?? null, p.id]);
      upserted++;
    }
    return { upserted };
  });
}
