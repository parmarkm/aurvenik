# P08 · Sales and billing evidence

Phase IDs in this release record reflect the plan at the time. See the [current numbering](../15-roadmap/development.md#phase-numbering-after-p09).

[Requirements](../16-tasks/foundation/P08.md) · [Owner walkthrough](../10-modules/30-finance/billing.md) · [Accounting decision](../17-decisions/012-practice-books.md) · [Manual and prompt coverage](../07-ai/operation-coverage.md)

The Owner authorised P08 after v0.1.95. Documentation commit `4de16d7` precedes the implementation. This exercise uses fictional, isolated data. Store checks exercise durable records, approval replay and rollback. Browser checks use the same local operations and human confirmations. No live rollout is approved.

## v0.1.96 · 21 December 2026

One integrated practice release. All rows use an Owner account, the [same local actions](../../shared/actions/billing.ts) and the [same Billing service](../../server/ports/billing.ts). The [practice fixture](../../tests/billingFixture.ts) supplies invented parties, products and rates. Amounts below demonstrate the arithmetic only.

| P08 acceptance | Operation | Implementation | Check and observation | Status |
| --- | --- | --- | --- | --- |
| SAL-01 | Configure billing terms | [Account mapping](../../shared/billingJournal/accounts.ts) and [setup](../../shared/billing/preview.ts) | [Chart checks](../../shared/billingJournal/index.test.ts) and [browser](../../tests/billing-orders.spec.ts) reviewed missing accounts and saved a ten-day policy. Conflicts and changes to a saved mapping failed. Changing terms left existing bookings intact. | Practice |
| SAL-02 | Prepare this wholesale invoice | [Order rules](../../shared/billing/orders.ts) and [buyer fields](../../web/billing/Buyer.tsx) | [Order tests](../../shared/billing/issue.test.ts) refused an incomplete buyer, missing permission and the wrong mapped outlet. [Mobile order](../../tests/billing.spec.ts) combined a local prompt with manual delivery and buyer details. | Practice |
| SAL-03 | Review prices and tax | [Issue](../../shared/billing/issue.ts) | [Rule tests](../../shared/billing/issue.test.ts) and [cash receipt](../../tests/billing-orders.spec.ts) split ₹120 into ₹114.29 revenue, ₹2.86 CGST and ₹2.85 SGST. Two ₹60 loaves less ₹20 plus ₹5 IGST yielded ₹105 on credit. Unresolved and mixed treatments stopped. | Practice |
| SAL-04 | Show unbilled counter receipts and confirm issue | [Receipt lookup](../../server/store/billing/review.ts) and [posting](../../server/store/billing/post.ts) | [Receipt checks](../../server/store/billing/receipts.test.ts) covered the IST boundary and a linked receipt with no profile lookup. [Store](../../server/store/billing/workflow.test.ts) confirmed one journal, one ₹120 receipt and 18 g of beans used once. Reusing a converted receipt failed. | Practice |
| SAL-05 | Reprint billing document 2 | [Numbering](../../shared/billing/series.ts) and [print layouts](../../web/billingPrint/index.tsx) | [Series](../../shared/billing/issue.test.ts) reset per GSTIN and April financial year. [Store](../../server/store/billing/workflow.test.ts) issued TI/2026/000001 and BS/2026/000001 for the taxable coffee and exempt latte. [Browser](../../tests/billing.spec.ts) showed the original branding and figures in A4 and thermal after editing settings. | Practice · physical printers pending |
| SAL-06 | Show customer receivables | [Balances](../../shared/billing/rows.ts), [journal](../../shared/billingJournal/index.ts) and [close](../../server/store/closingReview.ts) | [Ledger](../../server/store/billing/workflow.test.ts) matched ₹126 due on 4 January 2027, reduced by ₹21 then increased by ₹10.50 to ₹115.50. [Checkout](../../server/store/billingCheckout.test.ts) included units in usage, excluded debt from paid history and required a recount before signature. | Practice |
| SAL-07 | Prepare a pre-order | [Booking review](../../shared/billing/preview.ts) and [allocation](../../server/store/billing/allocation.ts) | [Stock tests](../../server/store/billingCheckout.test.ts) protected the last loaves from competing carts. [Reservation tests](../../shared/billing/notes.test.ts) showed no fiscal document or journal at booking. | Practice · advance timing only |
| SAL-08 | Fulfil or cancel a pre-order | [Checkout](../../server/store/checkout.ts) and [stock](../../server/store/stock.ts) | [Approval](../../server/store/billing/approval.test.ts) rechecked quantities, expiry, allocation and frozen terms. [Browser](../../tests/billing-orders.spec.ts) exercised both outcomes. Cancellation freed stock. Conflicting outcomes failed. | Practice |
| SAL-09 | Prepare a credit or debit note | [Original line adjustments](../../shared/billing/notes.ts) | [Split credits](../../shared/billing/notes.test.ts) preserved tax rounding after a rule change. [Source guards](../../server/store/books-billing.test.ts) blocked manual reversal. [Cash adjustment](../../server/store/billing/workflow.test.ts) created ₹120 due for refund without returning stock or paying out. | Practice · P09 owns funds |
| SAL-10 | Open billing and review an edited proposal | [Commands](../../shared/billingPrompt.ts), [routes](../../server/billing.ts) and [authority](../../server/store/billing/access.ts) | [Routing](../../modules/operations/billing.test.ts) and [permissions](../../tests/settings-access.spec.ts) exercised Owner and six denied roles. [Store](../../server/store/billing/recovery.test.ts) rolled back a forced audit failure and retried across restart. [Browser](../../tests/billing.spec.ts) checked a lost response, private view and staff switch. | Practice · no live provider |

## Reproduction

Use Linux, Node 24.22.3, pnpm 11.25.0, PGlite and local Chromium in an isolated checkout. Install with `pnpm install --frozen-lockfile`. The browser steps use the compiled application and disposable counters. Keep all business and personal information fictional.

```bash
AURVENIK_BASE_SHA=4de16d7 pnpm check:drift
pnpm lint
pnpm build
pnpm exec vitest run --maxWorkers=3 --testTimeout=90000 --hookTimeout=90000
pnpm exec vitest run server/billing.test.ts server/store/billing server/store/books-billing.test.ts server/store/books-payables.test.ts shared/billing web/billing modules/operations/billing.test.ts shared/books server/store/closing*.test.ts server/store/{staffDirectory,customerCheckout,saleMaterials,saleMaterialsStock,stock,stockPriority,stockAllocation}.test.ts --maxWorkers=2 --testTimeout=120000 --hookTimeout=120000
pnpm exec playwright test --workers=1 --timeout=120000 tests/{billing,billing-orders,counter-shift,practice-day,books-switch,customer-checkout,checkout,settings-access,night-close,stock-pos,product-sales,local-assistant}.spec.ts
pnpm exec playwright test --workers=1 --timeout=120000 tests/{billing,billing-orders,night-close,closing-prompts,company-mapping,books-reversal,counter-shift,practice-day}.spec.ts
```

[Books](../../server/store/books.ts) owns postings. Billing owns its [event history](../../server/store/billing/rows.ts), numbering, review and approvals. Checkout owns sale and inventory consumption. The close receives additional fulfilment identifiers through its sales reader. Existing paid-history callers may still add a filter. [HTTP substitution](../../server/billing.test.ts) and [form conversion](../../web/billing/proposal.test.ts) exercise the boundaries independently. The new dependency grants cover these operations, tax assessment, the local action pack, UI and printing. No new package or drift-check exemption was added.

## Local results

**10 of 10 acceptance IDs verified in practice.** The following counts are separate, overlapping runs.

- Drift passed. The graph contains 998 production files across 334 owners with zero cycles. All 21 architecture and checker tests, 8 service and ownership tests, and 979 action and workflow tests passed. Compared typed contracts with `6504a925f6`, `7a492fdd9a` and `4de16d7f9d`. The first comparison exposed an incompatible paid-history query and a changed reversal error type. Filtering inside the query keeps callers free to narrow the result. The Books command now supplies the specific billing message while preserving the original helper contract.
- The initial full Vitest run on an intermediate checkout passed 3,768 of 3,769 tests. The second-signer test exposed an unintended direct dependency on the sales table. [Closing](../../server/store/closingReview.ts) now uses its existing injected sales reader, with a dedicated [adapter](../../server/store/saleRows.ts) for credit fulfilments. The original [staff test](../../server/store/staffDirectory.test.ts) was unchanged. The corrected implementation passed 146 of 146 focused tests in 26 files, including the previously failing case. All seven checkout and staff tests passed again after the [test fixture](../../tests/billingCheckoutFixture.ts) was separated.
- Chromium passed 27 of 27 cases, then 12 of 12 targeted and repeat cases after the integration fixes. These covered desktop and mobile, keyboard approval, cancellation, reprint, manual fallback, late sales, restart, cutoff and expiry. The [shift](../../tests/counter-shift.spec.ts) produced 10, transferred 7, sold 5 and recorded damage before sign-off. Reviewed one-page A4 and thermal PDF output.
- TypeScript and the production build passed. Vite flagged the 864.51 kB main chunk. Lint reported zero errors and ten existing size warnings outside the changes. [CI](../../.github/workflows/architecture.yml) includes both billing browser files and runs the full suite on the pushed revision.

## Recovery and review

1. Stop the practice instance and copy its complete data directory before changing builds. Work on separate copies with the original configuration. Preserve the original backup and any later records.
2. The local upgrade exercise compared the saved ₹180 receipt, three users, cart, stock, journal, audit and company profile with seven revisions, six sections and two document versions. A replay retained the original receipt. A distinct second order increased the total to ₹360 exactly once. Restoring another copy independently returned the original ₹180 state. [Billing recovery](../../server/store/billing/recovery.test.ts) additionally verifies documents, journal and stock after a forced failure, retry and restart.
3. For a real incident stop writes, compare operations, notes, documents, balances and audit against the authoritative records and reapply [erasure safeguards](../10-modules/26-customers/privacy.md) first. Never overwrite newer activity with a restored practice copy.

Inspect the merchandise, dates, local effective rules, supplier and recipient registrations and retention requirements before using any real data. No legal validation, live e-invoicing, filings, real customer processing, LAN trial, real model session or physical print was performed. Payment and refund execution, cost valuation and statutory reconciliation remain P09, P12 and P13 respectively.

## v0.1.97 · Portable worksheet imports

The v0.1.96 release `af69286` passed 3,787 local tests and the [GitHub verification](https://github.com/parmarkm/aurvenik/actions/runs/50814010888). The Owner then reported missing `Sheet` and `Worksheets` exports during the Mac build. The Linux build had missed a case-insensitive resolution conflict. This maintenance release covers startup only. The sales rehearsal and P09 boundary remain unchanged.

| ID | Acceptance | Verification |
| --- | --- | --- |
| BUILD-01 | The same recipe-trial worksheet UI builds with either filename lookup. Existing imports and public exports remain compatible. | Passed in simulation. The original [record screen](../../web/trials/Record.tsx) import failed in a disposable Linux copy with `Worksheets.ts` aliased to `worksheets.ts`. With the same alias in place the fixed `pnpm dev:demo` built, started and returned HTTP 200. The [worksheet workflow](../../tests/recipe-worksheet.spec.ts) passed. |
| BUILD-02 | Detect this ambiguity locally and in CI without changing existing contract or permission checks. | The [architecture tests](../../scripts/architecture/boundaries.test.mjs) caught the original ambiguous import and exact case collisions. The same check accepted the separate view name. The [contract checks](../13-testing/module-checks.md) include `af69286` and both release baselines. |

The [view](../../web/trials/WorksheetViews.tsx) is byte-for-byte unchanged. [The existing path](../../web/trials/Worksheets.tsx) retains its exports. No new business action, model permission, data change or dependency was required. Native macOS and physical printers were unavailable. Use `git pull --ff-only origin main` and `pnpm dev:demo` from an existing checkout. Keep the practice data directory intact.

- `pnpm build` succeeded. `pnpm lint` reported zero errors and ten existing warnings. The existing Vite main chunk size warning remains.
- `pnpm exec vitest run web/trials shared/trials modules/operations/trials.test.ts modules/operations/trialPrompt.test.ts --maxWorkers=2` passed all 94 tests.
- `pnpm exec playwright test --workers=1 --timeout=120000 tests/{recipe-import,recipe-run,recipe-worksheet,checkout,counter-shift}.spec.ts` passed all eight cases. They included manual and prompt trial access, worksheet edits, print preview, checkout retries and the 10 → 7 → 5 practice shift.
- `AURVENIK_BASE_SHA=af69286 pnpm check:drift` passed all 23 checker tests, 8 service and ownership tests and 979 AI action and workflow tests. The dependency scan found no cycles. All three typed contract comparisons passed.
