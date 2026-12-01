import crypto from 'node:crypto';
import { env } from '../config/env.js';

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
export const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest('hex');

export function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

// ---------- Chiffrement au repos : trousseau de cles, sous-cle par usage, rotation sans interruption ----------
/** Empreinte publique d'une cle (identifiant de cle) : ne revele rien de la cle elle-meme. */
export const keyId = (key) => crypto.createHash('sha256').update('kairos-kid').update(key).digest('hex').slice(0, 8);

const primary = { id: keyId(env.encryptionKey), key: env.encryptionKey };
const keyring = new Map([[primary.id, primary.key], ...env.previousEncryptionKeys.map((k) => [keyId(k), k])]);

/** Sous-cle propre a chaque usage (HKDF) : un secret TOTP ne peut jamais etre dechiffre comme un secret de webhook. */
const subKey = (key, context) => Buffer.from(crypto.hkdfSync('sha256', key, Buffer.alloc(0), `kairos/${context}`, 32));

/**
 * AES-256-GCM, format v2 : v2.<kid>.<iv>.<tag>.<ciphertext> (base64url).
 * `context` (ex. "totp", "webhook", "pii") derive la sous-cle ET authentifie le contexte (AAD).
 * Un blob copie d'une colonne a une autre est donc rejete : le dechiffrement echoue.
 */
export function encrypt(plain, context = 'default') {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', subKey(primary.key, context), iv);
  c.setAAD(Buffer.from(`${primary.id}|${context}`));
  const ct = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return ['v2', primary.id, iv.toString('base64url'), c.getAuthTag().toString('base64url'), ct.toString('base64url')].join('.');
}

function open(key, iv, tag, ct, { subkey, aad }) {
  const d = crypto.createDecipheriv('aes-256-gcm', subkey ? subKey(key, subkey) : key, Buffer.from(iv, 'base64url'));
  if (aad) d.setAAD(Buffer.from(aad));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]).toString('utf8');
}

export function decrypt(blob, context = 'default') {
  const parts = String(blob).split('.');
  if (parts[0] === 'v2' && parts.length === 5) {
    const [, kid, iv, tag, ct] = parts;
    const key = keyring.get(kid);
    if (!key) throw new Error(`cle de chiffrement inconnue (${kid}) : ajouter l'ancienne cle a ENCRYPTION_KEYS_PREVIOUS`);
    return open(key, iv, tag, ct, { subkey: context, aad: `${kid}|${context}` });
  }
  if (parts[0] === 'v1' && parts.length === 4) { // ancien format : cle brute, sans contexte. Lisible, mais re-chiffre par la rotation.
    const [, iv, tag, ct] = parts;
    let last;
    for (const key of keyring.values()) {
      try { return open(key, iv, tag, ct, {}); } catch (e) { last = e; }
    }
    throw last;
  }
  throw new Error('format chiffre inconnu');
}

/** Vrai si le blob n'est pas deja chiffre avec la cle principale et le format courant (a re-chiffrer). */
export const needsRotation = (blob) => !String(blob).startsWith(`v2.${primary.id}.`);
export const currentKeyId = () => primary.id;

// ---------- TOTP (RFC 6238) ----------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf) {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(str) {
  let bits = 0, value = 0;
  const out = [];
  for (const ch of str.replace(/=+$/, '').toUpperCase()) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error('base32 invalide');
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

export const newTotpSecret = () => base32Encode(crypto.randomBytes(20));

export function totpAt(secretB32, timeMs = Date.now(), step = 30, digits = 6) {
  const counter = Math.floor(timeMs / 1000 / step);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', base32Decode(secretB32)).update(buf).digest();
  const off = h[h.length - 1] & 0xf;
  const code = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(code % 10 ** digits).padStart(digits, '0');
}

/** Accepte la fenetre courante +/- 1 pas (derive d'horloge). */
export function verifyTotp(secretB32, token, timeMs = Date.now()) {
  if (!/^\d{6}$/.test(String(token))) return false;
  for (const drift of [-1, 0, 1]) {
    if (safeEqual(totpAt(secretB32, timeMs + drift * 30000), token)) return true;
  }
  return false;
}

export const newRecoveryCodes = (n = 8) =>
  Array.from({ length: n }, () => crypto.randomBytes(5).toString('hex').match(/.{5}/g).join('-'));

// ---------- Chaine de hachage du journal d'audit ----------
/** JSON canonique (cles triees recursivement) : indispensable car jsonb reordonne les cles a la relecture. */
export function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}

export function chainHash(prevHash, record) {
  return sha256(`${prevHash ?? 'GENESIS'}|${canonical(record)}`);
}

export const pkce = {
  verifier: () => crypto.randomBytes(32).toString('base64url'),
  challenge: (v) => crypto.createHash('sha256').update(v).digest('base64url'),
};
