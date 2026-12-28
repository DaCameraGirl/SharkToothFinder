# Shark Tooth Finder: agent guide

Expo SDK 58, React Native, TypeScript. One codebase for iOS, Android and web.
Current state and next steps are in `docs/CHECKPOINT.md`. Website deployment, phone testing, store files and rollback are in `docs/RELEASE.md`. The exact commits, packages and checksums of the
current release are in `docs/release-manifest.json`. Ownership is recorded in
the private CheetahCloud-CICD register (record HP-10).

## Rules

- Never claim the app detects buried teeth. It sees surface-visible or partly exposed teeth only.
- Never state an accuracy figure without a labeled evaluation behind it. Drawn test images are regression tests, not accuracy evidence.
- Always say whether a camera result came from a simulated camera or a real device. Emulator, simulator and physical device are separate results.
- Beach photos, EXIF, and locations never go into Git. The repository is public.
- Phones and browsers use different files for pixels, live frames and photo storage: `name.native.ts` and `name.ts`. Change both.
- Photos are stored as references. Use `photoStore` to save, show and delete them.
- Existing collections must keep loading. New `CollectionEntry` fields need a default for older entries.
- The HP has little free memory. Run one build at a time.
- The detector is `src/cv/neuralDetector.ts` with the model in `assets/model/`. `hybridDetector.ts` is the old one, kept for comparison only.
- Choose models and thresholds on the `val_` photo sets. Look at the `test_` sets once, for a finished model.
- Training scenes and the pictures made by `conditions.py` are composites. Never report them as accuracy.
- Never train or tune on `ml/benchmark/acceptance.json`. Its photos have been looked at, so the next detector needs new ones.
- `patches/` fixes the detector runtime for both phones and raises the priority of iPhone photo loading. If either version changes, redo the patch and rerun the native builds. Expo modules are precompiled on iOS, so a patched one must be listed under `expo.autolinking.ios.buildFromSource` in `package.json`.
- The web address prefix is set only by `npm run build:web`. In a phone build it breaks iOS.
- **Paid tools stay locked in everything public** (Angela, December 28, 2026). No free plan, no public preview. A build without a setting is `closed`: `metro.config.js` replaces `@/paid` with an empty file, so the paid tools, the library and the detector are not in it. Import a paid tool only through `@/paid`, list it in `src/paid/tools.ts`, and handle `null`.
- `EXPO_PUBLIC_BILLING=private` opens everything and `test` enforces memberships. Both are for our own machines, phones and CI. This repository and its artifacts are public, so never upload, publish or link an app or web build made with either. Only the folder `dist` is published.
- Purchases stay off. No setting for real sales exists. Adding one, real payments and store submission each need Angela's final approval, after the sandbox list in `docs/BILLING_SETUP.md` has passed.
- A membership counts only when the store's signature was checked, and is remembered only in the phone's protected storage (`protectedStore.native.ts`). Every save goes through `saveRules.ts`. Saved finds always stay open, editable and exportable: opening, editing, table and data export, backup, restore and delete never ask for a membership.
- Version 1.0.0 is tag `app-1.0.0`. Never move it or delete its packages. Its web version has a free scanner, so do not put it back on GitHub Pages. See "Go back" in `docs/RELEASE.md`.
- Use Angela's existing Apple and Google developer accounts, never new ones. Keep this app's identifiers, keys and records separate from Marisela's Market, and never revoke the shared Apple certificate. See `docs/STORE_ACCOUNTS.md`.
- Physical-device steps and results go in `docs/DEVICE_TEST.md`. A home test, emulator or simulator is never proof of beach reliability.
- Creator credit, everywhere it appears: "Created by Angela Hudson Nelson, Founder & Creator, DaCameraGirl Studios". Never "DaCameraGirl Software Studios", Inc or LLC.
- Link the studio website and its QR code only after the CheetahCloud maintainer confirms the site is public. Test both first.
- Do not add Ultralytics YOLO or other AGPL code.

