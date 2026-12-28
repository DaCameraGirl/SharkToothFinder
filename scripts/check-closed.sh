#!/usr/bin/env bash
# Proves that a built app has no paid tools in it (closed), or that it has them (open).
# Usage: check-closed.sh <closed|open> <folder with the unpacked app>
set -euo pipefail
want=$1 dir=$2
bundle=$(find "$dir" \( -name main.jsbundle -o -name index.android.bundle \) | head -1)
[ -n "$bundle" ] || { echo "The app's code was not found in $dir"; exit 1; }
found=
for words in "Start Scan" "Keep in history" "Finds per month" "Tap one edge of the coin"; do
  if LC_ALL=C grep -aqF "$words" "$bundle"; then found="$found, $words"; fi
done
model=$(find "$dir" -iname "*tooth*detector*.onnx" | head -1)
echo "Paid tools: ${found:-none}. Detector: ${model:-none}"
LC_ALL=C grep -aqF "Scanning needs a membership" "$bundle" || { echo "The app's code cannot be searched"; exit 1; }
if [ "$want" = closed ]; then [ -z "$found$model" ]; else [ -n "$found" ] && [ -n "$model" ]; fi
