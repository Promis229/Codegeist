#!/usr/bin/env bash
set -euo pipefail

input="${1:-out/preview.mp4}"
output="${2:-out/contact-sheet.png}"
if [[ ! -f "$input" ]]; then
  echo "Contact sheet input not found: $input" >&2
  exit 2
fi
mkdir -p "$(dirname "$output")"
ffmpeg -hide_banner -loglevel error -y -i "$input" -vf "fps=2,scale=240:-1,tile=8x" -frames:v 1 "$output"
printf 'Wrote contact sheet: %s\n' "$output"
