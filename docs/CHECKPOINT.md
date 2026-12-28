# Checkpoint

Updated 2026-12-28. Not in any store. Never run on a real phone.

## Version 1.1.0, merged December 28, 2026, not in any store

Plus and Pro, from pull request 14. 1.0.0 and its packages stay as they are. Plan, parts and review:
`plans/2026-12-27-plus-and-pro.md`. Sources for the fossil library: `FOSSIL_SOURCES.md`. Purchases stay off, nothing is submitted, and the website
text is written but not deployed.

- **Plus and Pro are locked in everything public** (Angela, December 28, 2026). A build without a setting has no paid tools, no library and
  no detector in it. How it works, and what it does not cover: `BILLING_SETUP.md`. Purchases stay off.
- Not checked by an expert: the identification rules and the library. Not checked with calipers: measuring from points.
- Phones now keep finds in a file and remove the 1.0 storage entry after the first save. Going back to 1.0 on the same phone needs a backup
  file. Finds with Pro records make a version 2 backup, which 1.0 cannot read.
- The update from 1.0 was tested by writing two finds in the 1.0 format into the storage of the installed 1.1 app. They opened, could be
  changed and exported. Installing 1.1 over a real 1.0 app was not tried.
- 28 new detector photos: 10 of 17 teeth found. Teeth that fill the picture are usually missed. See `DETECTOR_ACCEPTANCE.md`.

- **Merging publishes the web app.** Every push to `main` puts the closed web build on GitHub Pages. `ml/test_public_browser.py` must pass first.
- Lost tap, open: twice a tap on a marked tooth did nothing, on the iPad in run 52171753098 and on the iPhone in run 52206638701. The
  phone's log shows that the touch reached the app. An experiment repeated the first tap after a photo on an iPhone simulator: 25 of 25
  opened the closer look in run 52217946962, and 25 of 25 with an overloaded Mac in run 52224370924. The cause was not found and nothing
  was changed for it, so watch for it on a real phone.
- iPhone PDF, watch: in runs 52202509420 and 52206638701 the PDF did not finish, because Apple's web process stopped answering. It worked
  three times of three alone (run 52230923895) and in the full test (run 52235321903). A slow simulator is suspected, not proven. The app
  now gives up after three minutes with a message. That message has a unit test for its timer, but was not seen on a phone.

Test runs of 1.1. All are simulators or emulators, none is a real phone:

| Run | Commit | Android emulator | iPhone simulator | iPad simulator |
|---|---|---|---|---|
| 52197862182 | b066591 | Passed | Failed, test script | Passed |
| 52206638701 | 4d6debf | Passed | **Failed**, lost tap, then PDF in the second try | Passed |
| 52235321903 | d8ba07a | Passed | Passed | Passed |

From December 28 on, each run tests three builds: private (everything open), closed (what is public) and test (memberships enforced).
The closed and test builds get two finds from 1.0 and forged memberships written into their storage, and a made-up link.

| Run | Commit | Build | Android emulator | iPhone simulator | iPad simulator |
|---|---|---|---|---|---|
| 52300261402 | 4cf5ec0 | private | Passed | Passed | Passed |
| 52300261402 | 4cf5ec0 | closed | Passed | Passed | Locked, finds open. Last step failed, see below |
| 52300261402 | 4cf5ec0 | test | Passed | Passed | Locked, finds open. Last step failed, see below |

**iPad, one check open.** The last step looks for the exported table in the share window. The picture shows the window with the file in it, but
an iPad does not let a test read its text. The test was corrected in 0c406fb, reads the CSV file itself now, and has not passed yet. App code
did not change. Angela asked for the merge before it finished. The "Native test builds" run of the merge on `main` repeats it.
GitHub often has no Mac free. Such a job ends as "cancelled" with no steps after 15 minutes: `gh run rerun <run> --failed`.

Limits of these tests: simulator builds are unsigned, so the iPhone keychain was not tested. No real store has confirmed or restored a purchase.

**Review of the lock** (billing, stored data and CI): an automated review of 6985f84 to 6ba4b79 on December 28. It found three faults, all
fixed in 3a95d89: finds left out of Android's own backup, a free edit refused after restoring a damaged record, and a sandbox profile the
stores do not accept. No person has reviewed it.

**Packages for 1.1.0**: none that may be published. The ones built from d8ba07a are open, so they were deleted from GitHub. Angela has them in a
private folder. Closed ones still have to be built: bring `ci/release-1.1.0` up to `main` and push it, see `RELEASE.md`.

The web checks for d8ba07a passed too (run 52235321907). The iPhone and iPad pictures of run 52235321903 were looked at.

The rest of this page describes 1.0.0.

## Done

- **Trained detector** (2.2.0) for live scanning and photos, running on the device on iOS, Android and web.
- **Finds**: edit, tags, search, sort, favorites, measuring with a coin, side by side comparison, a search for repeated photos, backup and restore, private offline map with location off by default.
- **Guide** written from Florida Museum pages. Tooth sizes and ages without a source were removed.
- **No percentages** beside marks. The detector score is not a probability, so the app says "Likely tooth" or "Not sure".
- **Icon and splash screen**, and first-use instructions.
- **Website** in `site/`: home, privacy, terms, support. Live at https://sharktoothfinder.compassultra.com since December 27, 2026 now release 2 from commit 72702ad. `ml/check_live_site.py` passed. Release 1 is kept for rollback. Deployment and rollback are in `RELEASE.md`.
- **Web version** can be installed from Edge or Chrome on Windows and works offline after the first visit. There is no separate Windows program.
- **Plus** (paid upgrade) is prepared with purchases off. Normal builds show nothing and have no limit. See `BILLING_SETUP.md`.
- **Store material**: `STORE_LISTING.md`, `RELEASE_NOTES.md`, `RELEASE.md`, icons and screenshots in `store/`. Nothing is submitted.
- **Draft for the owner**: `PRICING_PROPOSAL.md`.

