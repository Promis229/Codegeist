import { z } from 'zod';

/**
 * Atlassian Statuspage : publie un incident sur la page de statut.
 * API : POST /v1/pages/{page_id}/incidents, en-tete « Authorization: OAuth <cle> ».
 * Publier est PUBLIC : le connecteur ne le fait jamais seul, uniquement sur demande explicite d'un administrateur.
 */
export const kind = 'statuspage';
export const configSchema = z.object({
  pageId: z.string().trim().regex(/^[A-Za-z0-9]{3,40}$/, 'Identifiant de page invalide'),
  apiKey: z.string().trim().min(10).max(200),
});
export const events = []; // aucun evenement automatique

// Hote fixe ; surcharge possible UNIQUEMENT en test (serveur simule).
const base = () => (process.env.NODE_ENV === 'test' && process.env.STATUSPAGE_API_BASE) || 'https://api.statuspage.io';
const headers = (cfg) => ({ Authorization: `OAuth ${cfg.apiKey}`, 'Content-Type': 'application/json' });

async function call(cfg, path, init = {}) {
  const res = await fetch(`${base()}${path}`, { ...init, headers: headers(cfg), redirect: 'error', signal: AbortSignal.timeout(8000) });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { /* corps non JSON */ }
  if (!res.ok) throw new Error(`Statuspage ${res.status}${json?.error ? ` : ${String(json.error).slice(0, 120)}` : ''}`);
  return json;
}

export async function verify(cfg) {
  const page = await call(cfg, `/v1/pages/${cfg.pageId}`);
  return { ok: true, detail: page?.name ?? cfg.pageId };
}

export async function publishIncident(cfg, { name, body, status = 'investigating', impact }) {
  const incident = { name: String(name).slice(0, 200), status, body: String(body ?? '').slice(0, 4000), deliver_notifications: false };
  if (impact) incident.impact_override = impact; // none | minor | major | critical
  const r = await call(cfg, `/v1/pages/${cfg.pageId}/incidents`, { method: 'POST', body: JSON.stringify({ incident }) });
  return { id: r?.id ?? null, url: r?.shortlink ?? null };
}
