# Checkpoint

Updated 2026-12-26.

## Milestone 1: native foundation

Before this milestone, detection returned nothing on iOS and Android because pixels were only read on web.

Done:

- Expo SDK 52 to 58, for Google Play target API 36 and Apple's Xcode 26 minimum.
- Photo and live detection code for iOS and Android.
- Boxes are placed correctly over cropped previews, letterboxed photos and mirrored webcams.
- Each candidate is measured on its own pixels only.
- Boxes hold through brief misses. Each track alerts once. The chime works on phones.
- Zoom, light, photo capture, sensitivity, camera error recovery, and a Settings link when camera access is blocked.
- Saved photos are copied out of temporary storage. Storage errors can no longer overwrite a collection.
- The generated Android config had lost the camera permission and the iOS config declared background audio. Both are fixed and checked by `npm run check:native`.

Verified: automated checks in AGENTS.md, with a simulated camera in a browser.

**Not verified on any phone:** native detection, speed, battery use, picture orientation when the phone points straight down, torch, chime, haptics.

## Known detection limits

- Light-colored teeth are mostly not proposed as candidates.
- Species suggestions appear even when there is too little evidence.
- No labeled real beach photos exist yet, so accuracy is unknown.

## Next

1. Detection: light teeth, an "insufficient evidence" result, real photo evaluation.
2. Collection: photos, editing, search, favorites, statistics, export and backup.
3. Inspection tools, map, reference library, onboarding, settings, visual identity.
4. Website, pricing proposal, purchases, store materials.

## Needed from the owner

- Beach photos, including ones without teeth, in `ml/datasets/raw/dec04_2026/` (ignored by Git).
- An Expo sign-in or another approved way to build signed apps. This HP has no Android SDK or Java.
- A phone for device testing.
- The website hostname `sharktoothfinder.compassultra.com` added in Cloudflare at deployment.
