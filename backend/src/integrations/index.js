import { env } from '../config/env.js';
import { many, one, query } from '../db/pool.js';
import { decrypt } from '../lib/crypto.js';
import * as statuspage from './statuspage.js';
import * as trello from './trello.js';

/**
 * Registre des connecteurs. Ajouter un outil = un fichier qui exporte { kind, configSchema, events, verify, ... }
 * puis une ligne ici (et la valeur dans la contrainte CHECK de la table integrations). Le coeur ne change pas.
 */
export const CONNECTORS = { [statuspage.kind]: statuspage, [trello.kind]: trello };

export const loadConfig = (row) => JSON.parse(decrypt(row.config_enc, 'integration'));

/** Distribue un evenement aux connecteurs actifs de l'organisation. Un connecteur en panne ne bloque jamais le reste. */
export async function dispatch(orgId, event, payload) {
  const rows = await many(
    `SELECT * FROM integrations WHERE org_id=$1 AND enabled AND ($2 = ANY(events) OR '*' = ANY(events))`,
    [orgId, event],
  ).catch(() => []);
  for (const r of rows) {
    const c = CONNECTORS[r.kind];
    if (!c?.handle || !c.wants?.(event, payload)) continue;
    let status = 'ok', error = null;
    try {
      const ticket = await one('SELECT id, key, title, priority FROM tickets WHERE id=$1 AND org_id=$2', [payload.id, orgId]);
      if (!ticket) continue;
      await c.handle(loadConfig(r), event, { ticket, webUrl: env.webUrl });
    } catch (e) { status = 'error'; error = String(e.message).slice(0, 300); }
    await query('UPDATE integrations SET last_status=$2, last_error=$3, last_run_at=now() WHERE id=$1', [r.id, status, error]).catch(() => {});
  }
}
