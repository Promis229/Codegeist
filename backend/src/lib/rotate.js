import { many, one, query } from '../db/pool.js';
import { currentKeyId, decrypt, encrypt } from './crypto.js';

/** Colonnes chiffrees au repos : [table, colonnes de la cle primaire, colonne, contexte de chiffrement]. A completer avec tout nouveau secret stocke. */
export const ENCRYPTED_COLUMNS = [
  ['users', ['id'], 'totp_secret_enc', 'totp'],
  ['webhooks', ['id'], 'secret_enc', 'webhook'],
  ['pii_vault', ['org_id', 'token'], 'value_enc', 'pii'],
  ['integrations', ['id'], 'config_enc', 'integration'],
];

/**
 * Re-chiffre toutes les valeurs qui ne sont pas deja sous la cle principale courante (ancienne cle ou ancien format v1).
 * Idempotent et reprenable : chaque ligne est relue puis ecrite seule, sans verrou long. `apply=false` : simple comptage.
 * Procedure de rotation : 1) generer une cle, la mettre dans ENCRYPTION_KEY et l'ancienne dans ENCRYPTION_KEYS_PREVIOUS,
 * 2) deployer, 3) lancer ce script avec --apply, 4) quand le rapport indique 0 restant, retirer l'ancienne cle.
 */
export async function rotateEncryptedColumns({ apply = false, batch = 500 } = {}) {
  const report = { keyId: currentKeyId(), columns: [] };
  const current = `v2.${currentKeyId()}.%`;
  for (const [table, pk, col, context] of ENCRYPTED_COLUMNS) {
    const where = `${col} IS NOT NULL AND ${col} NOT LIKE $1`;
    const pending = (await one(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`, [current])).n;
    let rotated = 0, failed = 0;
    if (apply) {
      const keyCols = pk.join(', ');
      for (let guard = 0; guard < Math.ceil(pending / batch) + 5; guard++) {
        // Les lignes re-chiffrees sortent du filtre ; celles qui echouent restent en tete et sont sautees par OFFSET.
        const rows = await many(`SELECT ${keyCols}, ${col} AS blob FROM ${table} WHERE ${where} ORDER BY ${keyCols} OFFSET $2 LIMIT $3`, [current, failed, batch]);
        if (!rows.length) break;
        for (const r of rows) {
          try {
            const next = encrypt(decrypt(r.blob, context), context);
            // Garde optimiste : si la valeur a change entre-temps, on ne l'ecrase pas.
            const res = await query(`UPDATE ${table} SET ${col}=$${pk.length + 1} WHERE ${pk.map((k, i) => `${k}=$${i + 1}`).join(' AND ')} AND ${col}=$${pk.length + 2}`, [...pk.map((k) => r[k]), next, r.blob]);
            if (res.rowCount) rotated++;
          } catch { failed++; } // cle manquante : la valeur reste lisible tant que l'ancienne cle est dans ENCRYPTION_KEYS_PREVIOUS
        }
      }
    }
    report.columns.push({ table, column: col, pending, rotated, failed });
  }
  report.remaining = report.columns.reduce((n, c) => n + (apply ? c.pending - c.rotated : c.pending), 0);
  return report;
}
