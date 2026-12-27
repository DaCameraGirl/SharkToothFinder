#!/usr/bin/env bash
# Starts the built Android app on an emulator and scans with the emulator's fake camera.
# Proves that the app opens and the detector loads and runs natively. It is not a phone test.
set -uo pipefail
APK=$1; OUT=smoke; PKG=com.dacameragirl.sharktoothfinder
mkdir -p "$OUT"
adb install -r "$APK" || exit 1
adb shell pm grant "$PKG" android.permission.CAMERA
adb push ml/fixtures/tooth-on-sand.jpg /sdcard/Pictures/tooth.jpg
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/tooth.jpg >/dev/null
# The emulator's own home screen sometimes freezes and its dialog covers the app.
# A freeze or crash of this app is checked in the log at the end instead.
adb shell settings put global hide_error_dialogs 1
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1
# Everything below runs without a network.
adb shell cmd connectivity airplane-mode enable
sleep 3
adb shell ping -c 1 -W 2 8.8.8.8 >/dev/null 2>&1 && { echo "The emulator is still online"; exit 1; }
echo "The emulator is offline"
adb logcat -c
adb shell am start -W -n "$PKG/.MainActivity"

report() { # keeps the whole log and prints any crash
  adb logcat -d > "$OUT/log.txt"
  echo "$1"
  echo "--- crash buffer"; adb logcat -b crash -d | tail -80
  echo "--- app messages"; grep -iE "ReactNative|onnx|libc |hermes|SoLoader|UnsatisfiedLink" "$OUT/log.txt" | tail -40
  exit 1
}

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
tap "Start Scan" || report "The scanner did not open"
sleep 30
shot scanning
screen > "$OUT/ui.xml"
adb logcat -d > "$OUT/log.txt"
grep -oE 'text="[^"]+"' "$OUT/ui.xml" | sort -u
adb shell pidof "$PKG" >/dev/null || report "The app closed"
# After repeated failures the app stops scanning and shows why, so Pause Scan disappears.
grep -q "Pause Scan" "$OUT/ui.xml" || report "Scanning did not keep running"
echo "Memory after 30 seconds of live scanning:"
adb shell dumpsys meminfo "$PKG" | grep -E "TOTAL PSS|Native Heap|Java Heap|Graphics:" | head -5
# Opens a photo of a tooth through the phone's own picker and needs the box to appear.
tap_match() { # taps the first element whose text or description matches
  local b; b=$(screen | tr '>' '\n' | grep -E "(text|content-desc)=\"$1" | head -1 | grep -oE '[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+' | tr '][,' '   ')
  [ -n "$b" ] || return 1
  set -- $b; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2))
}
tap "Pause Scan"; sleep 2
# A freshly started phone can take a minute to list new photos.
listed=
for i in $(seq 1 60); do
  case "$(adb shell content query --uri content://media/external/images/media --projection _display_name)" in *tooth.jpg*) listed=1; break;; esac
  sleep 3
done
[ -n "$listed" ] || report "The emulator never listed the test photo"
# The picker keeps its own list and does not refresh while open, so reopen it if it is empty.
chosen=
for i in $(seq 1 10); do
  tap "Photo" || report "There was no Photo button"
  sleep 6; shot picker
  tap_match "Photo taken" && { chosen=1; break; }
  adb shell input keyevent KEYCODE_BACK; sleep 5
done
[ -n "$chosen" ] || report "The photo was not in the picker"
sleep 2; tap_match "(Add|Done)" || report "The photo could not be chosen"
found=
for i in $(seq 1 20); do case "$(screen)" in *"Likely tooth"*) found=1; break;; esac; sleep 3; done
shot photo
[ -n "$found" ] || report "The tooth in the photo was not marked"
echo "The tooth in the photo was marked"
wait_for() { # waits for text or a description that starts with this
  for _ in $(seq 1 15); do screen | tr '>' '\n' | grep -qE "(text|content-desc)=\"$1" && return 0; sleep 2; done
  shot missing; report "Never appeared: $1"
}
# Saves the find twice, restarts the app and expects both, then compares them.
for n in 1 2; do
  tap_match "Look closer" || report "The marked tooth could not be opened"
  wait_for "Save to my finds"; [ $n = 1 ] && { sleep 3; shot closer; }
  tap "Save to my finds"; wait_for "Saved"
done
adb shell am force-stop "$PKG"; adb shell am start -W -n "$PKG/.MainActivity" >/dev/null
wait_for "My finds"; tap "My finds"
wait_for "2 finds on 1 day"; shot finds
echo "Both finds were still there after a restart"
tap "Look for repeats"; wait_for "These photos look alike"
tap "Compare two"; sleep 1
for y in $(screen | tr '>' '\n' | grep 'content-desc="Pick ' | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | tr '][,' '   ' | awk '{print int(($1+$3)/2) "," int(($2+$4)/2)}'); do
  adb shell input tap ${y/,/ }; sleep 1
done
wait_for "Zoom both"; tap "2x"; sleep 2; shot compare; tap "Close"
echo "Repeats and compare worked"
for tab in Map Guide; do tap "$tab"; sleep 2; shot "$tab"; done
adb shell pidof "$PKG" >/dev/null || report "The app closed while changing tabs"
adb logcat -d > "$OUT/log.txt"
if grep -qE "ANR in $PKG|Process: $PKG" "$OUT/log.txt"; then report "The app froze or crashed"; fi
echo "Smoke test passed"
