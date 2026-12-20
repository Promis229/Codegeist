import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Organization context of the current request. Set ONCE, after the token is verified (session, API key or Forge),
 * never from client-supplied data. When RLS_ENFORCE is active, every SQL query of the HTTP request
 * runs under the restricted `kairos_app` role, limited by the database to that organization.
 */
export const tenantStore = new AsyncLocalStorage();

export const currentTenant = () => tenantStore.getStore()?.orgId ?? null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Transaction start SQL. The identifier is validated (strict uuid) before being inserted: no injection possible. */
export function tenantSetupSql(orgId) {
  if (!UUID.test(String(orgId))) throw new Error('identifiant d\'organisation invalide');
  return `SELECT set_config('app.org_id', '${orgId}', true); SET LOCAL ROLE kairos_app`;
}
