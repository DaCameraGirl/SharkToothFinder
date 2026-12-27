# Checkpoint

Updated 2026-12-27. Not in any store. Never run on a real phone.

## Done

- **Trained detector** (2.2.0) for live scanning and photos, running on the device on iOS, Android and web.
- **Finds**: edit, tags, search, sort, favorites, measuring with a coin, side by side comparison, a search for repeated photos, backup and restore, private offline map with location off by default.
- **Guide** written from Florida Museum pages. Tooth sizes and ages without a source were removed.
- **No percentages** beside marks. The detector score is not a probability, so the app says "Likely tooth" or "Not sure".
- **Icon and splash screen**, and first-use instructions.
- **Website** in `site/`: home, privacy, terms, support. Live at https://sharktoothfinder.compassultra.com since December 27, 2026 (release 1, commit 89ab7d7). `ml/check_live_site.py` passed. Deployment and rollback are in `RELEASE.md`.
- **Web version** can be installed from Edge or Chrome on Windows and works offline after the first visit. There is no separate Windows program.
- **Plus** (paid upgrade) is prepared with purchases off. Normal builds show nothing and have no limit. See `BILLING_SETUP.md`.
- **Store material**: `STORE_LISTING.md`, `RELEASE_NOTES.md`, `RELEASE.md`, icons and screenshots in `store/`. Nothing is submitted.
- **Draft for the owner**: `PRICING_PROPOSAL.md`.

## What was tested in the phone apps

Release builds, run by the "Native test builds" workflow. None of this is a real phone.

| | Android emulator, airplane mode | iPhone and iPad simulators |
|---|---|---|
| Live scanning marks a tooth | Yes, the camera shows a test picture | Not possible, no camera |
| Scanning goes on after leaving the app and coming back | Yes | Not possible |
| Vibrates for it | Yes | Not possible |
| Photo import, box on the tooth | Yes | Yes |
| Save, restart, find still there | Yes | iPhone only |
| Repeats and side by side | Yes | iPhone only |
| Measure with a coin | Yes | iPhone only |
| Restore a backup from a file | Yes | Not tested |
| Offer a backup for saving | Yes | Not tested |
| Map shows a restored find | Yes | Opens, on iPad |
| Camera permission refused | Explains, stays open | Not tested |
| Memory after live scanning | 170 to 226 MB | Not measured |
| Purchases | Not possible without store accounts | Same |

Last full pass: run 52159788431 at 4fd596c (pull request 10), Android, iPhone and iPad. All screenshots were looked at.

Unsigned store packages from 89ab7d7 with detector 2.2.0 (run 52142682348, kept by GitHub for 30 days). They cannot be installed or uploaded until signed:

| Package | SHA-256 |
|---|---|
| iPhone archive | `e6ce5e5d0d80271e8a709864b4604d17a9baf5357dcf564ff2c5e36413457f8c` |
| Android bundle | `3992f76aa5b83e352d73cf48aa6b92a3139e1b26b0b2b357404e96ba3d7336af` |

Still unproven: camera quality, focus, real speed, heat, battery use, sound, the light, and location on a real phone.
The purchase screens and rules were tested in a browser against a pretend store only.

## Detector measurements

Model 2.2.0 at Normal, on test photos it never trained on, scored once. The full report, its limits and the rollback command are in
`DETECTOR_2.2.0.md`.

| | 2.1.0 | 2.2.0 |
|---|---|---|
| Teeth found in photos (52) | 46 | 49 |
| Teeth found in live frames (52) | 45 | 49 |
| False marks in 179 photos without teeth | 55 | 53 |
| False marks on the December 4 beach (8 photos) | 15 | 3 |
| Teeth 20 pixels long (52) | 14 | 19 |

74 newer photos and a test of size, light, angle, sand cover and wetness are in `DETECTOR_ACCEPTANCE.md`: 39 of 40 teeth found, and 32
false marks in 68 photos without teeth. Litter is the weakest group.

Beach reliability is not shown: only 3 test teeth lie on sand. Most teeth under 24 pixels are still missed. The test photos are now
used, so the next model needs new ones, ideally from beaches.

The closer look at the middle in live scanning was measured with 2.1.0 on validation photos: 78 of 114 teeth instead of 73, with the
same false marks. Each frame takes about twice as long to read.

## Next

1. Collect new test photos of teeth on sand, wet and dry, before training another detector.
2. Test on real phones with the list in `RELEASE.md`.
3. Sign the store packages and fill in the listings. Submitting needs the owner's approval.
4. After pricing approval: store products, then sandbox tests on both stores.

## Needed from the owner

- Photos of confirmed teeth lying on sand. They go in `ml/datasets/raw/`, which Git ignores.
- A phone to test on. The Android test app is attached to each "Native test builds" run.
- An Expo sign-in or another approved way to sign store builds.
- Review of the privacy and terms pages, the pricing proposal and the support contact.
- Apple and Google developer accounts, a seller name and a public support contact.
