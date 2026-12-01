import { z } from 'zod';

/**
 * Trello : cree une carte en tete de liste quand une demande critique ou haute arrive.
 * API : POST /1/cards ; les identifiants passent dans l'en-tete Authorization (jamais dans l'URL, donc jamais dans les journaux).
 */
export const kind = 'trello';
export const configSchema = z.object({
  apiKey: z.string().trim().regex(/^[A-Za-z0-9]{16,64}$/, 'Cle Trello invalide'),
  token: z.string().trim().min(16).max(200),
  listId: z.string().trim().regex(/^[A-Za-z0-9]{8,40}$/, 'Identifiant de liste invalide'),
});
export const events = ['ticket.created'];

const base = () => (process.env.NODE_ENV === 'test' && process.env.TRELLO_API_BASE) || 'https://api.trello.com';
const auth = (cfg) => ({ Authorization: `OAuth oauth_consumer_key="${cfg.apiKey}", oauth_token="${cfg.token}"` });

async function call(cfg, path, init = {}) {
  const res = await fetch(`${base()}${path}`, { ...init, headers: { ...auth(cfg), 'Content-Type': 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(8000) });
  const text = await res.text();
  if (!res.ok) throw new Error(`Trello ${res.status} ${text.slice(0, 100)}`.trim());
  try { return JSON.parse(text); } catch { return null; }
}

export async function verify(cfg) {
  const list = await call(cfg, `/1/lists/${cfg.listId}`);
  return { ok: true, detail: list?.name ?? cfg.listId };
}

/** Seules les demandes qui comptent creent une carte : evite de noyer le tableau. */
export const wants = (event, payload) => event === 'ticket.created' && ['critical', 'high'].includes(payload?.priority);

export async function handle(cfg, event, { ticket, webUrl }) {
  const url = webUrl ? `${webUrl}/tickets/${ticket.id}` : '';
  const r = await call(cfg, '/1/cards', {
    method: 'POST',
    body: JSON.stringify({ idList: cfg.listId, name: `[${String(ticket.priority).toUpperCase()}] ${ticket.key} ${ticket.title}`.slice(0, 200), desc: `Kairos${url ? ` : ${url}` : ''}`, pos: 'top' }),
  });
  return { id: r?.id ?? null, url: r?.shortUrl ?? null };
}
