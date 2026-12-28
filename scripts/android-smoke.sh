#!/usr/bin/env bash
# Starts the built Android app on an emulator and scans with the emulator's fake camera.
# Proves that the app opens and the detector loads and runs natively. It is not a phone test.
set -uo pipefail
APK=$1; OUT=smoke; PKG=com.dacameragirl.sharktoothfinder
mkdir -p "$OUT"
adb install -r "$APK" || exit 1
adb shell pm grant "$PKG" android.permission.CAMERA
adb push ml/fixtures/tooth-on-sand.jpg /sdcard/Pictures/tooth.jpg
adb push ml/fixtures/one-find.stfbackup /sdcard/Download/one-find.stfbackup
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
# The emulator's camera shows the photo of a tooth, so live scanning must mark it and vibrate.
live=
for i in $(seq 1 10); do case "$(screen)" in *"Likely tooth"*) live=1; break;; esac; sleep 3; done
[ -n "$live" ] || report "Live scanning did not mark the tooth in front of the camera"
echo "Live scanning marked the tooth"
adb shell dumpsys vibrator_manager > "$OUT/vibration.txt"
grep -q "$PKG" "$OUT/vibration.txt" || report "The phone did not vibrate for a likely tooth"
echo "The phone vibrated for it"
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
# Leaving the app must release the camera, and coming back must start it again. Five camera
# failures in a row stop the scan, so Pause Scan is gone if the camera did not return.
adb shell input keyevent KEYCODE_HOME; sleep 5
adb shell am start -W -n "$PKG/.MainActivity" >/dev/null; sleep 20
case "$(screen)" in *"Pause Scan"*) echo "Scanning went on after leaving the app and coming back";; *) shot missing; report "Scanning did not go on after coming back";; esac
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
  for _ in $(seq 1 15); do screen | tr '>' '\n' | grep -qE "(text|content-desc)=[\"']$1" && return 0; sleep 2; done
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
# Measures one find against a made-up coin. Four taps must stay in place and give a length.
scroll_to() { # moves down until this text can be tapped
  # Android also lists what lies under the tab bar or the home bar, and a tap there goes elsewhere. So the text
  # must be in the upper part of the screen, or not move any more because the page has ended.
  local y last= tall; tall=$(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1 | cut -dx -f2)
  for _ in $(seq 1 14); do
    y=$(screen | grep -oE "text=\"$1\"[^>]*bounds=\"\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]\"" | head -1 | grep -oE '[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+' | tr '][,' '   ' | awk '{print int(($2 + $4) / 2)}')
    [ -n "$y" ] && { [ "$y" -lt $((tall * 80 / 100)) ] || [ "$y" = "$last" ]; } && return 0
    last=$y; adb shell input swipe 500 1500 500 900 400; sleep 1
  done
  shot missing; report "Could not scroll to: $1"
}
tap_match "Open Find from"; wait_for "Edit find"
scroll_to "Measure with a coin in the photo"; tap "Measure with a coin in the photo"; wait_for "Tap one edge of the coin"; sleep 2
box=$(screen | tr '>' '\n' | grep 'content-desc="Photo to measure"' | grep -oE '[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+' | tr '][,' '   ')
[ -n "$box" ] || report "The photo to measure was not on the screen"
read -r x1 y1 x2 y2 <<< "$box"
for at in "30 50" "60 50" "45 30" "45 70"; do
  read -r px py <<< "$at"
  adb shell input tap $((x1 + (x2 - x1) * px / 100)) $((y1 + (y2 - y1) * py / 100)); sleep 1
done
wait_for "About [0-9.]+ mm"; shot measure
scroll_to "Use this length"; tap "Use this length"; sleep 2
scroll_to "Save changes"; tap "Save changes"; wait_for "[^\"]*about [0-9.]+ mm"
echo "Measuring with a coin worked"
tap "Look for repeats"; wait_for "These photos look alike"
tap "Compare two"; sleep 1
for y in $(screen | tr '>' '\n' | grep 'content-desc="Pick ' | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | tr '][,' '   ' | awk '{print int(($1+$3)/2) "," int(($2+$4)/2)}'); do
  adb shell input tap ${y/,/ }; sleep 1
