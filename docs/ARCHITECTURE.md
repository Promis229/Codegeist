# Kairos: architecture

Kairos is a support copilot that lives **inside** the Atlassian tools the support team already uses. This page explains how the pieces fit, why they are split this way, and how to extend them without touching the core.

## Overview

```
 Jira / JSM / Confluence / Rovo (Atlassian cloud)
        │  Forge app (forge-app/)                       runs on Atlassian, declared egress only
        │   ├─ rovo:agent + rovo:mcp      7 actions     (also exposed to external MCP clients)
        │   ├─ jira:issuePanel            per-issue triage
        │   ├─ jira:globalPage            Kairos console (incidents, churn risk, handoff, integrity)
        │   ├─ jira:dashboardGadget       support radar on any dashboard
        │   ├─ confluence:contentBylineItem  "this page helped N requests" under every page title
        │   ├─ triggers                   issue created / commented  → ingestion
        │   └─ scheduled                  hourly: Confluence → knowledge base, audit anchoring
        ▼  Forge Invocation Token (RS256) or scoped API key
 API  (backend/, Fastify 5 + PostgreSQL)   serverless on Vercel, or Docker
        ├─ auth/         sessions, API keys, OAuth, Forge token verification
        ├─ modules/      one file per bounded area, registered in modules/index.js
        ├─ lib/          pure helpers: crypto, audit chain, SSRF guard, PII shield, rate-limit store
        └─ db/migrations ordered, transactional, advisory-locked SQL files
        ▼  masked text only
 AI service (ml/, optional)  classification, embeddings, answer ranking
 Web app (frontend/)         React, fr / en / es
```

## Design rules (what keeps it evolvable)

1. **Everything is a module behind a registry.** A new capability is one file in `backend/src/modules/` plus one line in `modules/index.js`. Modules reuse each other only through exported functions (for example `searchKb`, `createTicket`), never through routes, and share helpers through `lib/`.
2. **`lib/` is pure and tested in isolation.** `crypto`, `audit`, `ssrf`, `text` (PII, lexical search), `ratelimit-store` have no HTTP knowledge and no hidden global state.
3. **The database is the only shared state**, and migrations are append-only SQL: `009_security_hardening.sql` was added without touching earlier ones. Serverless instances are disposable, so nothing important lives in memory (rate limits, webhook leases and audit locks are all in PostgreSQL).
4. **The AI service is optional.** Every smart feature has a lexical fallback; the product works with the service down (`lib/ml.js` has a circuit breaker).
5. **One backend, many surfaces.** The Rovo agent, the MCP server, the Jira panel, the console and the web app call the same endpoints. A new Atlassian surface is a thin UI over an existing route.
6. **Tenant is derived, never supplied.** `req.auth.orgId` comes from the verified token (session, API key or Forge cloud id). No route accepts an organisation id from the client.
7. **Secrets are versioned.** Encrypted values carry their key id; rotation is an operation, not a migration project (see `docs/SECURITY.md`).

## How to add things

| I want to… | Do this |
|---|---|
| Add an API capability | Create `backend/src/modules/<name>.js` exporting a Fastify plugin; register it in `modules/index.js`; add a test; if it stores a secret, add its column to `ENCRYPTED_COLUMNS` in `lib/rotate.js` |
| Add a stored secret | `encrypt(value, '<context>')` / `decrypt(blob, '<context>')`: the context isolates it from every other secret |
| Add a Jira / Confluence surface | Add a module block in `forge-app/manifest.yml`, a resource entry, and a file in `forge-app/src/frontend/` that calls `remote('/your/route')`; run `node scripts/validate-manifest.mjs` |
| Add a Rovo action | Add `action:` + function in the manifest, an exported function in `forge-app/src/index.js` that validates its inputs (they come from an LLM), and list it under both `rovo:agent.actions` and `rovo:mcp.tools` |
| Add an outbound integration | Emit an event with `emit(orgId, 'event.name', payload)`; customers subscribe through signed webhooks. A first-party connector is a webhook consumer, so it needs no core change |
| Add a language | Add the dictionary in `frontend/` (checked by `npm run i18n:check`) and in `forge-app/src/frontend/shared.js` |

## Atlassian ecosystem coverage

| Atlassian product | Status | How |
|---|---|---|
| Jira / Jira Service Management | Integrated | Issue panel, console page, dashboard gadget, issue created / commented triggers feeding the ingestion pipeline |
| Confluence | Integrated | Hourly page sync into the knowledge base (cited sources), byline showing real usage and review signal |
| Rovo (agent, MCP) | Integrated (agent activation depends on the site having Rovo Studio) | `rovo:agent` with 7 actions, `rovo:mcp` exposing the same tools |
| Forge platform | Integrated | Remote backend, Forge storage for the external audit anchor, declared egress, scoped permissions |
| Atlassian Guard / Admin | Respected, not extended | Permissions are the minimum read scopes; admin enables the MCP exposure |
| Teamwork Graph | Integrated (deployed, accepted by Forge; the data flow still has to be confirmed end to end once an admin creates the connection) | `graph:connector` pushes hourly `atlassian:document` summaries (no customer identity, workspace-wide permission) so Rovo Search can find them |
| Statuspage, Trello | Integrated (outbound connectors) | Verified, encrypted configuration; Trello card on critical requests; Statuspage incident on explicit admin confirmation. Tested against simulated services, not against the live products |
| Bitbucket Pipelines, Bamboo, Jira Automation | Recipes | They register deployments through `POST /deploys` (tested endpoint); the CI snippets are in `docs/INTEGRATIONS.md` and have not been run in those products |
| Loom | Enrichment only | Loom links in requests are resolved (title, duration); Forge has no Loom module |
| Compass | Not possible | Atlassian rejects new Compass modules (end-of-life plan); per-component health is a tab of the Jira console instead |

## Decisions

- **Forge Remote instead of Forge-only compute.** The analysis needs a database, a language model and long-lived indexes; Forge functions are short and stateless. Forge stays the secure front door (egress declared, tokens signed by Atlassian).
- **PostgreSQL for everything** (data, rate limits, locks, queues) rather than adding Redis: one dependency to secure, back up and rotate, and serverless-friendly.
- **Two layers of tenant isolation**: the application scopes every query by the organisation taken from the verified token (proven by an every-GET-route test), and PostgreSQL row-level security enforces the same boundary in the database when `RLS_ENFORCE=true` (proven by `test/rls.test.js`). The tenant context travels in an `AsyncLocalStorage` set once after authentication, so no route can choose its tenant.
- **External audit anchor in Forge storage.** The only place that is both outside our database and already trusted by the customer is their Atlassian site.
