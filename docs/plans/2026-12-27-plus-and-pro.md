# Plus and Pro implementation plan (1.1.0)

**Goal:** two paid memberships, Plus and Pro, complete and tested before any purchase is switched on.

**Branch:** `release/1.1-memberships`. 1.0.0 stays as it is (packages, checksums and rollback in `release-manifest.json`).

**Spec:** Angela's message of December 27, 2026, sections 1 to 9. Its decisions are repeated here.

## Fixed decisions

- Plus: $4.99 monthly, $39.99 yearly. Pro: $9.99 monthly, $79.99 yearly. Seven-day trial on yearly plans for eligible new subscribers.
- No lifetime purchase and no permanent free scanning. Onboarding, plans, privacy, terms, help and the basic guide are open to everyone.
- Saved finds always stay readable, editable, exportable, restorable and deletable, whatever the membership.
- Prices and trial eligibility shown in the app always come from the store, never from this file.
- Real purchases and store submission stay off until Angela approves.
- Creator credit: "Created by Angela Hudson Nelson, Founder & Creator, DaCameraGirl Studios".

## Rules that follow from the evidence

- The Paleontological Society states that fossil shark species cannot be identified from isolated teeth. The identifier therefore compares *tooth types* and may answer "cannot tell". It never shows a percentage.
- A size, age or place without a source in `docs/FOSSIL_SOURCES.md` is shown as "No sourced figure".
- Drawings are original diagrams. They are labeled as diagrams, not specimens.
- New fields on a find are optional, so older finds keep loading.

## Build modes (`src/data/billing.ts`)

| `EXPO_PUBLIC_BILLING` | Store | Access |
|---|---|---|
| not set | none | Preview: everything open, says that nothing is for sale |
| `test` | Web: pretend store. Phones: the store's sandbox | Enforced |

There is no value for real sales. Adding one is a separate, approved change.

## Parts and interfaces

| # | Part | Files | Provides |
|---|---|---|---|
| 1 | Tiers and rules | `services/entitlement.ts` | `Tier`, `PLANS`, `checkMembership`, `activeTier`, `allows(tier, feature)` |
| 2 | Store | `services/store*.ts`, `storeRules.ts`, `playSignature.ts`, `membershipStore.ts` | trial offers, plan changes, verified purchases |
| 3 | Plans screen | `data/plans.ts`, `components/MembershipModal.tsx`, `services/membership.tsx` | `useMembership()` with `can(feature)` |
| 4 | Specimen record | `types/domain.ts`, `services/specimen.ts`, `backupFormat.ts` version 2 | `SpecimenRecord` on a find |
| 5 | Collection file on phones | `services/collectionDisk*.ts` | removes the size limit of the phone's key-value storage |
| 6 | Reference library | `data/toothTypes.ts`, `components/ToothDrawing.tsx`, `LibraryModal.tsx` | `TOOTH_TYPES` with sources |
| 7 | Identification | `services/identify.ts`, `components/IdentifyModal.tsx` | `identify(observations)` |
| 8 | Measurement | `services/geometry.ts`, `components/AnalyzeModal.tsx`, compare view | `measureTooth(landmarks, scale)` |
| 9 | Records | `components/SpecimenEditor.tsx`, filters in My finds | categories, condition, photos, history |
| 10 | Maps | `services/mapClusters.ts`, map screen | clusters, filters, overlays, protected places |
| 11 | Insights | `services/analytics.ts`, `components/InsightsModal.tsx` | figures from saved finds only |
| 12 | Reports and export | `services/report.ts`, `exportData.ts`, `shareFiles*.ts` | PDF, CSV, JSON |
| 13 | Tests, docs, website text, release | `ml/test_*_browser.py`, `.maestro`, `docs`, `site` | evidence |

## What people are most likely to hit, and the test that covers it

1. Subscription ends with many finds saved: all open, edit, export, delete. New scans stop. (`test_membership_browser.py`)
2. No signal at the beach: the last verified membership counts for a limited time. (`entitlement.test.ts`)
3. Pro to Plus: Pro lasts until the paid period ends, and the button does not hang. (`storeRules.test.ts`)
4. A report or export shared with others: protected places never leave the phone, even when places are included. (`proRecords.test.ts`, `test_pro_browser.py`)
5. Notes containing HTML, quotes, commas or a leading `=`: harmless in PDF and spreadsheets. (`proRecords.test.ts`)

## Review

December 27, 2026: a separate Claude Code review pass read the whole branch, including billing, stored data and CI. It is an automated
review, not one by a person. It reported 14 problems, all fixed the same day. The most serious: a place protected on the screen but not saved
yet could be exported, a damaged collection file could hide all finds although a good spare existed, and a buyer whose purchase could not
be verified was told that nothing had changed. The rules have unit tests. Not covered by a test: closing the editor during a save, and
the wording after a failed purchase. On iPhone, the library window and offline renewal need a simulator or device.

## Where checks run

The HP is short on memory. Type check and unit tests run there one at a time. Web builds, browser journeys and both phone apps run on GitHub.
