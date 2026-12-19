# P01 · Company and site practice evidence

[Handoff](current-status.md) · [Phase dependencies](../15-roadmap/development.md) · [Release checks](../13-testing/release-checklist.md) · [Company guide](../10-modules/01-master-data/company.md)

Each version below uses isolated practice data. Run `pnpm dev:demo` with Node 24 and pnpm 11.25.0 and sign in as Owner. The practice checks use the server’s configured default route with inference unavailable. The company prompts resolve locally. Shop LAN inference, physical devices and live operations remain separate trials.

## v0.1.60 · ORG-001

**F01 → P01 → [ORG-001](../16-tasks/foundation/ORG-001.md)**. Owner review of `company.create` in [General](../../web/settings/company/CompanyCard.tsx) or by [local prompt](../../shared/companyPrompt.ts) reaches the same [server operation](../../server/company.ts). The [store](../../server/store/company.ts) records one company and its audit in the same transaction.

| Acceptance | Observed practice result |
| --- | --- |
| ORG-001-A | Fresh setup required the Owner. On an isolated v0.1.59 copy, the initial company was empty. One ₹180 receipt, three users, the open bread cart, 10 available loaves, menu, materials, batches and settings were identical after upgrade. |
| ORG-001-B | [Keyboard and prompt](../../tests/company.spec.ts) saved the same fictional name and explicit type with one audit each. Switching between a prompt and manual fields required a fresh review. [Restart](../../tests/company-counter.spec.ts) retained the record. |
| ORG-001-C | [Prompt tests](../../shared/companyPrompt.test.ts) kept ambiguous or incomplete fields blank and rejected mixed requests. Editing invalidated confirmation. Cancellation left no record. Both input paths worked with inference offline. |
| ORG-001-D | [API checks](../../server/company.test.ts) denied unauthorized roles and stale sessions. [Switching](../../tests/company-switch.spec.ts) during review removed the draft, denied the Barista both API methods and let the returning Owner start fresh. |
| ORG-001-E | [Duplicate and conflicting requests](../../server/company.test.ts) left one creation and one audit. The [dropped browser reply](../../tests/company.spec.ts) recovered with the identical approved payload. |
| ORG-001-F | [An interrupted audit](../../server/store/company.test.ts) rolled back the write. After restart the same approval succeeded once. A separate restore on the previous release matched the pre-upgrade records. |
| ORG-001-G | [The counter trial](../../tests/company-counter.spec.ts) dropped the checkout response, recovered a single ₹180 sale and reprinted its original brand after restart. A second sale brought takings to ₹360. The [settings trial](../../tests/company.spec.ts) covered 320 and 1280 px and keyboard confirmation. |

