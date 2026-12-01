# Kairos : data security

This document lists what protects customer data, **where each control lives in the code**, and **which test proves it**.
Nothing here is aspirational: every row points to a file and a test. Known gaps are listed at the end.

## Threat model (short)

| Asset | Threat | Main controls |
|---|---|---|
| Support tickets and customer identities | Cross-tenant read (organisation A reads B) | Every query is scoped by `org_id`; org derived from the verified token, never from the request. Automated cross-tenant test. |
| Personal data inside tickets (emails, phones, cards) | Leak to a third-party AI service or to logs | PII shield: masked at ingestion, reversible only by an admin, with a reason, audited. Text is masked again before it leaves for the AI service. |
| Secrets at rest (TOTP seeds, webhook secrets, PII vault) | Database dump | AES-256-GCM, per-purpose HKDF sub-keys, key id in every blob, rotation script. |
| Audit trail | Insider or attacker rewrites history | Hash chain + append-only database triggers + **external anchor in Atlassian-hosted Forge storage**. |
| Outbound webhooks | SSRF toward cloud metadata / internal network | URL check at registration **and** address check at connect time (DNS-rebinding proof). |
| Login | Credential stuffing, brute force | Argon2id, account lockout, rate limit **shared across serverless instances**. |
| Forge calls | Forged calls pretending to come from Jira | RS256 Forge Invocation Token verified against Atlassian's JWKS, audience pinned to our app id. |

## Controls and proofs

| Control | Code | Test |
|---|---|---|
| Tenant isolation: another organisation sees no data on any parameterless GET route, and cannot read, patch, delete or comment by id | `org_id` in every query; `req.auth.orgId` from token | `test/security.test.js` « Isolation entre organisations » (enumerates every registered GET route) |
| **Database-enforced tenant isolation (row-level security)**: with `RLS_ENFORCE=true`, every authenticated request runs under the restricted role `kairos_app`, limited by policy to its own organisation. A query that forgets `WHERE org_id` still sees only its tenant; cross-tenant INSERT, UPDATE and DELETE are refused. A test fails if a new table with `org_id` has no policy | `src/db/migrations/011_row_level_security.sql`, `src/db/tenant.js`, `src/db/pool.js` | `test/rls.test.js`, and the whole suite via `npm run test:rls` |
| Connector secrets (Trello, Statuspage) encrypted with their own context, verified before saving, never returned; public Statuspage incidents require admin + explicit confirmation + audit entry | `src/integrations/`, `src/modules/integrations.js` | `test/integrations.test.js` |
| Encryption at rest, format `v2.<key id>.<iv>.<tag>.<ciphertext>`; context binding (a blob copied to another column is rejected); tamper detection | `src/lib/crypto.js` | « Chiffrement au repos » |
| Key rotation with no downtime: `ENCRYPTION_KEY` (new) + `ENCRYPTION_KEYS_PREVIOUS` (old, read-only), then `node scripts/rotate-keys.mjs --apply` | `src/lib/rotate.js`, `scripts/rotate-keys.mjs` | « Script de rotation » and « rotation : une nouvelle cle principale... » |
| Session token secret rotation: `JWT_SECRET_PREVIOUS` is accepted for verification only until tokens (15 min) expire | `src/auth/tokens.js` | `test/api.test.js` |
| Short access tokens (15 min), refresh tokens opaque, hashed, rotated, family revoked on reuse; role re-read from the database on every request (revocation is immediate) | `src/auth/tokens.js`, `src/auth/plugin.js` | `test/api.test.js` |
| Argon2id passwords, constant-time dummy verify on unknown users, TOTP (RFC 6238) with recovery codes, lockout after 5 failures | `src/auth/password.js`, `src/auth/routes.js` | `test/api.test.js` |
| PII shield: masking at ingestion, encrypted vault, admin-only reveal with mandatory reason, rate limited and audited | `src/lib/text.js`, `src/modules/tickets.js`, `src/modules/intelligence.js` | `test/api.test.js`, `test/ml.test.js` |
| Audit log: hash chain per organisation, verification endpoint | `src/lib/audit.js` | `test/api.test.js` |
| Audit log append-only **in the database** (UPDATE, DELETE, TRUNCATE rejected by trigger) | `src/db/migrations/009_security_hardening.sql` | « Journal d'audit : ajout seul » |
| **External anchoring**: every hour the Forge app stores the chain head in Forge storage, then checks the previous anchor is still a prefix of history. A rewrite is detected **even when the attacker recomputes a perfectly valid chain** | `src/lib/audit.js` (`auditAnchor`, `attestAnchor`), `forge-app/src/index.js` (`anchorAudit`) | « detecte une reecriture d'historique MEME avec une chaine recalculee proprement » |
| SSRF: protocol, credentials, literal IP and DNS checked at registration; addresses re-checked **at connection time** (`lookup` hook), no redirects, bounded response | `src/lib/ssrf.js` | « Garde SSRF » |
| Webhooks signed with HMAC-SHA256 and a timestamp (5-minute replay window), retried with backoff, dead-letter queue | `src/modules/webhooks.js` | `test/api.test.js` |
| Webhook delivery is **leased atomically** (no double delivery across serverless instances) | `src/modules/webhooks.js` (`deliverDue`) | « une livraison n'est prise que par un seul worker » |
| Rate limiting shared across instances (PostgreSQL) on login, registration, OAuth, PII reveal and export; in-memory elsewhere; degrades to local counting if the database is down | `src/lib/ratelimit-store.js` | « Limiteur de debit partage » |
| Forge Invocation Token: RS256 only, issuer and audience pinned (`FORGE_APP_ID` mandatory in production) | `src/auth/forge.js` | `test/api.test.js` |
| Strict input validation (zod) on every route; body limit 1 MiB; uploads checked by signature, not by declared type | route modules, `src/lib/upload.js` | `test/upload.test.js` |
| HTTP hardening: CSP `default-src 'none'`, HSTS, no-referrer, CORP, CORS allow-list, no secrets in logs (authorization and cookie redacted) | `src/app.js` | `test/api.test.js` |
| Terms and privacy consent recorded at sign-up | `src/auth/service.js` | `test/api.test.js` |

