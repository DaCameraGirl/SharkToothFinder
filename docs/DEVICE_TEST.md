# Test on a real phone

Status: **not run on any physical device.** Use whichever phone is available. An Android result does not count for iPhone, or the other way round.
The app version is 1.0.0 with detector 2.2.0. Purchases are off, so nothing here can cost money.

## Install on Android

No store account is needed. Android 7 or newer.

1. On the computer, take `SharkToothFinder-1.0.0-android-test.apk` (a copy of `android-test-app` from run 52168565663, built from b634d7b).
   SHA-256: `76eca71374b34edfee1a4845fce199885f62d6181e4078139b6d9f0950726c08`
2. Send it to the phone, by USB cable or through your own cloud drive.
3. Tap the file on the phone. Android asks to allow installs from that app. Allow it, then tap Install.
4. Play Protect may warn that it does not know the developer. That is expected for a test file. Install only if the file came from step 1.
5. Open Shark Tooth Finder and tap Got it.

Angela also has a copy outside this repository, with its checksum. GitHub deletes its copy on January 10, 2027. Open test apps of 1.1 are not on GitHub, because the repository is public.
Angela has one in `SharkToothFinder-release\1.1.0\private-test-not-for-sharing`, from commit d8ba07a. Lines 12a to 12e need that one.
The file is signed with a public test key, so
it must be uninstalled before a store version goes on. Uninstalling deletes the finds, so make a backup first.

## Install on iPhone or iPad

This cannot be done yet. An iPhone opens only signed apps, and the 1.0.0 archive is unsigned. It needs iOS 16.4 or newer and one of these,
both on the existing Apple developer account:

| Way | What it creates | Good for |
|---|---|---|
| **TestFlight, internal testers** (recommended) | An app record in App Store Connect, and an uploaded build. No review and nothing public | Testing the same kind of build the store gets. A build works for up to 90 days |
| Registered device | A signed file that opens only on devices registered with the Apple account. No app record | One phone, before deciding on an app record |

Angela approved preparing TestFlight on December 27, 2026. It still needs the app record and a signed build. After that: install Apple's TestFlight app on the iPhone, accept the invitation, tap Install.

## Test at home first

Write pass, fail or not tried beside each line, with the phone model and system version. About 30 minutes.

| # | Do this | It passes when |
|---|---|---|
| 1 | Tap Start Scan and refuse the camera | The app explains it and stays open. Photo still works |
| 2 | Allow the camera in the phone's settings, then scan | The live picture appears, upright and sharp |
| 3 | Scan a real shark tooth, or a printed picture of one, from 15 to 30 cm | A box marked "Likely tooth" lands on it, and the phone vibrates |
| 4 | Turn on the chime under Tune, scan again. Try Light, + and - | Sound, light and zoom work |
| 5 | Tap Snap, then tap the box | The closer look opens with the right part of the picture |
| 6 | Tap Save to my finds once | One find is saved, not two |
| 7 | Close the app fully and open it again | The find and its photo are still there |
| 8 | Airplane mode: repeat 3, 6 and 7 | Everything works the same |
| 9 | Tap Photo and choose a picture | Only the chosen picture is opened. No request for the whole photo library |
| 10 | Turn on Save location with finds, then save, with airplane mode off and then on | Location is asked for only now. Saving always finishes within about 15 seconds |
| 11 | During a scan, lock the phone, then unlock it. Do it again with a phone call | Scanning goes on, or can be started again |
| 12 | Photograph a tooth beside a US coin, save it, and measure it | The length is close to a ruler. Write both numbers down |
| 12a | Open the find, Analyze. Drag every point, use the arrows, then compare height and width with a ruler or calipers | Dragging does not scroll the page. Write all numbers down |
| 12b | Identify a tooth you already know | The right type is among those named, or the app says it cannot tell. Write down which |
| 12c | Collector record: add a number, category and two photos. Save, close the app fully, open it | Everything is still there |
| 12d | Report and export, Make the PDF, Exact places on, with one protected find | The PDF opens, is easy to read, and the protected place is missing |
| 12e | Airplane mode: open the library, a tooth type, back to all types, and a find's record | All open, and the library never closes by itself |
| 13 | My finds, Backup, Make a backup. Restore it, on another phone if possible | All finds and photos come back |
| 14 | Set the phone to its largest text | All buttons can still be read and reached |
| 15 | Try the screen reader (TalkBack or VoiceOver) on the Scanner and My finds | Buttons are read out with names that make sense |
| 16 | Scan for 15 minutes | Write down the battery percentage before and after, and whether the phone got hot |

**Stop and report** if the app closes by itself, loses a find, or asks for the microphone or contacts.

## Then the beach

This is a separate result. Passing at home, on an emulator or on a simulator says nothing about how well teeth are found on a beach.

For each spot, use confirmed teeth laid on the sand where you can count them. Fossil teeth of your own are best. Mark the area so none get lost.

| Condition | Teeth laid out | Teeth marked | Wrong marks | On what |
|---|---|---|---|---|
| Dry sand, sun | | | | |
| Dry sand, shade | | | | |
| Wet sand | | | | |
| Among shells and stones | | | | |
| Partly covered by sand | | | | |
| Small teeth, under 1 cm | | | | |
| Sand and shells with no tooth, 5 minutes | 0 | 0 | | |

- Take a photo of each spot with the phone's own camera too. They are the first real test photos on sand.
- Keep those photos private. They go in `ml/datasets/raw/`, which Git ignores. Never add them, or where they were taken, to this repository.
- One trip shows how it did that day. It is a first measurement, not proof that detection is reliable on beaches. Record the numbers in
  `DETECTOR_ACCEPTANCE.md` with the count of teeth, the phone and the conditions.
- A fully buried tooth can never be found. Do not test for it.

## Results

| Date | Phone and system | App | Home test | Beach | Notes |
|---|---|---|---|---|---|
| | | | Not run | Not run | |