## Checks

| Command | Covers |
|---|---|
| `npm run typecheck`, `npm test` | Types and logic |
| `npm run check:native` | Permissions generated for iOS and Android |
| Native test builds (GitHub) | Compiles both apps as private, closed and test builds. The locked ones get finds from 1.0 and forged memberships planted in their storage (`android-locked.sh`, `ios-locked.sh`). The private one walks through scanning, saving, comparing, backup and permissions. Android also scans live with a picture as its camera; an iPhone simulator has no camera. Push to a `ci/` branch to start it |
| `npm run build:web` | The public web build, closed, in `dist` |
| `EXPO_PUBLIC_BILLING=private npm run build:web` | Open web build in `dist-private`, needed by the browser checks of the tools |
| `python ml/test_public_browser.py dist dist-private` | The public build has no paid tool in it, refuses forged memberships, and keeps old finds open. Runs in CI |
| `python ml/test_mobile_browser.py` | Photo import, inspection, saving |
| `python ml/test_live_scan_browser.py` | Simulated live scan, box placement, reload |
| `python ml/test_collection_browser.py` | Edit, measure, search, back up, delete, restore |
| `python site/build.py`, `python ml/test_site.py` | Builds the website into `web-dist` (commit it with the source), then checks pages, links and layout |
| `python ml/test_offline_browser.py` | Installed web version with the server gone |
| `python ml/test_membership_browser.py dist-billing` | Membership journey with a pretend store. Runs in CI |
| `python ml/test_pro_browser.py` | Analyze, identify, record, filters, insights, map, library, exports and report. Runs in CI |
| `python ml/detector/compare.py <old.pt> <new.pt>` | Two detectors on the same photos, by size, shade and subject. Needs the private photo cache |
| `npm run benchmark` | Teeth found and false candidates on real photos. Run before and after any detector change |
| `npm run benchmark -- --photos ml/benchmark/acceptance.json` | The same on 74 newer photos, by kind of object. Takes about 6 minutes |
| `python ml/detector/conditions.py <model.pt>` | Which size, light, angle, cover and wetness weaken the detector. Needs the private photo cache |
| `python ml/check_live_site.py` | The public website matches `web-dist`, with HTTPS and security headers. Run after every deployment |
| `npm run build:bundles` | iOS and Android JavaScript bundles |
| `python -m pytest ml/test_evaluate_photos.py` | Evaluation script, run from the repository root |

Emulators have a drawn scene instead of a beach. Camera quality, speed, heat and battery use are unproven until a real phone runs the app.

<!-- quality-standards v1 (Angela, 2026-12-27). Keep this block the same in every project; put project details outside it. -->
## Quality and release standards (permanent, every project)

AI-generated code meets the same standards as professionally developed human-written code.

- Every change has a regression test. Never weaken, skip or delete an existing assertion just to make CI pass.
- Every control must do its job, not just react to a click. Test complete customer workflows through the real interface.
- Games: real gameplay and visual acceptance. Desktop: the installed package. Mobile: emulator and physical device are separate results.
- Verify security, account isolation, permissions, billing, persistence and recovery where they apply.
- A deployment names the exact verified commit, has a rollback procedure, and is checked after it is live.
- Call a check passed, failed, skipped, not run, unavailable or not applicable, and say where it ran. Never report a skipped, unavailable or unexecuted test as passed.
- High-risk changes (sign-in, permissions, billing, stored data, secrets, deployment, CI) get a review from another session or Angela wherever practical. Write down who reviewed.
- Severity decides: open critical defects block a release; unrelated cosmetic ones do not delay verified improvements.
- Production issue: reproduce it, find the root cause, fix it, add a test that fails without the fix.
- Ownership, deployment procedures and resource limits stay as they are. No second testing project, no restart of finished work.
<!-- /quality-standards -->

Full text, severity table, evidence templates and the check: `docs/QUALITY-STANDARDS.md` in the private repository DaCameraGirl/CheetahCloud-CICD.
