#!/usr/bin/env bash
# The locked app on a simulator. Usage: MAESTRO=<path> ios-locked.sh <simulator id> <app> <closed|test> <picture name>
set -eo pipefail
id=$1 app=$2 mode=$3 name=$4 pkg=com.dacameragirl.sharktoothfinder
xcrun simctl boot "$id" 2>/dev/null || true; xcrun simctl bootstatus "$id" -b
xcrun simctl uninstall "$id" "$pkg" || true
xcrun simctl install "$id" "$app"
flow() { "$MAESTRO" --device "$id" test -e MODE="$mode" -e NAME="$name" "$1" 2>&1 | tee maestro.txt; return "${PIPESTATUS[0]}"; }
# Tries again only when the test tool itself did not start, as in ios-smoke.sh.
run() {
  flow "$1" && return
  grep -q "iOS driver not ready in time" maestro.txt && ! grep -q "COMPLETED" maestro.txt || exit 1
  xcrun simctl shutdown "$id"; xcrun simctl boot "$id"; xcrun simctl bootstatus "$id" -b
  flow "$1" || exit 1
}
run .maestro/locked-start.yaml
xcrun simctl terminate "$id" "$pkg" || true
python3 scripts/forge_storage.py ios "$(xcrun simctl get_app_container "$id" "$pkg" data)"
run .maestro/locked-attempts.yaml
echo "Locked app test passed ($name)"
xcrun simctl shutdown "$id"
