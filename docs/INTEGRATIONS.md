# Integrations with the Atlassian ecosystem and beyond

Kairos plugs into your tools in three ways. The first two are built in and tested; the third is a documented recipe that calls a tested endpoint.

## 1. Inside Atlassian (Forge app)

| Surface | What you get |
|---|---|
| Rovo agent + MCP server | 7 actions: triage, sourced answer, customers at risk, emerging incidents, shift handoff, reply check, similar cases |
| Jira issue panel | Triage of the open request: frustration, suggested priority, probable duplicates, relevant articles |
| Jira "Kairos" page (Apps menu) | Emerging incidents, customers at risk, shift handoff, integrity of the audit trail |
| Jira dashboard gadget | Support radar on any dashboard |
| Confluence byline | Under every page: how many support requests it helped with, helpful rate, review signal |
| Jira "Kairos" page, tab Components | Open requests, 7 and 30 day volume, frustration and recent deployments for a component |
| Loom videos in the issue panel | Loom links in a request are detected and shown with title and duration (oEmbed, fixed host, thumbnails kept only over HTTPS) |
| **Teamwork Graph connector** (`graph:connector`) | Every hour, Kairos support summaries (open critical requests, support health per component) are written to the Teamwork Graph as `atlassian:document` objects, so Rovo Search and Chat can find them. No customer identity: request keys, masked titles, counters. Permission: the whole Atlassian workspace. An admin creates the connection once in Atlassian Administration, Apps, Connected apps, Kairos, Connections |
| Triggers and schedule | Issue created / commented are ingested; Confluence pages sync hourly; audit trail anchored hourly; graph documents pushed hourly |

## 2. Outbound connectors (built in, configured by an admin)

`GET/POST/PATCH/DELETE /api/v1/integrations`, `POST /integrations/:id/test`. The configuration is verified against the service **before** it is saved, then stored encrypted (it never comes back in any response).

| Connector | Behaviour | Safety |
|---|---|---|
| **Trello** | A critical or high request creates a card at the top of the chosen list | Credentials in the `Authorization` header, never in the URL; a failing connector never blocks ticket creation, and its error is visible on the integration |
| **Statuspage** | `POST /integrations/:id/publish-incident` publishes an incident | Publishing is public: it needs an admin and `"confirm": true`, sends no subscriber notification (`deliver_notifications: false`), and is written to the audit trail |

Add another connector: create `backend/src/integrations/<tool>.js` exporting `kind`, `configSchema`, `events`, `verify` (and `wants` / `handle` for automatic events), register it in `integrations/index.js`, and allow the value in the `kind` check of the table. The core does not change.

Generic outbound events (`ticket.created`, `ticket.updated`, `ticket.resolved`, `ticket.reopened`, `ticket.churn_risk`) are also available as **signed webhooks** (`POST /api/v1/webhooks`; HMAC-SHA256 with timestamp, retries with backoff, dead-letter queue) for anything else.

## 3. Feeding Kairos from your delivery tools (recipes)

Kairos detects regressions and incidents by comparing ticket volume with your deployments. Any tool that can send an HTTP request can register a deployment with an API key (`agent` role, create it in the web app):

```
POST /api/v1/deploys
Authorization: Bearer kai_...
{ "name": "api-gateway", "version": "2.14.1", "component": "checkout" }
```

Bitbucket Pipelines (`bitbucket-pipelines.yml`, last step of the deployment):

```yaml
- step:
    name: Tell Kairos
    script:
      - >
        curl -sS -X POST "$KAIROS_URL/api/v1/deploys"
        -H "Authorization: Bearer $KAIROS_API_KEY" -H "Content-Type: application/json"
        -d "{\"name\":\"$BITBUCKET_REPO_SLUG\",\"version\":\"$BITBUCKET_BUILD_NUMBER\",\"component\":\"checkout\"}"
```

Bamboo (Script task): the same `curl`, with `${bamboo.buildNumber}` as the version.
Jira Automation: a rule with the **Send web request** action and the same URL, header and JSON body (for example on a "Released" version).

The endpoint is covered by the backend tests; the snippets themselves have not been run against Bitbucket, Bamboo or Automation.

## Not covered, and why

- **Compass**: Atlassian no longer accepts new Compass modules in Forge apps (end-of-life plan, changelog CHANGE-3132; the deploy is rejected). The useful part, per-component support health, is delivered as the Components tab of the Kairos page and as Teamwork Graph documents.
- **Loom**: there is no Loom module in Forge. Loom support is the enrichment of Loom links found in requests (above); there is no write access to Loom.
- Jira Product Discovery, Goals, Bamboo and Bitbucket modules are not implemented (Bitbucket Pipelines and Bamboo can still register deployments through the recipe above).
