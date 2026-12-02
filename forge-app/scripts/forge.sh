#!/usr/bin/env bash
# Lance le CLI Forge avec les identifiants lus dans ~/.forge-env (HORS du depot, jamais commite) :
#   FORGE_EMAIL=votre-adresse-atlassian
#   FORGE_API_TOKEN=jeton cree sur https://id.atlassian.com/manage-profile/security/api-tokens
# Pas de trousseau de cles necessaire (indisponible sous WSL). Usage : scripts/forge.sh deploy -e development
set -euo pipefail
ENV_FILE="${FORGE_ENV_FILE:-$HOME/.forge-env}"
if [ ! -f "$ENV_FILE" ]; then echo "Fichier $ENV_FILE introuvable (voir l'en-tete de ce script)." >&2; exit 2; fi
set -a; . "$ENV_FILE"; set +a
cd "$(dirname "$0")/.."
exec npx forge "$@"
