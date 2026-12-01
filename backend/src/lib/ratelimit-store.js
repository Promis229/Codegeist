import { pool } from '../db/pool.js';

/**
 * Magasin pour @fastify/rate-limit.
 * - Routes marquees `distributed: true` (connexion, inscription, OAuth, revelation PII...) : compteur dans PostgreSQL, partage
 *   par toutes les instances serverless. Un attaquant ne multiplie plus ses essais par le nombre d'instances.
 * - Autres routes : compteur en memoire (rapide, aucun aller-retour base).
 * - Si la base est indisponible, on retombe sur le compteur local : la limitation se degrade, elle ne s'arrete jamais.
 */
const UPSERT = `
  INSERT INTO rate_limits AS r (key, count, window_start) VALUES ($1, 1, now())
  ON CONFLICT (key) DO UPDATE SET
    count = CASE WHEN r.window_start + make_interval(secs => $2::double precision / 1000) <= now() THEN 1 ELSE r.count + 1 END,
    window_start = CASE WHEN r.window_start + make_interval(secs => $2::double precision / 1000) <= now() THEN now() ELSE r.window_start END
  RETURNING r.count AS current,
    GREATEST(0, extract(epoch FROM (r.window_start + make_interval(secs => $2::double precision / 1000) - now())) * 1000)::int AS ttl`;

const MAX_LOCAL = 5000;

export function PgRateStore() {
  this.ns = '';
  this.shared = false;
  this.local = new Map();
}

PgRateStore.prototype.child = function child(routeOptions) {
  const s = new PgRateStore();
  const r = routeOptions.routeInfo ?? {};
  s.ns = `${[].concat(r.method ?? '').join(',')} ${r.url ?? ''}|${routeOptions.groupId ?? ''}`;
  s.shared = routeOptions.distributed === true;
  return s;
};

PgRateStore.prototype.localIncr = function localIncr(key, timeWindow) {
  const now = Date.now();
  let cur = this.local.get(key);
  if (!cur || cur.start + timeWindow <= now) {
    if (this.local.size >= MAX_LOCAL) for (const [k, v] of this.local) if (v.start + timeWindow <= now) this.local.delete(k);
    cur = { current: 0, start: now };
  }
  cur.current += 1;
  this.local.set(key, cur);
  return { current: cur.current, ttl: Math.max(0, cur.start + timeWindow - now) };
};

PgRateStore.prototype.incr = function incr(key, cb, timeWindow) {
  const k = `${this.ns}|${key}`;
  if (!this.shared) return cb(null, this.localIncr(k, timeWindow));
  pool.query(UPSERT, [k, timeWindow])
    .then(({ rows: [row] }) => {
      if (Math.random() < 0.005) pool.query(`DELETE FROM rate_limits WHERE window_start < now() - interval '1 hour'`).catch(() => {});
      cb(null, { current: row.current, ttl: row.ttl });
    })
    .catch(() => cb(null, this.localIncr(k, timeWindow)));
};
