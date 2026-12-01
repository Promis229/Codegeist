# Security policy

## Reporting a vulnerability

Please **do not open a public issue**. Report privately through GitHub:
<https://github.com/Promis229/Codegeist/security/advisories/new>

Include the affected route or file, the steps to reproduce, and the impact you observed. You will get an acknowledgement within 72 hours.

## Scope

In scope: the API (`backend/`), the web app (`frontend/`), the Forge app (`forge-app/`), the AI service (`ml/`).
Out of scope: denial of service by volume, findings that require a compromised administrator, third-party services (Atlassian, Vercel, Neon, Modal).

## What protects the data

See [`docs/SECURITY.md`](docs/SECURITY.md): controls, the test that proves each one, secret rotation procedure, and known gaps.
