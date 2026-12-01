import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Contexte d'organisation de la requete en cours. Pose UNE fois, apres verification du jeton (session, cle d'API ou Forge),
 * jamais a partir d'une donnee fournie par le client. Quand RLS_ENFORCE est actif, chaque requete SQL de la requete HTTP
 * s'execute sous le role restreint `kairos_app`, limite par la base a cette organisation.
 */
export const tenantStore = new AsyncLocalStorage();

export const currentTenant = () => tenantStore.getStore()?.orgId ?? null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** SQL de debut de transaction. L'identifiant est valide (uuid strict) avant d'etre insere : aucune injection possible. */
export function tenantSetupSql(orgId) {
  if (!UUID.test(String(orgId))) throw new Error('identifiant d\'organisation invalide');
  return `SELECT set_config('app.org_id', '${orgId}', true); SET LOCAL ROLE kairos_app`;
}
