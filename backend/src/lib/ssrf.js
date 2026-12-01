import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { env } from '../config/env.js';
import { badRequest } from './errors.js';

/**
 * Garde SSRF en deux temps :
 *  1. assertPublicUrl : controle l'URL a l'enregistrement (protocole, identifiants, IP litterale, DNS).
 *  2. safeLookup : controle les adresses AU MOMENT DE LA CONNEXION. Sans cela, un attaquant controle un DNS qui repond
 *     d'abord une IP publique (controle 1 reussi) puis 169.254.169.254 (DNS rebinding) : la connexion partirait vers
 *     les metadonnees du cloud. Ici, l'adresse validee est celle-la meme qui est utilisee.
 */
const blocked = new net.BlockList();
for (const [a, p] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) blocked.addSubnet(a, p, 'ipv4');
for (const [a, p] of [
  // Les adresses IPv4-mappees (::ffff:a.b.c.d) sont evaluees par Node contre les regles IPv4 ci-dessus : ne pas les bloquer en bloc.
  ['::', 128], ['::1', 128], ['64:ff9b::', 96], ['100::', 64], ['2001:db8::', 32], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8],
]) blocked.addSubnet(a, p, 'ipv6');

export function isPrivateIp(ip) {
  const family = net.isIPv6(ip) ? 'ipv6' : net.isIPv4(ip) ? 'ipv4' : null;
  if (!family) return true; // tout ce qui n'est pas une adresse valide est refuse
  return blocked.check(ip, family);
}

/** Option `lookup` de http(s).request : refuse la connexion si UNE des adresses resolues est interne. */
export function safeLookup(hostname, options, cb) {
  dns.lookup(hostname, { ...options, all: true }, (err, addrs) => {
    if (err) return cb(err);
    if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) return cb(Object.assign(new Error('Cible interne interdite (SSRF)'), { code: 'ESSRF' }));
    if (options?.all) return cb(null, addrs);
    return cb(null, addrs[0].address, addrs[0].family);
  });
}

export async function assertPublicUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw badRequest('URL invalide'); }
  if (!['https:', 'http:'].includes(u.protocol)) throw badRequest('Protocole non autorise');
  if (env.isProd && u.protocol !== 'https:') throw badRequest('HTTPS obligatoire');
  if (u.username || u.password) throw badRequest('Identifiants dans l\'URL interdits');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw badRequest('Cible interne interdite (SSRF)');
    return u;
  }
  const addrs = await dns.promises.lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw badRequest('Hote introuvable');
  if (addrs.some((a) => isPrivateIp(a.address))) throw badRequest('Cible interne interdite (SSRF)');
  return u;
}

/** POST sortant sans suivi de redirection, avec controle SSRF a la connexion, delai et taille de reponse bornes. */
export async function safePost(raw, { headers = {}, body = '', timeoutMs = 8000 } = {}) {
  const u = await assertPublicUrl(raw);
  const lib = u.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const req = lib.request(u, { method: 'POST', headers: { ...headers, 'Content-Length': Buffer.byteLength(body) }, lookup: safeLookup, timeout: timeoutMs, agent: false }, (res) => {
      let received = 0;
      res.on('data', (c) => { received += c.length; if (received > 64 * 1024) req.destroy(new Error('Reponse trop volumineuse')); });
      res.on('end', () => resolve({ status: res.statusCode, ok: res.statusCode >= 200 && res.statusCode < 300 }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('Delai depasse')));
    req.on('error', reject);
    req.end(body);
  });
}
