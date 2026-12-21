#!/usr/bin/env bash
set -euo pipefail

input="${1:-out/preview.mp4}"
if [[ ! -f "$input" ]]; then
  echo "Audio check failed: file not found: $input" >&2
  exit 2
fi

report="$(ffmpeg -hide_banner -nostats -i "$input" -filter_complex ebur128=peak=true -f null - 2>&1)"
printf '%s\n' "$report" | grep -E 'Integrated loudness:|LRA:|True peak:' | tail -n 3
lufs="$(printf '%s\n' "$report" | awk '/Integrated loudness:/ {value=$3} END {print value}')"
peak="$(printf '%s\n' "$report" | awk '/True peak:/ {value=$3} END {print value}')"
if [[ -z "$lufs" || -z "$peak" ]]; then
  echo "Audio check failed: ffmpeg did not report integrated loudness and true peak." >&2
  exit 1
fi
awk -v lufs="$lufs" -v peak="$peak" 'BEGIN {
  if (lufs < -17.5 || lufs > -14.5) {
    printf "Audio check failed: %.1f LUFS is outside -16 +/- 1.5 LU.\n", lufs
    exit 1
  }
  if (peak >= -1.5) {
    printf "Audio check failed: true peak %.1f dBTP must be below -1.5 dBTP.\n", peak
    exit 1
  }
  printf "Audio check passed: %.1f LUFS integrated, %.1f dBTP true peak.\n", lufs, peak
}'
