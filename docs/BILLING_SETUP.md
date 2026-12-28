# Memberships and billing

**Nothing is for sale, and no build can make a real sale.** Prices were set by Angela on December 27, 2026. Products do not exist in either
store yet. Creating them, and switching sales on, each need her approval.

## Products

| Product id | Apple level in the group | US price | Trial |
|---|---|---|---|
| `com.dacameragirl.sharktoothfinder.plus.monthly` | 2 | $4.99 | None |
| `com.dacameragirl.sharktoothfinder.plus.yearly` | 2 | $39.99 | 7 days, new subscribers |
| `com.dacameragirl.sharktoothfinder.pro.monthly` | 1 | $9.99 | None |
| `com.dacameragirl.sharktoothfinder.pro.yearly` | 1 | $79.99 | 7 days, new subscribers |

All four belong to **one Apple subscription group**, so nobody can pay for two at once and Apple gives one trial per person. In Google Play
each id is its own subscription with one auto-renewing base plan, and the yearly ones have an offer for new customers. Product ids can
never be reused after deletion.

There is no lifetime purchase and no permanent free scanning.

## Who can do what

| | No membership | Plus | Pro |
|---|---|---|---|
| Open, edit, export (table and data file), back up, restore and delete saved finds | Yes | Yes | Yes |
| Read records, measurements and history made with Pro | Yes | Yes | Yes |
| Guide, plans, terms, privacy, help, plain map | Yes | Yes | Yes |
| Scan, save new finds, measure with a coin, compare, look for repeats | | Yes | Yes |
| Identify, analyze, records, library, map tools, insights, PDF | | | Yes |

The rules are in `src/services/entitlement.ts`.

## Build modes

| `EXPO_PUBLIC_BILLING` | Store | Access | Where it may go |
|---|---|---|---|
| not set, or anything else | None | **Closed.** Paid tools are locked, and left out of the build | GitHub Pages, release candidates |
| `test` | Web: a pretend store. Phones: the store's sandbox | Enforced | CI, TestFlight and Google's internal testing |
| `private` | None | Everything is open | Our own machines and phones, CI. Never uploaded |

A missing or misspelled setting locks. For local work, start the app with `EXPO_PUBLIC_BILLING=private npm start`.

**Why the paid tools are left out of the public web build:** a web page runs on the visitor's computer, so a check in it can be edited away. Code
and files that are not there cannot be switched on. The same goes for closed phone builds.

**What this does not cover:** this repository is public, so anyone who can build software can read the code and build an open version. Only making
the repository private would change that, and it is Angela's decision. GitHub Pages for a private repository needs a paid GitHub plan.

## How it behaves

- Prices, trial length and eligibility always come from the store. Renewal terms stand beside each button.
- A purchase counts only when verified: by Apple's signed transactions on iPhone, by Google's signature on Android. Android needs
  `EXPO_PUBLIC_PLAY_LICENSE_KEY` from the Play Console. Without it, no Google purchase is trusted.
- The last answer of the store is kept in the iPhone keychain or Android keystore, never in ordinary app storage. A membership written into ordinary storage is ignored.
- The last check stands before saving: a new find, a record or a measurement is refused without the membership for it, whatever the screen showed.
- Refunded, revoked, pending, expired and repeated transactions do not count.
- Upgrade: at once, with credit for unused time. Downgrade: at the end of the paid time. Month to year and back: at once.
- No signal: the last answer counts up to 7 days past the end date. Google gives the app no end date, so there it counts 30 days.
- An iPhone without a signal can answer "nothing owned" from its own records. When a plan that was going to renew has just ended, the app
  therefore keeps the 7 days, unless the store has a record that it ended or was refunded. The price of this: someone whose renewal failed
  can also keep access for up to 7 days. Must be confirmed in airplane mode with a sandbox purchase.
- A clock set back by more than a day ends the offline allowance.
- The store account decides, not the phone. Signing in with another store account shows that account's membership. Finds belong to the phone.

**Known limit.** Checks run on the phone, because there is no server. A person who modifies the app can get around them. Apple and Google both
recommend a server for this. It costs money and holds purchase data, so it is Angela's decision. The app works correctly without one.

## Trial, renewal and price wording

Read on the stores' own pages on December 28, 2026. The sentences are `STORE_RULES` in `src/data/plans.ts`. The purchase screen shows them and
the website's terms repeat them. `ml/test_site.py` fails when they differ. Read the pages again before switching sales on.

| | Apple | Google | What we say |
|---|---|---|---|
| Trial, to pay nothing | Cancel at least 24 hours before it ends | Cancel before it ends | At least a day before |
| After cancelling a trial | Cannot be started again | Access may end at once | May stop right away |
| Charge for a renewal | Up to 24 hours before | Up to 48 hours before | Cancel at least two days before |
| Price goes up | Notice, and consent where required | Notice, may need agreement | The store tells you, and asks where required |

Sources: support.apple.com/en-us/118428, Apple Media Services terms, play.google.com/about/play-terms, support.google.com/googleplay/answer/7018481.

## Before switching on

1. Owner: paid app agreements, tax and bank details complete in both existing accounts (`STORE_ACCOUNTS.md`).
2. Owner approves creating the four products.
3. Build with `EXPO_PUBLIC_BILLING=test` (profile `sandbox` in `eas.json`), signed, and work through the list below in TestFlight and Google's internal testing. No money moves.
4. Update the store privacy answers, terms and privacy page.
5. Owner approves switching sales on. That is a separate code change with its own review.

## Sandbox list, not run

Not possible until signed builds and products exist. Do on iPhone and on Android.

- [ ] Each of the four products: buy, cancel halfway, card declined
- [ ] Trial on a yearly plan, cancelled before it ends, and turning into a paid year. Not offered a second time
- [ ] Plus to Pro, Pro to Plus, month to year, year to month. Never two at once
- [ ] Renewal, end after cancelling, failed payment, refund
- [ ] Restore after reinstalling and on a second device. Another store account gets nothing
- [ ] Start without a signal before and after buying
- [ ] Approval by a parent (Ask to Buy) and slow cards
- [ ] After the end: finds, records and photos open, change and export. New scans stop
- [ ] Manage or cancel opens the right store page
