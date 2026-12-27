# Checkpoint

Updated 2026-12-27. Not in any store. Never run on a real phone.

## Done

- **Trained detector** (2.1.0) for live scanning and photos, running on the device on iOS, Android and web. A better one for small teeth is in training, see Next.
- **Finds**: edit, tags, search, sort, favorites, measuring with a coin, side by side comparison, a search for repeated photos, backup and restore, private offline map with location off by default.
- **Guide** written from Florida Museum pages. Tooth sizes and ages without a source were removed.
- **No percentages** beside marks. The detector score is not a probability, so the app says "Likely tooth" or "Not sure".
- **Icon and splash screen**, and first-use instructions.
- **Website** in `site/`: home, privacy, terms, support. Built into `web-dist` for the CheetahCloud hosting platform, which handles releases, health checks and rollback. Not deployed. Going public needs the owner's approval in the hosting manifest.
- **Web version** can be installed from Edge or Chrome on Windows and works offline after the first visit. There is no separate Windows program.
- **Plus** (paid upgrade) is prepared with purchases off. Normal builds show nothing and have no limit. See `BILLING_SETUP.md`.
- **Drafts for the owner**: `PRICING_PROPOSAL.md`, `STORE_LISTING.md`.

## What was tested in the phone apps

Release builds, run by the "Native test builds" workflow. None of this is a real phone.

| | Android emulator, airplane mode | iPhone simulator |
|---|---|---|
| Live scanning marks a tooth | Yes, the camera shows a test picture | Not possible, no camera |
| Vibrates for it | Yes | Not possible |
| Photo import, box on the tooth | Yes | Yes |
| Save, restart, find still there | Yes | Yes |
| Repeats and side by side | Yes | Yes |
| Measure with a coin | Yes | Yes |
| Restore a backup from a file | Yes | Not tested |
| Offer a backup for saving | Yes | Not tested |
| Map shows a restored find | Yes | Opens |
| Camera permission refused | Explains, stays open | Not tested |
| Memory after live scanning | 170 to 226 MB | Not measured |
| Purchases | Not possible without store accounts | Same |

Last full pass on `main`: run 52132813288 at 3302176, both phones.

Unsigned store packages from 92dfb53 (run 52131955676, kept by GitHub until January 26). They cannot be installed or uploaded until signed:

| Package | SHA-256 |
|---|---|
| iPhone archive | `45ae2135c89c055f8501c1877a44d5be50d606cb592648ffbb92c3ebd4ada4e2` |
| Android bundle | `994ba0285c350d16a59f04f06a198638c7df04412415717a2715eafae4446d44` |

Still unproven: camera quality, focus, real speed, heat, battery use, sound, the light, and location on a real phone.
The purchase screens and rules were tested in a browser against a pretend store only.

## Detector measurements

Model 2.1.0, Normal setting (minimum score 0.5), photo scan. Real, openly licensed photos, split by photographer. The
model never trained on any of them. The settings were chosen on the validation photos, then the test photos were scored once.

| Photos | Teeth found | False marks per photo |
|---|---|---|
| Validation, mostly in hands and collections (31) | 52 of 61 | |
| **Test, mostly in hands and collections (39)** | **42 of 61 (69%)** | 0.10 |
| Test, single specimens (70) | 63 of 70 | 0.07 |
| Test, museum photos (26) | 21 of 31 | 0.19 |
| Test, teeth on sand (4) | 8 of 8 | 0.25 |
| Test, no teeth (212) | | 0.28 |
| Test, the owner's December 4 beach, no confirmed teeth (8) | | 1.88 |

Settings on validation: Fewer (0.6) 75% found and 0.09 false marks per tooth-free photo, Normal 85% and 0.38, More (0.4) 89% and 1.59.

These come from the Python evaluation. The app reads photos in tiles and scores slightly worse. With `npm run benchmark`,
which runs the app's own code on 57 of these photos, it finds 20 of 31 teeth with 0.7 false marks per tooth-free photo.
The old rule-based detector found 6 of 31 with 53.8.

### Live scanning, closer look at the middle

Model 2.1.0 at Normal, December 27, `compare.py --live` on validation photos shrunk to the size of a live frame. These photos
also guide choices, so this is a comparison and not a held-out score.

| | One read per frame | With the closer look |
|---|---|---|
| All teeth (114) | 73 | **78** |
| On sand (8, in 4 photos) | 5 | 7 |
| Under 10% of the picture (8) | 1 | 2 |
| False marks in 130 tooth-free photos | 2 | 2 |
| False marks in the 8 December 4 photos | 0 | 0 |

No tooth was lost. Each frame takes about twice as long to read. Small teeth are still mostly missed.

What this does not show:

- **Beach reliability.** Four photos of teeth on sand are too few for a claim, and the one real beach scene gets about two false marks per photo.
- **Small teeth.** Only 2 of 8 teeth under 10% of the picture were found.
- **Live scanning on a moving phone.** The live numbers above come from still photos.
- **Real phone** speed, heat, battery use and camera quality. One read takes 13 to 18 ms on the HP.

The test photos have now been used. Do not tune on them. The next model needs new test photos, ideally from beaches.
One early checkpoint was also tried on the December 4 photos, so that row is not fully independent.

## Next

1. Finish the small-tooth detector. Training continues with `train.py`, which goes on after an interruption when the same command is run again. Compare with `compare.py` on `val`, then score `test` once. Replace 2.1.0 only if it is better, and keep the old model in `assets/model` history for rollback.
2. Test on real phones.
3. Private preview of the website on CheetahCloud, then publish after the owner approves.
4. After pricing approval: store products, then sandbox tests on both stores.

## Needed from the owner

- Photos of confirmed teeth lying on sand. They go in `ml/datasets/raw/`, which Git ignores.
- A phone to test on. The Android test app is attached to each "Native test builds" run.
- An Expo sign-in or another approved way to sign store builds.
- Review of the privacy and terms pages, the pricing proposal and the support contact.
- The website hostname in Cloudflare, at deployment.