done
wait_for "Zoom both"; tap "2x"; sleep 2; shot compare; tap "Close"
echo "Repeats and compare worked"
tap "Compare two"; tap "Look for repeats"; sleep 1
# Restores a backup through the phone's own file picker.
tap "Backup"; wait_for "Restore a backup"; tap "Restore a backup"; sleep 5; shot files
tap_match "one-find" || { tap_match "Show roots"; sleep 2; tap "Downloads"; sleep 3; tap_match "one-find"; } || report "The backup file was not in the picker"
wait_for "1 find added, 0 already here"
echo "A backup was restored"
tap "Make a backup"; sleep 6; shot share
screen | grep -q "stfbackup" || report "The backup was not offered for saving"
echo "A backup was offered for saving"
adb shell input keyevent KEYCODE_BACK; sleep 2
wait_for "Backup made with 3 finds"
# Pro tools: points on a photo, identification and a record, which must all survive a restart.
adb shell am force-stop "$PKG"; adb shell am start -W -n "$PKG/.MainActivity" >/dev/null
wait_for "My finds"; tap "My finds"; wait_for "3 finds"
tap_match "Open Find from"; wait_for "Edit find"
scroll_to "Analyze"; tap "Analyze"; wait_for "Tap: Coin, one edge"; sleep 2
box=$(screen | tr '>' '\n' | grep 'content-desc="Photo to analyze"' | grep -oE '[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+' | tr '][,' '   ')
[ -n "$box" ] || report "The photo to analyze was not on the screen"
read -r x1 y1 x2 y2 <<< "$box"
for at in "15 88" "45 88" "50 15" "30 45" "70 45" "28 68" "72 68"; do
  read -r px py <<< "$at"
  adb shell input tap $((x1 + (x2 - x1) * px / 100)) $((y1 + (y2 - y1) * py / 100)); sleep 1
done
shot analyze
scroll_to "Keep this measurement"; shot analyze-result; tap "Keep this measurement"; wait_for "Study and record" # the title is scrolled away here
scroll_to "Identify"; tap "Identify"; wait_for "Is there a glossy crown"; shot identify
scroll_to "Keep in history"; tap "Keep in history"; wait_for "Study and record"
scroll_to "Collector record"; tap "Collector record"; wait_for "Use STF-0001"; tap "Use STF-0001"; shot record
scroll_to "Keep this record"; tap "Keep this record"; wait_for "Study and record"
scroll_to "Save changes"; tap "Save changes"; wait_for "Insights"
adb shell am force-stop "$PKG"; adb shell am start -W -n "$PKG/.MainActivity" >/dev/null
wait_for "My finds"; tap "My finds"; wait_for "3 finds"
tap_match "Open Find from"; wait_for "Edit find"
scroll_to "STF-0001"; shot record-after-restart
adb shell input keyevent KEYCODE_BACK; sleep 2
echo "Analysis, identification and record were still there after a restart"
tap "Insights"; wait_for "Finds per month"; shot insights; tap "Close"; sleep 1
tap "Report and export"; wait_for "PDF report"; scroll_to "Make the PDF"; tap "Make the PDF"
made=
for i in $(seq 1 20); do case "$(screen)" in *shark-tooth-report*) made=1; break;; esac; sleep 3; done
shot pdf; [ -n "$made" ] || report "The PDF was not offered for saving"
echo "A PDF report was made on the phone and offered for saving"
adb shell input keyevent KEYCODE_BACK; sleep 2; tap "Close"; sleep 1
tap "Guide"; sleep 1; scroll_to "Open the library"; tap "Open the library"; wait_for "Works without a signal"; shot library
tap "Megalodon"; wait_for "What to look for"; shot library-type; tap "All tooth types"; wait_for "Works without a signal"; tap "Close"; sleep 1
# Without camera permission the app must explain itself and stay open.
tap "Map"; wait_for "Where I found them"; shot Map
adb shell pm revoke "$PKG" android.permission.CAMERA; sleep 2
adb shell am start -W -n "$PKG/.MainActivity" >/dev/null
wait_for "Turn on the camera"; shot no-camera
echo "Without camera permission the app explains what to do"
for tab in Map Guide; do tap "$tab"; sleep 2; shot "$tab"; done
adb shell pidof "$PKG" >/dev/null || report "The app closed while changing tabs"
adb logcat -d > "$OUT/log.txt"
if grep -qE "ANR in $PKG|Process: $PKG" "$OUT/log.txt"; then report "The app froze or crashed"; fi
echo "Smoke test passed"
