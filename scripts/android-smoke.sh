#!/usr/bin/env bash
# Starts the built Android app on an emulator and scans with the emulator's fake camera.
# Proves that the app opens and the detector loads and runs natively. It is not a phone test.
set -uo pipefail
APK=$1; OUT=smoke; PKG=com.dacameragirl.sharktoothfinder
mkdir -p "$OUT"
adb install -r "$APK" || exit 1
adb shell pm grant "$PKG" android.permission.CAMERA
adb logcat -c
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null

screen() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb shell cat /sdcard/ui.xml; }
tap() { # taps the first element with this exact text
  local b; b=$(screen | grep -oE "text=\"$1\"[^>]*bounds=\"\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]\"" | head -1 | grep -oE '[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+' | tr '][,' '   ')
  [ -n "$b" ] || return 1
  set -- $b; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2))
}
shot() { adb exec-out screencap -p > "$OUT/$1.png"; }

for i in $(seq 1 30); do case "$(screen)" in *"Got it"*) break;; esac; sleep 3; done
shot intro
tap "Got it"; sleep 2
shot start
tap "Start Scan" || { echo "The scanner did not open"; adb logcat -d | tail -200 > "$OUT/log.txt"; exit 1; }
sleep 30
shot scanning
screen > "$OUT/ui.xml"
adb logcat -d > "$OUT/log.txt"
grep -oE 'text="[^"]+"' "$OUT/ui.xml" | sort -u
adb shell pidof "$PKG" >/dev/null || { echo "The app closed"; grep -A30 "FATAL EXCEPTION" "$OUT/log.txt" | head -60; exit 1; }
# After repeated failures the app stops scanning and shows why, so Pause Scan disappears.
grep -q "Pause Scan" "$OUT/ui.xml" || { echo "Scanning did not keep running"; exit 1; }
for tab in "My finds" Map Guide; do tap "$tab"; sleep 2; shot "$tab"; done
adb shell pidof "$PKG" >/dev/null || { echo "The app closed while changing tabs"; exit 1; }
echo "Smoke test passed"
