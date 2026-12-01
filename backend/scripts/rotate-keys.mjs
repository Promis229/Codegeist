// Rotation des cles de chiffrement au repos. Sans option : simulation (compte ce qui serait re-chiffre).
//   node scripts/rotate-keys.mjs            # simulation
//   node scripts/rotate-keys.mjs --apply    # re-chiffre sous ENCRYPTION_KEY
// Procedure complete : voir docs/SECURITY.md, section « Rotation des secrets ».
import { pool } from '../src/db/pool.js';
import { rotateEncryptedColumns } from '../src/lib/rotate.js';

const apply = process.argv.includes('--apply');
const report = await rotateEncryptedColumns({ apply });
console.log(JSON.stringify(report, null, 2));
console.log(apply
  ? report.remaining === 0 ? 'OK : tout est sous la cle courante, l\'ancienne cle peut etre retiree.' : `ATTENTION : ${report.remaining} valeur(s) restent a re-chiffrer, ne retirez pas l'ancienne cle.`
  : `Simulation : ${report.remaining} valeur(s) a re-chiffrer. Relancez avec --apply.`);
await pool.end();
process.exit(apply && report.remaining ? 1 : 0);
