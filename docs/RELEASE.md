# Release guide

How to publish the website, test the app, and prepare store files. Current state is in `CHECKPOINT.md`.
Submitting to a store and turning on purchases both need Angela's approval.

## Website

https://sharktoothfinder.compassultra.com is served by CheetahCloud. Its maintainer (HP-08) is the only one who deploys.

1. Edit `site/`, run `python site/build.py` and `python ml/test_site.py`, and commit `web-dist` with the source.
2. Merge to `main` and wait for green CI. Only `main` is deployed.
3. Ask the maintainer to deploy, and note the release number and commit.
4. Run `python ml/check_live_site.py`. It compares every public file with `web-dist`, and checks HTTPS, missing pages and
   security headers. Run it from the commit that was deployed.

| Release | Commit | Date |
|---|---|---|
| 1 | 89ab7d7 | December 27, 2026 |
| 2, live | 72702ad | December 27, 2026, deploy job 184. Only the creator credit changed |

**Rollback**, run by the maintainer in CheetahCloud-CICD:

- See the releases: `bin/cheetah-site shark-tooth-finder status`
- Go back to one: `bin/cheetah-site shark-tooth-finder rollback <release id>`
- Take the site offline: `bin/cheetah-site shark-tooth-finder stop`

The security headers, the redirect to https and `Cache-Control: no-transform` come from CheetahCloud's proxy for static sites, not from
this repository. Without `no-transform`, Cloudflare adds an analytics script to every page, which the privacy page rules out.

Release 1 is the rollback for release 2. The store listings and the app link to this site, so
its address must keep working. Run the live check again after a rollback.

## Test the app

**Android phone:** open the newest successful "Native test builds" run on GitHub, download `android-test-app`, unzip it, and
open `app-release.apk` on the phone. Allow installing from that source when Android asks. It is signed with a public test key,
so uninstall it before installing a store version. Make a backup first, because uninstalling deletes the finds.

**iPhone and iPad:** a real device needs a signed build, so it needs the Apple account first. Then use TestFlight.

**What to try on a real phone.** None of this has been done yet:

- [ ] Live scanning on dry sand, wet sand and shells, in sun and in shade
- [ ] The light, sound and vibration
- [ ] Heat and battery after 15 minutes of scanning
- [ ] Refuse the camera, then allow it in the settings
- [ ] Airplane mode: scan, save, close the app and open it again
- [ ] Take a phone call or lock the phone during a scan
- [ ] Save with location on, with and without a signal. Without one, saving must finish within about 15 seconds
- [ ] Make a backup, restore it on another phone
- [ ] Largest text size, and the screen reader

## Store files

Push a `ci/release-...` branch or a `v...` tag. The "Release candidate" workflow tests, builds and checksums an unsigned Android
bundle and an unsigned iPhone archive. GitHub keeps them for 30 days. Download them, compare the checksums, and record them in
`release-manifest.json`. Neither can be uploaded until it is signed.

To sign, Angela chooses one:

- **Expo's build service** (`eas.json` is ready): sign in to Expo, then `npx eas-cli build --platform all --profile production`.
  Expo creates and keeps the keys. Do not add `--auto-submit`.
- **Own keys:** an Android upload key and an Apple distribution certificate, kept outside this repository.

Raise `version` in `app.json` for each public release. Both stores also need a higher build number for every upload:
`android.versionCode` and `ios.buildNumber`. The first upload uses 1.

## Go back to an older detector

2.1.0 is kept as tag `detector-2.1.0`. The command and checksums are in `DETECTOR_2.2.0.md`. A phone cannot be rolled back
remotely: it needs a new app version. In Google Play, pause a staged rollout first. In the App Store, pause the phased release.
