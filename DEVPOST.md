## Inspiration

Support agents rarely lack knowledge. They lack the **right moment**. The answer already exists: in a Confluence article, in a ticket solved last month, in a colleague's head. It just reaches the agent ten minutes too late, after the customer has written twice and the SLA clock is almost out.

The Greeks had two words for time. *Chronos* is the clock. *Kairos* is the opportune moment. That is the whole idea of the project: a copilot that does not try to talk more, but to speak **when it matters**, and to stay silent when it does not know.

## What it does

Kairos is a support copilot for **Jira Service Management and Confluence**, in French, English and Spanish.

- **Sourced answers.** The copilot builds an answer only from sentences that already exist in your articles and past resolutions. Each sentence is cited, with a confidence ring. Under 40% confidence it says it does not know and hands over to a human.
- **Before it breaks.** An SLA breach forecast flags the tickets that will miss their deadline before they do, and an emerging-incident detector spots an abnormal spike of requests on one component.
- **Context on every request.** Tone and frustration, similar past cases, the best article, and who should take the ticket.
- **48 analyses without any LLM:** documentation gaps, stale articles, duplicate clusters, workload fairness, backlog and capacity forecasts, customer segments, churn risk.
- **A real workspace.** Team chat with channels, direct messages and replies, customers, team skills, automation rules, signed webhooks, an audit log, and instant typo-tolerant search.
- **Inside Atlassian.** One Forge app, installed on Jira and Confluence:
  - a **Rovo agent** with 7 actions, and the same 7 tools exposed through an **Atlassian MCP server**;
  - the **Kairos Copilot panel** on every Jira issue: frustration, suggested priority, similar requests already resolved, and the Confluence articles that answer it, in the user's Atlassian language (en, fr, es);
  - a **Kairos console** (Jira global page): emerging incidents, customers at risk, shift handoff, per-component insights and the integrity of the audit log;
  - a **Kairos Support Radar** dashboard gadget, and a **Confluence byline** that tells how many requests each article helped resolve;
  - Jira triggers (created, updated, commented) and a Confluence sync that keep the knowledge base current;
  - a **Teamwork Graph connector** that publishes support summaries as graph documents.
- **Isolated per site.** Every installation gets its own organization, derived from the signed Forge Invocation Token: no shared key, and a Rovo action can never read another site's data.

No data is sent to a paid LLM, and personal data is masked before anything leaves the server.

## How we built it

- **Backend:** Fastify 5 and PostgreSQL 16. Full authentication (e-mail code, Google and GitHub with PKCE, TOTP two-factor with backup codes, refresh-token rotation with theft detection), a hash-chained audit log, SSRF protection and strict isolation between organizations.
- **Intelligence:** the 48 analyses are plain algorithms that return structured codes and numbers, which the interface renders in the user's language. For incident detection we use a CUSUM control chart on the request rate per component:

  $$S_t = \max\bigl(0,\; S_{t-1} + x_t - \mu - k\bigr)$$

  An alert fires when $S_t$ crosses a threshold $h$.
- **Kairos Brain:** an open-source multilingual embedding plus lightweight models learned from the team's own requests (priority, component, resolution time, reopening risk). It runs as a separate FastAPI service on Modal, behind a circuit breaker, so nothing breaks without it.
- **Frontend:** React and Tailwind, an installable PWA with an offline fallback. A calm graphite workspace with a single cobalt accent (light and dark themes), and an interactive landing page built around a WebGL liquid-aurora background.
- **Forge:** a Rovo agent, an MCP server module, Jira triggers, an issue panel, a global page, a dashboard gadget, a Confluence byline and a Teamwork Graph connector. Every function calls the backend through `invokeRemote`, which attaches the signed Forge Invocation Token that the backend verifies against Atlassian's JWKS.
- **Delivery:** Vercel for the frontend and the API, Neon for PostgreSQL, Modal for the AI service. 201 integration tests on a real database, plus 23 for the model service.

## Challenges we ran into

- **Knowing when to shut up.** A copilot that always answers is dangerous. We made abstention a first-class feature, with a confidence built from question coverage, the number of distinct sources and article freshness.
- **One answer, one language.** Our first sourced answers mixed sentences from articles written in different languages. We rebuilt the selection so that each answer stays in the language of the question, drops titles posing as answers, and decodes HTML entities.
- **A model has to earn its place.** Each learned model is compared with simple baselines using nested cross-validation and a permutation test. If it does not beat its baseline, it is not served and the backend falls back to lexical algorithms.
- **Free-tier reality.** The AI service sleeps when idle. A cold start made early answers abstain, so we warm the service up before recording and rely on the backend fallback to lexical algorithms when it is unreachable.
- **Three languages for real.** A check run before every build fails if a language contains text from another one, and even the demo content follows the interface language.
- **A tenancy bug we caught by testing on a real site.** The panel and the console authenticated with the signed Forge token, which creates one organization per Atlassian site, while the Jira triggers and the Rovo actions used a static API key that wrote to another organization: tickets were stored where the console never looked, and any site installing the app would have read the key owner's data. We moved every function to the signed token, added a regression test for isolation between two sites, and verified the whole loop on a live Jira and Confluence site.
- **Rovo and the Teamwork Graph need Rovo on the site.** The agent, the MCP server and the graph connector are declared and deployed, but Rovo is switched off on our two trial sites, so we could not exercise the connector end to end there.

## Accomplishments that we're proud of

- An assistant that **says "I don't know"** instead of inventing, with every sentence traceable to its source.
- 48 analyses and a learned model, with **no paid API anywhere**.
- A product that is complete end to end and deployed, not a mock-up: authentication, team chat, uploads with strict checks, webhooks, an audit log.
- One backend that serves a web app, a Rovo agent, an MCP server and the Jira and Confluence surfaces, with one isolated organization per installation.
- A closed loop between Confluence and Jira: an article that answers a request is linked from the issue panel, the Confluence byline counts how many requests it helped, and a resolved Jira issue becomes the next sourced answer.

## What we learned

- In support, **timing beats volume**. A short, cited answer at the right moment is worth more than a long one later.
- Trust is a feature you design: confidence, sources and abstention make people use the suggestion.
- Evaluating a model honestly (baselines, a gate, monitoring against what agents finally decide) matters more than the model itself.
- Forge and Rovo make it possible to bring the same logic into Jira without moving the customer's data.

## What's next for Kairos: the support copilot for Jira Service Management

- Publish it on the **Atlassian Marketplace** and let teams connect their own Jira and Confluence sites in a few clicks.
- Learn from agent feedback on every suggestion, and expose it as a quality trend.
- More languages and richer channels (e-mail and chat intake) feeding the same queue.
- Deeper use of the Atlassian graph to link tickets, articles and people.

---

## Built with

Devpost accepts up to 25 tags. These are 23:

```
fastify, node.js, postgresql, react, tailwindcss, vite, atlassian-forge, rovo, jira-service-management, confluence, mcp, python, fastapi, scikit-learn, sentence-transformers, modal, vercel, neon, docker, pwa, oauth, i18n, jira
```
