#!/usr/bin/env bash
# Runs one test flow on one simulator. Usage: MAESTRO=<path> ios-smoke.sh <simulator id> <flow.yaml>
set -eo pipefail
id=$1 flow=$2
xcrun simctl list devices | grep "$id"
xcrun simctl boot "$id"; xcrun simctl bootstatus "$id" -b
# Adding a photo sometimes hangs on a new simulator, so give each try two minutes.
for i in 1 2 3; do
  perl -e 'alarm 120; exec @ARGV' xcrun simctl addmedia "$id" ml/fixtures/tooth-on-sand.jpg && break
  [ "$i" = 3 ] && { echo "The simulator would not take the test photo"; exit 1; }
  xcrun simctl shutdown "$id"; xcrun simctl boot "$id"; xcrun simctl bootstatus "$id" -b
done
xcrun simctl install "$id" "${APP:-$(ls -d ios/build/Build/Products/Release-iphonesimulator/*.app)}"
smoke() { "$MAESTRO" --device "$id" test "$flow" 2>&1 | tee maestro.txt; return "${PIPESTATUS[0]}"; }
# Tries again only when the test tool itself did not start. A failed step in the app fails the job at once.
smoke || {
  grep -q "iOS driver not ready in time" maestro.txt && ! grep -q "COMPLETED" maestro.txt || exit 1
  echo "The test tool did not start. Restarting the simulator for one more try."
  xcrun simctl shutdown "$id"; xcrun simctl boot "$id"; xcrun simctl bootstatus "$id" -b
  smoke
}
xcrun simctl shutdown "$id" # frees memory for the next simulator
