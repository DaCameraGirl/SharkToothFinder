# Billing setup

**No purchases exist in the app, and none can be made.** This is the plan to follow after Angela approves `PRICING_PROPOSAL.md`.
Prices below are proposals.

## Products

| Product id | Type | Proposed price |
|---|---|---|
| `com.dacameragirl.sharktoothfinder.plus.monthly` (not in the app yet) | Subscription, one month, group "Plus" | $2.99 |
| `com.dacameragirl.sharktoothfinder.plus.yearly` | Subscription, one year, group "Plus" | $14.99 |
| `com.dacameragirl.sharktoothfinder.plus.lifetime` | One-time, non-consumable | $29.99 |

Product ids can never be reused after deletion in either store, so create them only after approval.

## Rules the app must keep

- Scanning, backup, restore and export stay free.
- The free limit stops new saves only. Finds already saved can always be opened, edited, exported and deleted.
- With no signal, the last known purchase still counts. A store outage never locks anyone out.
- Price, length and renewal terms come from the store and are shown next to the button, with links to the terms and privacy pages.
- Restore Purchases is always visible. Managing a subscription opens the store's own page.
- No account and no server. The store is the only record of a purchase.

## Steps

1. Owner: in the existing Apple and Google accounts (`STORE_ACCOUNTS.md`), check that the paid app agreements, tax and bank details are complete.
2. Owner: create the approved products and enter the approved prices.
3. Add store billing to the app, switched off by default.
4. Test in Apple's sandbox and with Google license testers. No real money moves in either.
5. Owner approves switching it on.

## Sandbox checklist

- [ ] Buy each approved product, cancel halfway, card declined
- [ ] Restore on a second device and after reinstalling
- [ ] Renewal, expiry, grace period, refund
- [ ] Start with no signal, both before and after buying
- [ ] Pending purchase that is approved later (Ask to Buy, slow cards)
- [ ] At the free limit: saving is stopped with a clear message, and everything else still works
- [ ] After expiry with more finds than the limit: all are readable and exportable
