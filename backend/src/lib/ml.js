import { env } from '../config/env.js';
import { redactPII } from './text.js';

/**
 * Client of the "Kairos Brain" AI service (deployed separately, see /ml).
 *  - never blocking: short timeout, circuit breaker after 3 consecutive failures (30 s), the caller falls back to the lexical algorithm
 *  - never any personal data: every text is masked (PII) before leaving this process
 *  - authenticated by shared key (ML_API_KEY)
 */
const FAILS_TO_OPEN = 3;
const OPEN_MS = 30_000;
let fails = 0, openUntil = 0;

export const mlConfigured = () => !!env.mlUrl;
export const mlOpen = () => Date.now() < openUntil;
export const resetMlBreaker = () => { fails = 0; openUntil = 0; };
export const scrub = (s) => redactPII(String(s ?? '')).text;

/** Calls the service. Returns `null` (not an exception) if unavailable: that is the fallback contract. */
export async function mlCall(path, body, { timeoutMs = 4000, method = body === undefined ? 'GET' : 'POST' } = {}) {
  if (!env.mlUrl || mlOpen()) return null;
  try {
    const res = await fetch(`${env.mlUrl}${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(env.mlApiKey ? { authorization: `Bearer ${env.mlApiKey}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`ml ${res.status}`);
    fails = 0;
    return await res.json();
  } catch {
    if (++fails >= FAILS_TO_OPEN) openUntil = Date.now() + OPEN_MS;
    return null;
  }
}
