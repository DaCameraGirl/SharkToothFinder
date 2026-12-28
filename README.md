# Shark Tooth Finder

A phone app that marks things on the sand that look like fossil shark teeth, so you know where to look closer.
Built with Expo and React Native for iOS and Android, with a web version. Scanning and the other Plus and Pro tools are locked in public builds, because memberships are not on sale yet.

**Status: in development, not in the app stores.** See [docs/CHECKPOINT.md](docs/CHECKPOINT.md) for what is finished,
what was measured, and what is still untested.

## What it does

- **Scan** live with the camera, or examine a photo in more detail. A small neural network runs on the device, offline.
- **Look closer** at each marked object, with shape measurements and species to compare. It does not identify species.
- **Measure** a tooth against a coin in the same photo.
- **Keep** finds with photo, date, notes and tags. Search, sort, back up and restore.
- **Map** your finds offline. Location is off by default, and exact places are hidden until asked for.

## Limits

A phone camera cannot see through sand, so only teeth on the surface or partly showing can be found. The detector
misses teeth and sometimes marks shells, stones, glass or litter. What was measured is in
[docs/DETECTOR_ACCEPTANCE.md](docs/DETECTOR_ACCEPTANCE.md).

## Develop

```bash
npm ci
npm run typecheck
npm test
npm run web
```

All checks are listed in [AGENTS.md](AGENTS.md). Training and measuring the detector is described in
[ml/detector/README.md](ml/detector/README.md), and photo credits are in [docs/PHOTO_CREDITS.md](docs/PHOTO_CREDITS.md).
The website is in `site/`. `python site/build.py` builds it into `web-dist`, which CheetahCloud serves from `main`. The private CheetahCloud-CICD repository deploys it to
https://sharktoothfinder.compassultra.com. Releasing is described in [docs/RELEASE.md](docs/RELEASE.md).

Never add beach photos, locations or signing keys to this repository. It is public.
