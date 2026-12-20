#!/usr/bin/env bash
# Runs the Forge CLI with the credentials read from ~/.forge-env (OUTSIDE the repository, never committed):
#   FORGE_EMAIL=your-atlassian-address
#   FORGE_API_TOKEN=token created at https://id.atlassian.com/manage-profile/security/api-tokens
# No keychain needed (unavailable under WSL). Usage: scripts/forge.sh deploy -e development
set -euo pipefail
ENV_FILE="${FORGE_ENV_FILE:-$HOME/.forge-env}"
if [ ! -f "$ENV_FILE" ]; then echo "File $ENV_FILE not found (see the header of this script)." >&2; exit 2; fi
set -a; . "$ENV_FILE"; set +a
cd "$(dirname "$0")/.."
exec npx forge "$@"
