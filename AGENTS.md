# Shark Tooth Finder: agent guide

Expo SDK 58, React Native, TypeScript. One codebase for iOS, Android and web.
Current state and next steps are in `docs/CHECKPOINT.md`. Ownership is recorded in
the private CheetahCloud-CICD register (record HP-10).

## Rules

- Never claim the app detects buried teeth. It sees surface-visible or partly exposed teeth only.
- Never state an accuracy figure without a labeled evaluation behind it. Drawn test images are regression tests, not accuracy evidence.
- Always say whether a camera result came from a simulated camera or a real device.
- Beach photos, EXIF, and locations never go into Git. The repository is public.
- Phones and browsers use different files for pixels, live frames and photo storage: `name.native.ts` and `name.ts`. Change both.
- Photos are stored as references. Use `photoStore` to save, show and delete them.
- Existing collections must keep loading. New `CollectionEntry` fields need a default for older entries.
- The HP has little free memory. Run one build at a time.
- The detector is `src/cv/neuralDetector.ts` with the model in `assets/model/`. `hybridDetector.ts` is the old one, kept for comparison only.
- Choose models and thresholds on the `val_` photo sets. Look at the `test_` sets once, for a finished model.
- Training scenes are composites. Never report a score from them.
- `patches/` fixes the detector runtime for both phones and raises the priority of iPhone photo loading. If either version changes, redo the patch and rerun the native builds. Expo modules are precompiled on iOS, so a patched one must be listed under `expo.autolinking.ios.buildFromSource` in `package.json`.
- The web address prefix is set only by `npm run build:web`. In a phone build it breaks iOS.
- Purchases stay off. `BILLING_ON` is true only in test builds, and turning it on for everyone needs Angela's approval.
- Do not add Ultralytics YOLO or other AGPL code.

## Checks

| Command | Covers |
|---|---|
| `npm run typecheck`, `npm test` | Types and logic |
| `npm run check:native` | Permissions generated for iOS and Android |
| Native test builds (GitHub) | Compiles both apps and walks through scanning, saving, comparing, backup and permissions. Android also scans live with a picture as its camera; an iPhone simulator has no camera. Push to a `ci/` branch to start it |
| `npm run build:web` | Web build, needed by the browser checks |
| `python ml/test_mobile_browser.py` | Photo import, inspection, saving |
| `python ml/test_live_scan_browser.py` | Simulated live scan, box placement, reload |
| `python ml/test_collection_browser.py` | Edit, measure, search, back up, delete, restore |
| `python site/build.py`, `python ml/test_site.py` | Website pages, links and layout |
| `python ml/test_offline_browser.py` | Installed web version with the server gone |
| `python ml/test_billing_browser.py dist dist-billing` | Purchase journey with a pretend store. Runs in CI |
| `python ml/detector/compare.py <old.pt> <new.pt>` | Two detectors on the same photos, by size, shade and subject. Needs the private photo cache |
| `site/deploy/test.sh <caddy>` | Website release cycle: install, bad checksum, broken release, rollback, headers. Linux or macOS only, runs in CI |
| `npm run benchmark` | Teeth found and false candidates on real photos. Run before and after any detector change |
| `npm run build:bundles` | iOS and Android JavaScript bundles |
| `python -m pytest ml/test_evaluate_photos.py` | Evaluation script, run from the repository root |

Emulators have a drawn scene instead of a beach. Camera quality, speed, heat and battery use are unproven until a real phone runs the app.