**Upgrade rehearsal.** On a disposable instance of [the previous build](https://github.com/parmarkm/aurvenik/tree/f3dda55), create three users, save a trading name, take a ₹180 sale and reserve one loaf in a second cart. Stop the server. Copy the data directory twice. Open one copy with the new build and compare the stored receipt, sales, settings, menu, staff, carts, batches and materials. Repeat after company creation and restart. Replay the original request, then make a separate sale. Open the untouched second copy with the old build and compare starting records. Keep live directories separate. Never downgrade a database in place.

**Result.** 7/7 practice criteria passed. `pnpm dev:demo` on a fresh copy opened the Owner setup, the local General prompt and the POS after confirmation. `pnpm test --maxWorkers=3` passed 2,020 tests in 175 files. `pnpm exec playwright test` used an isolated port and three workers. 188/194 passed initially. All six failures involved outdated notice fixtures. The [fixture repair](../13-testing/pos-fixtures.md) and reruns of all affected specs passed 25/25, covering all 194 distinct cases across the runs. `pnpm build` passed with the existing large bundle warning. `pnpm lint` had zero errors, 16 prior length warnings and one added length warning in the barcode test. Chromium captured the print call without a physical printer.

## v0.1.61 · ORG-002 · Trading brand

**F01 → P01 → [ORG-002](../16-tasks/foundation/ORG-002.md)**. [Owner review](../../web/settings/company/TradingBrandCard.tsx) and [prompts](../../shared/tradingBrandPrompt.ts) read or link the same [trading profile](../../server/store/tradingBrand.ts) through `company.showBrand` and `company.linkBrand`.

| Acceptance | Observed practice result |
| --- | --- |
| ORG-002-A | [Keyboard and prompt](../../tests/company-brand.spec.ts) reached the same preview. Cancelling left the brand unlinked. Restart preserved the confirmed link. |
| ORG-002-B | The [access policy](../../server/staff-policy.test.ts) restricts the read and write to Owner. Missing company and stale name failed. Unsaved General edits blocked review. |
| ORG-002-C | [Server tests](../../server/tradingBrand.test.ts) covered races, conflicting input and actor, one audit and exact replay. The browser recovered a lost response using the same request. |
| ORG-002-D | Changing the name and logo retained the original link, company and issued sale. After reload the Owner saw both names. |

**Result.** 4/4 practice criteria passed. `pnpm exec vitest run` passed 250 focused access, operation and prompt checks. The separate server run passed 63 checks including the brand tests, with some overlap. `pnpm exec playwright test` passed all 12 company, settings-prompt and checkout checks. The upgrade and restore rehearsal passed. Build and lint passed with the bundle warning and 17 length warnings.

## v0.1.62 · ORG-003 · Operating sites

**F01 → P01 → [ORG-003](../16-tasks/foundation/ORG-003.md)**. The [site editor](../../web/settings/company/SitesCard.tsx) and [prompt](../../shared/sitePrompt.ts) use `company.addSite` as Owner. [Storage](../../server/store/sites.ts) normalizes a code and creates a separate stable ID.

| Acceptance | Observed practice result |
| --- | --- |
| ORG-003-A | [Keyboard and mobile prompt](../../tests/company-sites.spec.ts) created two sites at the same address. Both distinct sets of activities survived reopening. |
| ORG-003-B | An incomplete entry, cancelled review, changed location, invalid state, unauthorized request and missing company or brand did not create a site. |
| ORG-003-C | [Server checks](../../server/sites.test.ts) covered normalized duplicates, races, conflicts and restart. A lost response recovered through the same command with one audit. |
| ORG-003-D | The browser compared the full sample batch list before and after site creation. Stock did not change. The signed-in counter and receipt regression passed. |

**Result.** 4/4 practice criteria passed. `pnpm exec vitest run` passed 292 focused company, site, access and prompt checks. `pnpm exec playwright test` passed 14 company, settings-prompt and checkout cases. Build, lint, upgrade and restore passed with the existing bundle and 17 length warnings.

## v0.1.63 · ORG-004 · Reviewed registration periods

**F01, F03 → P01 → [ORG-004](../16-tasks/foundation/ORG-004.md)**. Owner-only [General settings](../../web/settings/company/Registrations.tsx) and [local prompts](../../shared/registrationPrompt.ts) use `company.recordRegistration`. The [store](../../server/store/registrations.ts) checks dates and site state again within the transaction.

| Acceptance | Observed practice result |
| --- | --- |
| ORG-004-A | [Keyboard and prompt reviews](../../tests/company-registration.spec.ts) saved one sample GSTIN at two Maharashtra sites with distinct records. Reopening preserved both and the company. |
| ORG-004-B | Status on both endpoints was Unregistered for the reviewed site and Unknown on the next day. Reversed dates and overlaps failed. Adjacent records succeeded. |
| ORG-004-C | [API and storage checks](../../server/registrations.test.ts) rejected incorrect format, state, site and access. Editing a reviewed date removed confirmation. |
| ORG-004-D | Duplicate and conflicting submissions, dropped response, restart and one audit per interval passed. Operational stock and receipt values were unchanged. |

**Result.** 4/4 practice criteria passed. `pnpm exec vitest run` passed 330 focused tests. The final shared rules also passed 69 server and access tests. An initial Chromium run overlapped a rebuild and one page returned 404. With a stable build, `pnpm exec playwright test` passed all 17 company, settings-prompt and checkout checks. Build, lint, upgrade and restore passed with the existing bundle and 17 length warnings. No official GST verification was performed.

## v0.1.64 · ORG-005 · Record mapping

**F01, F03 → P01 → [ORG-005](../16-tasks/foundation/ORG-005.md)**. The [Owner preview](../../web/settings/company/MappingCard.tsx) and [local prompt](../../shared/mappingPrompt.ts) use `company.previewMapping`. The [server](../../server/store/mapping.ts) reads a consistent snapshot for each request.

| Acceptance | Observed practice result |
| --- | --- |
| ORG-005-A | [Keyboard and prompt](../../tests/company-mapping.spec.ts) returned the same result at 320 and 1280 pixels. [The three-source check](../../server/mapping.test.ts) matched a ₹120 sale to CAF and 10 actual units from a plan of 14 to BAK. A ₹210 gross supplier bill stayed unresolved with two possible sites. |
| ORG-005-B | [Mapping tests](../../shared/mapping.test.ts) and API tests covered empty history, unknown dates or registrations, a missing brand, multiple eligible sites and complete totals across two pages. Anonymous and Barista requests were denied. |
| ORG-005-C | Two reads and a restart preserved sales, bills, site data, registrations, stock and activity. The read-only transaction wrote no assignments or document numbers. |
| ORG-005-D | A second sale and retry increased the report once. Refresh showed ₹240 across two ₹120 receipts. [The complete setup](../../tests/company-phase.spec.ts) preserved the sale made before setup. |

**Result.** 4/4 practice criteria passed. `pnpm exec vitest run` passed 364 focused tests in 18 files. `pnpm exec playwright test` passed all 48 selected Chromium tests, including the five-step Owner walkthrough, counter restart, receipt printing, material bills and the practice day. `pnpm build` passed with a bundle size warning. `pnpm lint` had 17 length warnings and zero errors.

## P01 exit demonstration

**23 of 23 acceptance criteria verified in practice.** Repeat the upgrade rehearsal above with v0.1.64 and inspect the preview before setup. Both the ₹180 receipt and the completed batch were unresolved. Follow the [Owner guide](../10-modules/01-master-data/company.md) with a fictional company and brand, sites BAK and CAF, and one sample Maharashtra GSTIN covering the record date at both sites. The receipt became a candidate for CAF and the 12 produced units for BAK. The counter still showed 10 available loaves. Produced and available quantities serve different purposes.

Repeat all six approved requests with their original IDs and inspect the preview after restart. Neither replay nor preview added activity. The original records, pending cart and staff remained unchanged. A separate sale with retry brought the total to ₹360. On a separate copy the prior build recovered the original ₹180 sale and 10 available loaves. The backup held no supplier bills. The separate ORG-005-A test used a ₹200 bill plus ₹10 recorded tax and left the receiving site for human review.

The preview proposes matches only. A real migration, correction of confirmed identity or site records, GST verification, accounting entries and shop-scale performance checks remain outside this practice release.
