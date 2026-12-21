#!/usr/bin/env bash
set -euo pipefail

input="${1:-out/preview.mp4}"
if [[ ! -f "$input" ]]; then
  echo "Motion audit input not found: $input" >&2
  exit 2
fi
duration="$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$input")"
limit="$(awk -v duration="$duration" 'BEGIN { value=int(duration)-2; if (value < 1) value=1; print value }')"
hashes="$(ffmpeg -hide_banner -loglevel error -i "$input" -vf 'fps=1,scale=32:18,format=gray' -f framemd5 -)"
printf '%s\n' "$hashes" | awk -F, -v limit="$limit" '
  $1 ~ /^[[:space:]]*[0-9]+[[:space:]]*$/ {
    frame = $1 + 0
    hash = $7
    gsub(/[[:space:]]/, "", hash)
    if (frame <= limit && frame == previous_frame + 1 && hash == previous_hash) {
      printf "Motion audit failed: identical one-second samples at frames %d and %d.\n", previous_frame, frame
      failed = 1
    }
    previous_frame = frame
    previous_hash = hash
    samples++
  }
  END {
    if (samples < 3) {
      print "Motion audit failed: fewer than three one-second samples."
      exit 1
    }
    if (failed) exit 1
    printf "Motion audit passed: %d samples checked; final 2 s hold excluded.\n", samples
  }
'
