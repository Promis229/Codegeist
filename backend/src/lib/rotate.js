import { many, one, query } from '../db/pool.js';
import { currentKeyId, decrypt, encrypt } from './crypto.js';

/** Columns encrypted at rest: [table, primary key columns, column, encryption context]. To be extended with every new stored secret. */
export const ENCRYPTED_COLUMNS = [
  ['users', ['id'], 'totp_secret_enc', 'totp'],
  ['webhooks', ['id'], 'secret_enc', 'webhook'],
  ['pii_vault', ['org_id', 'token'], 'value_enc', 'pii'],
  ['integrations', ['id'], 'config_enc', 'integration'],
];

/**
 * Re-encrypts every value that is not already under the current main key (old key or old v1 format).
 * Idempotent and resumable: each row is re-read then written alone, without a long lock. `apply=false`: count only.
 * Rotation procedure: 1) generate a key, put it in ENCRYPTION_KEY and the old one in ENCRYPTION_KEYS_PREVIOUS,
 * 2) deploy, 3) run this script with --apply, 4) when the report shows 0 remaining, remove the old key.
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
        // Re-encrypted rows leave the filter; the ones that fail stay at the head and are skipped by OFFSET.
        const rows = await many(`SELECT ${keyCols}, ${col} AS blob FROM ${table} WHERE ${where} ORDER BY ${keyCols} OFFSET $2 LIMIT $3`, [current, failed, batch]);
        if (!rows.length) break;
        for (const r of rows) {
          try {
            const next = encrypt(decrypt(r.blob, context), context);
            // Optimistic guard: if the value changed in the meantime, we do not overwrite it.
            const res = await query(`UPDATE ${table} SET ${col}=$${pk.length + 1} WHERE ${pk.map((k, i) => `${k}=$${i + 1}`).join(' AND ')} AND ${col}=$${pk.length + 2}`, [...pk.map((k) => r[k]), next, r.blob]);
            if (res.rowCount) rotated++;
          } catch { failed++; } // missing key: the value stays readable as long as the old key is in ENCRYPTION_KEYS_PREVIOUS
        }
      }
    }
    report.columns.push({ table, column: col, pending, rotated, failed });
  }
  report.remaining = report.columns.reduce((n, c) => n + (apply ? c.pending - c.rotated : c.pending), 0);
  return report;
}
