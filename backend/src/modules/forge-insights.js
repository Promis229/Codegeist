import { z } from 'zod';
import { many, one } from '../db/pool.js';
import { loomVideos } from '../lib/loom.js';

const round = (n, d = 2) => (n == null ? null : Number(Number(n).toFixed(d)));

/** Vue d'un composant (Compass) : volume, tension et deploiements recents. Les titres sont deja masques (bouclier PII). */
async function componentInsights(orgId, name) {
  const stats = await one(
    `SELECT count(*) FILTER (WHERE status IN ('open','pending'))::int AS open,
            count(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS last7d,
            count(*) FILTER (WHERE created_at > now() - interval '30 days')::int AS last30d,
            avg(frustration) FILTER (WHERE status IN ('open','pending')) AS avg_frustration
       FROM tickets WHERE org_id=$1 AND lower(component)=lower($2)`, [orgId, name]);
  const [topOpen, deploys] = await Promise.all([
    many(`SELECT key, title, priority, frustration FROM tickets WHERE org_id=$1 AND lower(component)=lower($2) AND status IN ('open','pending')
           ORDER BY array_position(ARRAY['critical','high','medium','low'], priority), created_at DESC LIMIT 5`, [orgId, name]),
    many(`SELECT name, version, deployed_at FROM deploys WHERE org_id=$1 AND lower(component)=lower($2) AND deployed_at > now() - interval '30 days' ORDER BY deployed_at DESC LIMIT 5`, [orgId, name]),
  ]);
  return {
    component: name,
    tickets: { open: stats.open, last7d: stats.last7d, last30d: stats.last30d },
    avgFrustration: round(stats.avg_frustration), topOpen: topOpen.map((t) => ({ key: t.key, title: t.title, priority: t.priority })),
    recentDeploys: deploys.map((d) => ({ name: d.name, version: d.version, at: d.deployed_at })),
  };
}

export default async function forgeInsightRoutes(app) {
  const g = { preHandler: app.guard('agent') };

  // Compass : onglet « Support » d'un composant.
  app.get('/forge/component/insights', g, async (req) => {
    const { name } = z.object({ name: z.string().trim().min(1).max(60) }).parse(req.query);
    return componentInsights(req.auth.orgId, name);
  });

  // Loom : videos jointes a un texte (description d'une demande), enrichies.
  app.post('/forge/videos', g, async (req) => {
    const { text } = z.object({ text: z.string().max(20000) }).parse(req.body);
    return { videos: await loomVideos(text) };
  });

  // Teamwork Graph : documents de synthese, prets a etre indexes (et donc retrouvables par Rovo Search). AUCUNE donnee client
  // nominative : seulement des cles de demande, des titres masques et des compteurs.
  app.get('/forge/graph/documents', g, async (req) => {
    const orgId = req.auth.orgId;
    const [critical, comps] = await Promise.all([
      many(`SELECT key, title, priority, status FROM tickets WHERE org_id=$1 AND status IN ('open','pending') AND priority IN ('critical','high')
             ORDER BY array_position(ARRAY['critical','high'], priority), created_at DESC LIMIT 20`, [orgId]),
      many(`SELECT DISTINCT component FROM tickets WHERE org_id=$1 AND component IS NOT NULL AND created_at > now() - interval '30 days' LIMIT 25`, [orgId]),
    ]);
    const now = new Date().toISOString();
    const docs = [{
      id: 'kairos-handoff', title: 'Kairos : open critical and high priority requests',
      text: critical.length ? critical.map((t) => `[${t.priority}] ${t.key} ${t.title} (${t.status})`).join('\n') : 'No critical or high priority request is open.',
      updatedAt: now,
    }];
    for (const c of comps) {
      const i = await componentInsights(orgId, c.component);
      docs.push({
        id: `kairos-component-${c.component.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50)}`,
        title: `Kairos : support health of ${c.component}`,
        text: [
          `Component: ${c.component}`,
          `Open requests: ${i.tickets.open}. Created in the last 7 days: ${i.tickets.last7d}. Last 30 days: ${i.tickets.last30d}.`,
          i.avgFrustration != null ? `Average customer frustration of open requests: ${i.avgFrustration}.` : '',
          i.recentDeploys.length ? `Recent deployments: ${i.recentDeploys.map((d) => `${d.name}${d.version ? ` ${d.version}` : ''}`).join(', ')}.` : 'No deployment in the last 30 days.',
          ...i.topOpen.map((t) => `Open: [${t.priority}] ${t.key} ${t.title}`),
        ].filter(Boolean).join('\n'),
        updatedAt: now,
      });
    }
    return { documents: docs };
  });
}