## What was tested in the phone apps

Release builds, run by the "Native test builds" workflow. An emulator, a simulator and a physical device are three separate results.

| | Android emulator, airplane mode | iPhone and iPad simulators | Physical device |
|---|---|---|---|
| Live scanning marks a tooth | Yes, the camera shows a test picture | Not possible, no camera | Not run |
| Scanning goes on after leaving the app and coming back | Yes | Not possible | Not run |
| Vibrates for it | Yes | Not possible | Not run |
| Photo import, box on the tooth | Yes | Yes | Not run |
| Save, restart, find still there | Yes | iPhone only | Not run |
| Repeats and side by side | Yes | iPhone only | Not run |
| Measure with a coin | Yes | iPhone only | Not run |
| Restore a backup from a file | Yes | Not tested | Not run |
| Offer a backup for saving | Yes | Not tested | Not run |
| Map shows a restored find | Yes | Opens, on iPad | Not run |
| Camera permission refused | Explains, stays open | Not tested | Not run |
| Memory after live scanning | 170 to 226 MB | Not measured | Not run |
| Purchases | Not possible without store accounts | Same | Not run |

Last full pass: run 52164671867 at ae768f7, Android, iPhone and iPad. The merge to `main`, b634d7b, has identical files. All
screenshots of the run before it (52159788431, same app code) were looked at. Later runs on `main`:

| Run | Commit | Android emulator | iPhone simulator | iPad simulator |
|---|---|---|---|---|
| 52168565663 | b634d7b | Passed | Not run, GitHub had no Mac free | Not run |
| 52169983970 | 72702ad | Passed | Not run, GitHub had no Mac free | Not run |
| 52171753098 | 3d6a557 | Passed | Passed | **Failed**, see below |
| 52177880197 | 29d855f | Passed | Passed | Passed |

**iPad failure, open.** The tooth was marked, but one tap on the mark did not open the closer look within 15 seconds. The app code is the
same as in the run that passed. The log shows the tap reached the app and lasted 0.63 seconds instead of 0.12, on a slow simulator. The
mark never turned amber, so the app did not register the choice. The cause is not proven, and a fault in the app is not ruled out.
The later steps (save, list, map, guide) did not run on iPad in that run.

**Packages for 1.0.0**: built from b634d7b, unsigned, checksums verified after download. File names, SHA-256, detector and website release
are in `release-manifest-1.0.0.json`. GitHub keeps the files until January 26, 2027 (run 52168682790). They cannot be installed or uploaded until signed.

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

## Old limitations, no longer true

These are in older reports and in the ownership register. They are history, not open defects.

| Then | Now |
|---|---|
| Detection worked only on the web, phones got no picture data | Fixed in pull request 1. Both phone apps detect on the device |
| First rule-based detector: 6 of 31 teeth, about 54 false marks per photo without teeth | Replaced by a trained detector in pull request 3 |
| 42 of 61 teeth in hands and collections, 2 of 8 small ones | An earlier trained detector on other test photos. The current one is 2.2.0, measured above |
| Website planned, not deployed | Published on December 27, 2026 |
| Website had a third-party analytics script and lacked two security headers | Fixed in the CheetahCloud proxy the same day, checked by `check_live_site.py` |
| Saving could hang without a position, or save twice | Fixed in pull request 10 |

## Open limitations

- Nothing has run on a physical phone or tablet.
- Beach reliability is not established.
- The detector marks ordinary objects at times, litter most of all, and misses most teeth under 24 pixels.
- On an iPad simulator, one tap on a marked tooth was ignored, in one of the two latest iPad runs. The cause is not known.
- Backup and refusal of the camera have not been tested on iPhone or iPad.

## Continue here

**Release preparation resumed by Angela on December 27, 2026.** App records, configuration and internal TestFlight may be prepared. Public
submission, purchases, paid services and prices still need approval. Keep 1.0.0 as it is: no new features or detector work.

Next: sign in to the existing store accounts and work through `STORE_ACCOUNTS.md`. Nothing has been created in either store.

Apart from the open iPad failure, everything that can be done without the owner is finished for 1.0.0. App code has not changed since b634d7b, and no branch holds unfinished
work. If app code changes, rerun the phone tests, build new packages and replace `release-manifest.json`.

When the CheetahCloud maintainer (HP-08) says the studio website is public: check https://dacameragirlstudios.com and the QR code they send,
add both to the website footer or support page, run `ml/test_site.py`, ask for one deployment, then run `ml/check_live_site.py`.

After that:

0. Find out why the iPad ignored a tap (run 52171753098). Look at the next `main` run first, then repeat only the iPad flow several times.
   Do this before a build goes to testers.
1. Collect new test photos of teeth on sand, wet and dry, before training another detector.
2. Test on a real phone with `DEVICE_TEST.md`. Android can start now. iPhone needs a signed build first.
3. Sign the store packages and fill in the listings. Submitting needs the owner's approval.
4. After pricing approval: store products, then sandbox tests on both stores.

## Needed from the owner

- Photos of confirmed teeth lying on sand. They go in `ml/datasets/raw/`, which Git ignores.
- A phone to test on, Android or iPhone.
- A sign-in to the two existing developer accounts, and the choice of who signs. Creating the records is approved. See `STORE_ACCOUNTS.md`.
- Review of the privacy and terms pages, the pricing proposal and the support contact.
- Approval of the studio website, which the CheetahCloud maintainer publishes. The studio link and QR code wait for it.
- A working mailbox or forwarding for the proposed support address, and a look at which seller name the existing accounts show.
