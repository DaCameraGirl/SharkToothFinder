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

## Checks

| Command | Covers |
|---|---|
| `npm run typecheck`, `npm test` | Types and logic |
| `npm run check:native` | Permissions generated for iOS and Android |
| `npm run build:web` | Web build, needed by the browser checks |
| `python ml/test_mobile_browser.py` | Photo import, inspection, saving |
| `python ml/test_live_scan_browser.py` | Simulated live scan, box placement, reload |
| `npm run benchmark` | Teeth found and false candidates on real photos. Run before and after any detector change |
| `npm run build:bundles` | iOS and Android JavaScript bundles |
| `python -m pytest ml/test_evaluate_photos.py` | Evaluation script, run from the repository root |

A bundle is not an app build. Native behavior is unproven until it runs on a device.
