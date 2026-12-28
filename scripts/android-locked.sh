#!/usr/bin/env bash
# The locked app on an emulator, without any membership: paid tools stay shut, also after forged memberships are
# written into its storage, and finds saved by version 1.0 can be opened, changed, exported and backed up.
# Usage: android-locked.sh <app.apk> <closed|test>
set -uo pipefail
APK=$1; MODE=$2; OUT=smoke; PKG=com.dacameragirl.sharktoothfinder; DATA=/data/data/$PKG
mkdir -p "$OUT"
adb root >/dev/null; adb wait-for-device; sleep 3
adb shell settings put global hide_error_dialogs 1
adb install -r "$APK" || exit 1
adb shell cmd connectivity airplane-mode enable
adb logcat -c

shot() { adb exec-out screencap -p > "$OUT/$1.png"; }
report() { shot missing; adb logcat -d > "$OUT/log.txt"; screen | grep -oE '(text|content-desc)="[^"]+"' | sort -u; echo "$1"; adb logcat -b crash -d | tail -60; exit 1; }
screen() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb shell cat /sdcard/ui.xml; }
has() { screen | tr '>' '\n' | grep -qE "(text|content-desc)=[\"']$1"; }
wait_for() { for _ in $(seq 1 20); do has "$1" && return 0; sleep 2; done; report "Never appeared: $1"; }
absent() { has "$1" && report "Must not be there: $1"; return 0; }
tap() {
  local b; b=$(screen | tr '>' '\n' | grep -E "(text|content-desc)=\"$1\"" | head -1 | grep -oE '[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+' | tr '][,' '   ')
  [ -n "$b" ] || report "Nothing to tap: $1"
  set -- $b; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); sleep 2
}
find_down() { for _ in $(seq 1 12); do has "$1" && return 0; adb shell input swipe 500 1500 500 900 400; sleep 1; done; report "Could not scroll to: $1"; }
start() { adb shell am force-stop "$PKG"; adb shell am start -W -n "$PKG/.MainActivity" >/dev/null; }

locked() { # every paid tool that can be reached without finds
  tap "Scanner"; wait_for "Scanning needs a membership"; absent "Start Scan"; absent "Photo"; absent "Snap"
  tap "Map"; wait_for "Where I found them"; find_down "Map tools"; tap "Map tools"; find_down "Discovery maps are part of Pro"; absent "Group nearby finds"
  tap "Guide"; find_down "The reference library is part of Pro"; absent "Open the library"
}

start
wait_for "Before your first scan"; shot "$MODE-intro"
if [ "$MODE" = closed ]; then find_down "Plus and Pro are not on sale yet"; else find_down "Scanning needs a membership"; fi
find_down "Got it"; tap "Got it"
locked; tap "Scanner"; shot "$MODE-scanner"
echo "A new install is locked"

adb shell am force-stop "$PKG"; sleep 1
adb shell "cat $DATA/databases/RKStorage" > /dev/null || report "The app's storage was not found"
rm -f RKStorage*; adb pull "$DATA/databases/RKStorage" . >/dev/null || report "The app's storage could not be read"
python3 scripts/forge_storage.py android RKStorage || exit 1
adb push RKStorage SecureStore.xml /data/local/tmp/ >/dev/null
owner=$(adb shell stat -c %u "$DATA" | tr -d '\r')
adb shell "rm -f $DATA/databases/RKStorage-*; cp /data/local/tmp/RKStorage $DATA/databases/RKStorage; mkdir -p $DATA/shared_prefs; cp /data/local/tmp/SecureStore.xml $DATA/shared_prefs/SecureStore.xml; chown -R $owner:$owner $DATA/databases $DATA/shared_prefs; restorecon -RF $DATA"
start; wait_for "My finds"
tap "My finds"; wait_for "2 finds on 1 day"   # so the planted storage really was read
locked
adb shell am start -W -a android.intent.action.VIEW -d "'sharktoothfinder://pro?tier=pro&EXPO_PUBLIC_BILLING=private'" "$PKG" >/dev/null; sleep 3
locked; tap "Scanner"; shot "$MODE-after-attempts"
echo "Forged memberships and a made-up link opened nothing"

tap "My finds"; wait_for "2 finds on 1 day"
tap "Compare two"; wait_for "Comparing needs a membership"; tap "Compare two"
tap "Look for repeats"; wait_for "Comparing needs a membership"; tap "Look for repeats"
tap "Insights"; wait_for "Insights are part of Pro"; absent "Finds per month"; tap "Close"
tap "Open Find 0[^\"]*"; wait_for "Edit find"; absent "Measure with a coin"; find_down "STF-0007"; find_down "Collector records are part of Pro"; shot "$MODE-find"
absent "Identify"; absent "Collector record\""
adb shell input keyevent KEYCODE_BACK; sleep 2
tap "Add to favorites"; wait_for "Remove from favorites"
start; wait_for "My finds"; tap "My finds"; wait_for "Remove from favorites"
echo "Finds from version 1.0 were taken over, a change was kept"
tap "Report and export"; wait_for "PDF report"; find_down "PDF reports are part of Pro"; absent "Make the PDF"
find_down "Save a table"; tap "Save a table \(CSV\)"; sleep 4; shot "$MODE-export"
screen | grep -q "shark-teeth-" || report "The table was not offered for saving"
adb shell input keyevent KEYCODE_BACK; sleep 2; find_down "The table is ready"
adb shell input keyevent KEYCODE_BACK; sleep 2
tap "Backup"; wait_for "Make a backup"; tap "Make a backup"; sleep 6
screen | grep -q "stfbackup" || report "The backup was not offered for saving"
adb shell input keyevent KEYCODE_BACK; wait_for "Backup made with 2 finds"
echo "Finds can be exported and backed up"

tap "Plans"; sleep 3; shot "$MODE-plans"
absent "Try Plus free"; absent "Get Plus"
if [ "$MODE" = closed ]; then
  wait_for "Planned price in the United States"; absent "Restore purchases"
else
  find_down "Restore purchases"; tap "Restore purchases"; sleep 5
  for _ in $(seq 1 8); do adb shell input swipe 500 900 500 1500 200; done
  find_down "(The store did not respond|No active membership was found)"
fi
adb shell pidof "$PKG" >/dev/null || report "The app closed"
adb logcat -d > "$OUT/log.txt"
grep -qE "ANR in $PKG|Process: $PKG" "$OUT/log.txt" && report "The app froze or crashed"
echo "Locked app test passed ($MODE)"
