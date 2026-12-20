import crypto from 'node:crypto';
import { one, query, tx } from '../db/pool.js';
import { hmac, safeEqual } from '../lib/crypto.js';
import { env } from '../config/env.js';
import { AppError, badRequest } from '../lib/errors.js';
import { sendMail } from '../lib/mailer.js';

const MAX_ATTEMPTS = 5;
const TTL_MIN = 15;
const RESEND_COOLDOWN_SEC = 60;

const hashCode = (userId, code) => hmac(env.jwtSecret, `emailcode|${userId}|${code}`);

/** Generates and sends a 6-digit code. Invalidates the previous codes. Enforces a delay between two sends. */
export async function sendVerificationCode(user) {
  const last = await one('SELECT created_at FROM email_verifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1', [user.id]);
  if (last && Date.now() - new Date(last.created_at).getTime() < RESEND_COOLDOWN_SEC * 1000) {
    throw new AppError(429, 'too_soon', `Please wait ${RESEND_COOLDOWN_SEC}s before requesting another code`);
  }
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  await tx(async (db) => {
    await db.query('UPDATE email_verifications SET used_at = now() WHERE user_id=$1 AND used_at IS NULL', [user.id]);
    await db.query(
      `INSERT INTO email_verifications(user_id, code_hash, expires_at) VALUES ($1,$2, now() + make_interval(mins => $3))`,
      [user.id, hashCode(user.id, code), TTL_MIN],
    );
  });
  await sendMail({
    to: user.email,
    subject: 'Your Kairos confirmation code',
    text: `Your confirmation code is ${code}. It expires in ${TTL_MIN} minutes. If you did not make this request, ignore this message.`,
  });
}

/** Checks the code (max 5 attempts, single use). Marks the e-mail as confirmed. */
export async function confirmVerificationCode(user, code) {
  // IMPORTANT: we NEVER throw inside the transaction, otherwise the ROLLBACK would undo the
  // attempt counter (and make brute force unlimited). We return a status, then throw after COMMIT.
  const outcome = await tx(async (db) => {
    const v = await db.one(
      `SELECT * FROM email_verifications WHERE user_id=$1 AND used_at IS NULL ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
      [user.id],
    );
    if (!v || new Date(v.expires_at) < new Date()) return 'expired';
    if (v.attempts >= MAX_ATTEMPTS) {
      await db.query('UPDATE email_verifications SET used_at = now() WHERE id=$1', [v.id]); // code brule
      return 'too_many';
    }
    if (!safeEqual(hashCode(user.id, code), v.code_hash)) {
      await db.query('UPDATE email_verifications SET attempts = attempts + 1 WHERE id=$1', [v.id]);
      return 'wrong';
    }
    await db.query('UPDATE email_verifications SET used_at = now() WHERE id=$1', [v.id]);
    await db.query('UPDATE users SET email_verified = true WHERE id=$1', [user.id]);
    return 'ok';
  });
  if (outcome === 'expired') throw new AppError(400, 'code_expired', 'Code expired or missing, request a new one');
  if (outcome === 'too_many') throw new AppError(429, 'too_many_attempts', 'Trop d\'essais, demandez un nouveau code');
  if (outcome === 'wrong') throw new AppError(400, 'invalid_code', 'Code incorrect');
  return true;
}

export const hasPendingCode = (userId) =>
  query('SELECT 1 FROM email_verifications WHERE user_id=$1 AND used_at IS NULL AND expires_at > now()', [userId]).then((r) => r.rowCount > 0);
