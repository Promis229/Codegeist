/**
 * Loom : les clients envoient souvent une video Loom pour montrer un probleme. On detecte ces liens dans le texte d'une demande
 * et on les enrichit (titre, vignette, duree) via l'oEmbed public de Loom.
 * Securite : l'hote interrogé est FIXE (www.loom.com) et l'identifiant est valide strictement ; aucune URL fournie par le client
 * n'est jamais appelee telle quelle. La vignette n'est gardee que si elle est en HTTPS.
 */
const LOOM = /https:\/\/(?:www\.)?loom\.com\/(?:share|embed)\/([a-f0-9]{32})\b/gi;
const cache = new Map();
const TTL_MS = 60 * 60 * 1000;

export function findLoomLinks(text, max = 5) {
  const ids = new Set();
  for (const m of String(text ?? '').matchAll(LOOM)) { ids.add(m[1].toLowerCase()); if (ids.size >= max) break; }
  return [...ids].map((id) => `https://www.loom.com/share/${id}`);
}

const base = () => (process.env.NODE_ENV === 'test' && process.env.LOOM_OEMBED_BASE) || 'https://www.loom.com';

export async function resolveLoom(url) {
  const hit = cache.get(url);
  if (hit && hit.at + TTL_MS > Date.now()) return hit.value;
  let value = { url, title: null, thumbnail: null, durationSec: null };
  try {
    const res = await fetch(`${base()}/v1/oembed?url=${encodeURIComponent(url)}`, { redirect: 'error', signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const j = await res.json();
      value = {
        url, title: typeof j.title === 'string' ? j.title.slice(0, 200) : null,
        thumbnail: typeof j.thumbnail_url === 'string' && j.thumbnail_url.startsWith('https://') ? j.thumbnail_url.slice(0, 500) : null,
        durationSec: Number.isFinite(j.duration) ? Math.round(j.duration) : null,
      };
    }
  } catch { /* Loom injoignable : le lien reste utilisable sans enrichissement */ }
  if (cache.size > 500) cache.clear();
  cache.set(url, { at: Date.now(), value });
  return value;
}

export async function loomVideos(text) {
  return Promise.all(findLoomLinks(text).map(resolveLoom));
}
