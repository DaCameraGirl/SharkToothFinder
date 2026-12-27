# Store accounts and signing

Angela already has Apple and Google Play developer accounts, used for Marisela's Market. Shark Tooth Finder goes into the same accounts.
**Do not open new developer accounts.** On December 27, 2026 Angela approved creating and configuring the two app records and preparing the
release. That does not cover public submission, purchases or paid services. Nothing has been created yet: neither account has been
opened for checking, so the list under "Check first" is still open. If an account turns out not to exist, stop and ask Angela.
Keep account numbers, team IDs, keys and passwords out of this repository. It is public.

## What is shared and what is separate

| | Shared with Marisela's Market | Separate for Shark Tooth Finder |
|---|---|---|
| Developer account, agreements, tax and bank details | Yes | |
| Name shown as the seller or developer | Yes, it belongs to the account | |
| App identifier | | `com.dacameragirl.sharktoothfinder`, in both stores. It cannot be changed after the first release |
| App record and listing | | Its own in App Store Connect and in Play Console |
| Apple distribution certificate | Yes, it belongs to the team | |
| Apple provisioning profile | | Its own |
| Google app signing key and upload key | | Its own. Never reuse the Marisela's Market key |
| Purchase products | | Only ids that start with `com.dacameragirl.sharktoothfinder.` Not created, prices not approved |
| Testers, reviews, statistics, privacy answers | | Its own |

**Never revoke the existing Apple distribution certificate**, even if a tool offers to. It can break builds of Marisela's Market. Choose "reuse".

## Check first

These are only visible after signing in, so they are not confirmed:

- [ ] The Apple membership is active and the current agreements are accepted
- [ ] Which name Apple and Google show publicly. If it is not the one wanted for this app, decide before creating the records
- [ ] `com.dacameragirl.sharktoothfinder` is free in both stores, and so is the name "Shark Tooth Finder" in App Store Connect
- [ ] The Google account type and the date it was opened. A personal account opened after November 13, 2023 must run a closed test with at least
      12 testers for 14 days in a row before an app can go public. Organization accounts and older personal accounts are not affected
- [ ] A public support contact. Google shows an email address in the listing. One is proposed. It is
      published only after a test message has arrived in Angela's inbox

## Order of work

1. **Approved:** create the app record in App Store Connect with the identifier above. Platform iOS, language English (U.S.). For SKU use `sharktoothfinder-ios`.
2. **Approved:** create the app in Play Console. App, not game. Free to download. Google does not let a free app become a paid one later, which suits the
   plan of a free app with an optional upgrade.
3. Choose who signs. Expo's build service is simplest, because `eas.json` is ready and it keeps separate Android keys for each app. The other way is own keys, see `RELEASE.md`.
4. Signed build to TestFlight for internal testers (preparation approved), and to Google's internal testing track (**ask first**). Neither is a public release.
5. Test with `DEVICE_TEST.md`.
6. **Approval:** send for review and publish.

Purchases stay off through all of this. Turning them on is a separate decision, in `BILLING_SETUP.md`.

## Sources, checked December 27, 2026

- [Google: testing requirements for new personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)
- [Apple: TestFlight overview](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/)
- [Apple: internal testers](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers/)
- [Expo: internal distribution](https://docs.expo.dev/build/internal-distribution/)