## Data flow and minimisation

1. Jira / Confluence content reaches Kairos only through the Forge app (read scopes: `read:jira-work`, `read:confluence-content.all`, `read:page:confluence`; storage scope `storage:app` for the audit anchor).
2. Ticket text is masked (emails, phone numbers, bank cards with Luhn check, IBAN, IP addresses, API keys and tokens, French social security numbers) **before** it is stored for analysis and **before** it is sent to the optional AI service (`src/lib/ml.js`).
3. The Rovo agent and MCP tools return analysis results, not raw customer records.
4. Egress is declared in the Forge manifest (`permissions.external.fetch.backend`): the app can call only our API host.

## Rotating secrets

**Encryption key** (stored secrets):
1. `openssl rand -hex 32` gives the new key.
2. Set `ENCRYPTION_KEY=<new>` and `ENCRYPTION_KEYS_PREVIOUS=<old>`; deploy. Old data stays readable.
3. `node scripts/rotate-keys.mjs` (dry run), then `node scripts/rotate-keys.mjs --apply`.
4. When the report shows `remaining: 0`, remove `ENCRYPTION_KEYS_PREVIOUS`.

**Session secret**: set `JWT_SECRET=<new>` and `JWT_SECRET_PREVIOUS=<old>`; deploy; remove the old one after 15 minutes.

**Forge API key** used by actions: create a new key, `forge variables set --encrypt KAIROS_API_KEY <new>`, redeploy, revoke the old key.

## Reporting a vulnerability

See [`SECURITY.md`](../SECURITY.md).

## Known gaps (stated plainly)

- **Row-level security is opt-in** (`RLS_ENFORCE=true`, off by default). The policies and the restricted role exist after migration 011, and the whole test suite passes with enforcement on (`npm run test:rls`), but a deployment only benefits once the flag is set **and** the migration managed to create the `kairos_app` role (it needs the right to create roles; check `SELECT 1 FROM pg_roles WHERE rolname='kairos_app'`). Until then, isolation rests on application code, proven by the cross-tenant test.
- Under RLS, authentication tables (`orgs`, `memberships`, `api_keys`) and `audit_log` are deliberately outside the policy: they are read before the organisation is known. The webhook worker runs outside any tenant context because it serves all organisations.
- The audit anchor protects history from the moment the Forge app is installed and running; entries written before the first anchor are protected by the chain and the append-only trigger only.
- A database superuser can disable the append-only trigger. This is by design detectable (chain + external anchor), not preventable.
- The optional AI service receives masked text; masking is pattern-based and can miss unusual formats.
- Backups, database-at-rest encryption and network isolation are provided by the hosting platform (Neon, Vercel), not by this repository.
