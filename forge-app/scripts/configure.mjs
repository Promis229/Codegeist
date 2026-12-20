// Fills in the Forge manifest for YOUR deployment: public URL of the backend (remote) and allowed address (egress).
//   node scripts/configure.mjs https://api.my-domain.com              applies and validates
//   node scripts/configure.mjs https://api.my-domain.com --dry        only prints
// The application id (app.id) is written by `forge register`, never here.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const file = join(root, 'manifest.yml');
const [urlArg, flag] = process.argv.slice(2);
if (!urlArg) { console.error('Usage: node scripts/configure.mjs https://your-backend [--dry]'); process.exit(2); }

let url;
try { url = new URL(urlArg); } catch { console.error(`Invalid URL: ${urlArg}`); process.exit(2); }
if (url.protocol !== 'https:') { console.error('Forge requires HTTPS for the backend (remote). Put a TLS proxy in front of it (see DEPLOY.md).'); process.exit(2); }
if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname) || url.hostname.endsWith('.local')) { console.error(`Non-public address: ${url.hostname}. Forge must be able to reach the backend from the Internet.`); process.exit(2); }

const base = `${url.protocol}//${url.host}`;
let text = readFileSync(file, 'utf8');
const before = text;
text = text.replace(/(remotes:[\s\S]*?baseUrl:\s*)\S+/, `$1${base}`);
text = text.replace(/(external:\s*\n\s*fetch:\s*\n\s*backend:\s*\n[\s\S]*?- address:\s*)\S+/, `$1${url.host}`);
if (text === before && !before.includes(base)) { console.error('No location found in manifest.yml: unexpected structure.'); process.exit(1); }

console.log(`remote  baseUrl : ${base}\negress  address : ${url.host}`);
if (flag === '--dry') process.exit(0);
writeFileSync(file, text);
console.log('manifest.yml updated. Next steps: forge register (if not done yet), forge lint, forge deploy, forge install.');
