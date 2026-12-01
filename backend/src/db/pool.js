import pg from 'pg';
import { env } from '../config/env.js';
import { currentTenant, tenantSetupSql } from './tenant.js';

// Les timestamptz restent des objets Date ; les bigint (count) sont renvoyes en nombre.
pg.types.setTypeParser(20, (v) => Number(v));
// numeric (EXTRACT, avg, division) revient en TEXTE par defaut : "12.3" + "4.2" donnerait "12.34.2" dans les statistiques.
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));

export const pool = new pg.Pool({ connectionString: env.databaseUrl, max: Number(process.env.PG_POOL_MAX ?? 12), idleTimeoutMillis: 10000 });
pool.on('error', (e) => console.error('pg pool error', e.message));

/**
 * Execute une requete. Avec RLS_ENFORCE et une organisation connue (requete HTTP authentifiee), la requete tourne dans une
 * mini-transaction sous le role `kairos_app` : la base filtre les lignes par organisation, quoi que dise le SQL.
 */
async function run(text, params) {
  const org = env.rlsEnforce ? currentTenant() : null;
  if (!org) return pool.query(text, params);
  const client = await pool.connect();
  try {
    await client.query(`BEGIN; ${tenantSetupSql(org)}`);
    const res = await client.query(text, params);
    await client.query('COMMIT');
    return res;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

export const query = (text, params) => run(text, params);
export const one = async (text, params) => (await run(text, params)).rows[0] ?? null;
export const many = async (text, params) => (await run(text, params)).rows;

export async function tx(fn) {
  const client = await pool.connect();
  try {
    const org = env.rlsEnforce ? currentTenant() : null;
    await client.query(org ? `BEGIN; ${tenantSetupSql(org)}` : 'BEGIN');
    const out = await fn({
      query: (t, p) => client.query(t, p),
      one: async (t, p) => (await client.query(t, p)).rows[0] ?? null,
      many: async (t, p) => (await client.query(t, p)).rows,
    });
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
