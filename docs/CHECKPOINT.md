# Checkpoint

Updated 2026-12-26. Not in any store. Never run on a real phone.

## Done

- **Trained detector** (2.0.0) for live scanning and photos, running on the device on iOS, Android and web.
- **Native builds** of both apps on GitHub. On an Android emulator the app opens, scans for 30 seconds and changes tabs. On an iPhone simulator it opens and loads the detector. A simulator has no camera, so scanning on iPhone is untested.
- **Finds**: edit, tags, search, sort, favorites, measuring with a coin, backup and restore, offline map with location off by default.
- **Guide** written from Florida Museum pages. Tooth sizes and ages without a source were removed.
- **No percentages** beside marks. The detector score is not a probability, so the app says "Likely tooth" or "Not sure".
- **Icon and splash screen**, and first-use instructions.
- **Website** in `site/`: home, privacy, terms, support. Built and checked, not deployed.
- **Drafts for the owner**: `PRICING_PROPOSAL.md`, `STORE_LISTING.md`. No purchases exist.

## Detector measurements

Real, openly licensed photos the model was not trained on, split by photographer. These are the **validation** photos used
to choose the settings, so expect somewhat lower results elsewhere. Photo scan, all three sizes.

| Setting in app | Minimum score | Teeth found (of 61) | False marks per tooth-free photo (88) |
|---|---|---|---|
| Fewer | 0.6 | 54% | 0.07 |
| Normal | 0.5 | 70% | 0.34 |
| More | 0.4 | 82% | 1.15 |

What this does not show:

- **Beach reliability.** Most of these teeth are in hands or collections. Only 4 licensed photos (8 teeth) show teeth on sand.
- **Small teeth.** Every validation tooth fills at least 10% of the picture.
- **Live scanning**, which reads each frame once at low detail and will find less.
- **Real phone** speed, heat, battery use and camera quality. One read takes 18 ms on the HP.

The held-out `test_` sets have not been scored for this model. They are kept for the final one.
The old rule-based detector found 6 of 31 teeth with 53.8 false marks per tooth-free photo on the separate benchmark photos.

## Next

1. Another training round with new false marks as examples, then score the test sets once.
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
