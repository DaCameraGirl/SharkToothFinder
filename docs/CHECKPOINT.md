# Checkpoint

Updated 2026-12-26. Not in any store. Never run on a real phone.

## Done

- **Trained detector** (2.1.0) for live scanning and photos, running on the device on iOS, Android and web.
- **Native builds** of both apps on GitHub. On an Android emulator the app scans live for 30 seconds and marks a tooth in a photo. On an iPhone simulator it also marks a tooth in a photo. Photo loading there stalled at Expo's background priority, in one run for over four minutes, so it now runs at normal priority. Detector reads take about 50 ms there. A simulator has no camera, so live scanning on iPhone is untested.
- **Finds**: edit, tags, search, sort, favorites, measuring with a coin, backup and restore, offline map with location off by default.
- **Guide** written from Florida Museum pages. Tooth sizes and ages without a source were removed.
- **No percentages** beside marks. The detector score is not a probability, so the app says "Likely tooth" or "Not sure".
- **Icon and splash screen**, and first-use instructions.
- **Website** in `site/`: home, privacy, terms, support. Built and checked, not deployed. Release, rollback and health check scripts are in `site/deploy`.
- **Drafts for the owner**: `PRICING_PROPOSAL.md`, `STORE_LISTING.md`. No purchases exist.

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

What this does not show:

- **Beach reliability.** Four photos of teeth on sand are too few for a claim, and the one real beach scene gets about two false marks per photo.
- **Small teeth.** Only 2 of 8 teeth under 10% of the picture were found.
- **Live scanning**, which reads each frame once at low detail and will find less.
- **Real phone** speed, heat, battery use and camera quality. One read takes 13 to 18 ms on the HP.

The test photos have now been used. Do not tune on them. The next model needs new test photos, ideally from beaches.
One early checkpoint was also tried on the December 4 photos, so that row is not fully independent.

## Next

1. Small teeth and beach photos: more training pictures of both, from the owner or new licensed sources.
2. Test on real phones.
3. Deploy the website with the infrastructure owner.
4. Duplicate check and side-by-side comparison in finds.
5. After pricing approval: store billing, restore, sandbox tests.

## Needed from the owner

- Photos of confirmed teeth lying on sand. They go in `ml/datasets/raw/`, which Git ignores.
- A phone to test on. The Android test app is attached to each "Native test builds" run.
- An Expo sign-in or another approved way to sign store builds.
- Review of the privacy and terms pages, the pricing proposal and the support contact.
- The website hostname in Cloudflare, at deployment.
