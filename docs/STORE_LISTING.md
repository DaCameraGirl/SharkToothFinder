# Store listing drafts

Not submitted. Every claim here matches 1.0.0 and is still true for 1.1. Recheck before submitting.

**Do not mention Plus, Pro or their tools in a store yet.** The sentence for the review notes that says the app has no purchases is true for
closed builds only, and those cannot scan, so they do not match this text. Update the text, the privacy answers and the pictures once the sandbox tests in `BILLING_SETUP.md` have passed.

**Name:** Shark Tooth Finder
**Subtitle (30):** Spot teeth among the shells
**Google short description (80):** Marks likely fossil shark teeth on the sand. Works offline. You decide.
**Category:** Reference (Apple), Education (Google)
**Privacy policy:** https://sharktoothfinder.compassultra.com/privacy
**Support:** https://sharktoothfinder.compassultra.com/support
**Website:** https://sharktoothfinder.compassultra.com
**Release notes:** `RELEASE_NOTES.md`
**Creator:** Angela Hudson Nelson, Founder & Creator, DaCameraGirl Studios
**Keywords (100):** fossil,teeth,beach,megalodon,shelling,beachcombing,shells,collection,scanner,offline,hunting,sand
(Apple already searches the words in the name, so "shark" and "tooth" are not repeated.)

## Description

Point your phone at the sand. Shark Tooth Finder marks things that look like fossil shark teeth, so you know where to
look closer.

- Scan live, or open a photo you already took
- Works without a signal. Pictures are examined on your phone
- Look closer, and measure a tooth against a coin
- Save finds with a photo, date, notes and tags
- Compare two finds side by side, and look for repeated photos
- See where you found them on a private offline map
- Back up your finds to a file you control
- No account, no ads, no tracking

Good to know: a phone camera can't see through sand, so buried teeth stay hidden. The app misses some teeth and
sometimes marks shells, stones or litter. Species suggestions are for comparison, not identification. Check local rules before
you collect.

## Privacy answers

| Question | Answer |
|---|---|
| Data collected (Apple) | Data Not Collected |
| Data collected or shared (Google) | No |
| Location | Optional, off by default, stays on the device |
| Tracking | No |
| Encryption | Only what the operating system provides |
| Account needed, account deletion | No accounts exist |
| Ads, advertising ID | No |

Why "not collected" is right: both stores count data as collected only when it leaves the device for the developer or a partner.
The app has no server, analytics or crash reporting, and nothing in `src/` sends a request. Finds leave the phone only in a backup
file that the person shares, or in the phone's own backup by Apple or Google. The privacy policy says both. Links in the guide
open in the browser. The "Native test builds" run lists the permissions in the finished Android app and fails if microphone,
contacts, background location, photo library or advertising ID appear.

The store library for purchases is in the app but is not started while purchases are off. Turning them on changes these answers.

## Age and content

No violence, gambling, chat, user content shown to others, or web browsing inside the app. Expected ratings: 4+ (Apple), Everyone
(Google). For Google's target audience, 13 and over is suggested, because including younger children adds the Families rules. Your choice.

## Permissions

| Permission | Asked when | Without it |
|---|---|---|
| Camera | The person taps Start Scan or Enable Camera | Photos can still be opened, and the app explains how to turn it on |
| Location while using the app | "Save location with finds" is on (off by default) and a find is saved, or "Show my position" is tapped | The find is saved without a place |
| Photos | Never asked. The phone's own picker passes on only the chosen photos | |

Android also lists vibration, network state, internet, audio settings and wake lock, which need no question. Internet comes with the
app framework, and `com.android.vending.BILLING` with the purchase library, which stays off. There is no microphone, contacts,
background location or advertising ID.

## Notes for app review

Paste this into both stores:

> No sign-in is needed, and scanning works offline. To see a result without a beach: save any photo of a shark tooth to the device,
> open the Scanner tab, tap Photo, and choose it. A box marked "Likely tooth" appears. Tap the box for a closer look, then "Save to my
> finds". You can also tap Start Scan and point the camera at a picture of a tooth on another screen.
> The camera is used only to scan. Location is optional, off by default, and asked for only after "Save location with finds" is turned
> on under Tune, or "Show my position" is tapped on the Map tab. Photos, finds and locations stay on the device.
> The app has no purchases, account, ads or tracking. Results are suggestions, and the app says so. The privacy policy is linked at the
> end of the Guide tab.

## Pictures

Everything is in `store/`: `google-icon-512.png`, `google-feature-1024x500.png` and `screenshots/`. Apple takes its icon from the app.

| Folder | Size | For |
|---|---|---|
| `screenshots/iphone` | 1320 x 2868 | iPhone, 6.9 inch |
| `screenshots/ipad` | 2048 x 2732 | iPad, 13 inch (needed because the app supports iPad) |
| `screenshots/android` | 1080 x 2400 | Google Play phones |

They are real screens from the test builds, on simulators and an emulator, showing a museum tooth on plain sand. Replace the marked
photo with a real beach picture after the phone test. Do not use the measuring screen from the tests, because its photo has no coin.

## Open decisions for the owner

- Seller name and a public support contact. Google shows an email address in the listing, and Apple expects a way to reach you on
  the support page. The site now points only to the project's public issue page.
- Review of the privacy page and terms.
- Whether to publish before sales are switched on, see `BILLING_SETUP.md`.
