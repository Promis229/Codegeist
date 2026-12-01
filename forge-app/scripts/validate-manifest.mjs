// Valide manifest.yml avec le validateur officiel du CLI Forge, SANS connexion ni deploiement.
// A lancer depuis forge-app/ : node scripts/validate-manifest.mjs   (utilise en CI)
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { validate } = require('@forge/manifest');
const result = await validate(false);
for (const e of result.errors ?? []) console.error(`ERREUR ${e.reference ?? ''} ${String(e.message).slice(0, 400)}`);
for (const w of result.warnings ?? []) console.warn(`avertissement ${String(w.message ?? JSON.stringify(w)).slice(0, 400)}`);

// Controle complementaire : chaque ressource et chaque fonction declaree pointe vers un fichier / un export existants.
const manifest = readFileSync('manifest.yml', 'utf8');
let missing = 0;
for (const m of manifest.matchAll(/^\s+path:\s*(\S+)\s*$/gm)) {
  if (!existsSync(m[1])) { console.error(`ERREUR ressource introuvable : ${m[1]}`); missing++; }
}
const source = readFileSync('src/index.js', 'utf8');
for (const m of manifest.matchAll(/handler:\s*index\.(\w+)/g)) {
  if (!new RegExp(`export\\s+(async\\s+)?function\\s+${m[1]}\\b`).test(source)) { console.error(`ERREUR fonction non exportee : index.${m[1]}`); missing++; }
}
if (!result.success || missing) process.exit(1);
console.log('manifest.yml valide.');
