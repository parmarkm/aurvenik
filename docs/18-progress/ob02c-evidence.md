# v0.1.108 · Sale readiness before payment

30 December 2026 · P10 [OB-02C](../16-tasks/foundation/OB-02C.md) · [Cashier steps](../10-modules/18-pos/sale-readiness.md) · [Handoff](current-status.md)

The Owner approved [the reviewed brief](https://github.com/parmarkm/aurvenik/commit/ec52f9e382e0da5fe08b11abfb5061ab99bd93fd). The [implementation boundary](https://github.com/parmarkm/aurvenik/commit/c1f422a1e5918d19b4631efef2d2e82176d3588f) was committed and verified on GitHub before wiring. Practice starts from [v0.1.107](ob02cp-evidence.md). No demo exceptions or automatic approvals were added.

**8 of 8 acceptance cases passed in isolated practice.** No change to the Owner release decision or shop readiness.

## Acceptance evidence

| ID | Operator and operation | Implementation and observed practice result |
| --- | --- | --- |
| OB-02C-01 | Cashier, review and checkout | [API exercise](../../tests/readiness-api.test.ts) presented the ₹99 drink alone and with a reserved purchased juice. Both returned `NO_RECIPE`. Validate and charge refused both. Stock, inventory, Sales and held orders were unchanged. Removing only the drink used receipt 1 for ₹45 and left one juice. The [browser exercise](../../tests/sale-readiness.spec.ts) kept the basket editable. |
| OB-02C-02 | Recipe team, Owner decision and cashier recheck | [Eligibility](../../server/store/recipes/approval.ts) and [identity checks](../../server/store/recipes/approvalScope.test.ts) separated same-name products and installations. Missing, zero and excessive yields, inactive or ineligible items, missing mapping and conflicting packaging could not clear a sale. [Withdrawal and reapproval](../../server/store/readiness.test.ts) changed the reference even with the same recipe. Recorded usage identified decisions 1 and 3. |
| OB-02C-03 | Counter operator, two servings | [Inventory planning](../../server/store/saleMaterials.ts) and [movement checks](../../server/store/readiness.test.ts) used 37 g beans and 240 g milk for two of four servings from 73 g and 480 g. Two cups were consumed. A new explicitly approved empty packaging list used the same grams and zero cups. The two reviews alone moved nothing. |
| OB-02C-04 | Cashier, shortage and concurrent checkout | [Shared demand and lot checks](../../server/store/saleMaterialsStock.test.ts) covered combined demand, held and expired lots and the last serving. [Sale tests](../../server/store/readiness.test.ts) blocked missing cups and admitted only one of two contenders. Cashier responses omitted weights and material names. [Outlet checks](../../server/store/stock.test.ts) protected existing reservations. |
| OB-02C-05 | Production, outlet receipt and cashier sale | [Practice shift](../../tests/practice-day.spec.ts) produced 10, transferred 7 and sold 5 for ₹300. Three stayed in the bakery and two at the outlet before one waste entry. Close showed 3 and 1. [Legacy allocation](../../server/store/readiness.test.ts) accepted two finished picks for two units with no raw issue and rejected one pick. [Purchase](../../tests/purchased-stock.spec.ts) covered barcode and name, manual and local prompt. |
| OB-02C-06 | Counter staff, hold and recovery | [Cart](../../server/store/carts.test.ts), [claimed hold](../../tests/hold-claim.spec.ts), amendment and cancellation kept their own version and release rules. [Commit failure](../../server/store/checkout/automatic.test.ts) rolled back the issue, allocation, audit and sale. [Checkout recovery](../../tests/checkout.spec.ts) lost the response, reloaded, recovered ₹180, then reached ₹360 on a separate order. Reprint read the saved receipt. A changed reviewed request under the same ID returned 409. Exact historic replay is rehearsed below. |
| OB-02C-07 | Cashier, Owner and Billing | [Tender controls](../../server/store/paymentSettings/index.test.ts) and [counter tests](../../tests/checkout-tender.spec.ts) covered cash, card, split and UPI. [Sandbox](../../server/store/upiSandbox/index.test.ts) rejected a new QR after a recipe change and preserved the confirmed attempt for reconciliation without a sale. [Billing](../../server/store/billing/readiness.test.ts) rejected a stale proof after reapproval and kept the advance through refused fulfilment. After fresh clearance a repeated issue posted once. [Saved receipt conversion](../../tests/billing-orders.spec.ts) retained the payment. |
| OB-02C-08 | Counter, Billing and production permissions | [Browser parity](../../tests/sale-readiness.spec.ts) covered keyboard, 375 px, local requests with no model, recheck, wrong label, transport failure, switching to manual review and cancellation. No prompt claimed or paid. [Signed sessions](../../tests/readiness-api.test.ts) denied a Chef, cross-origin request, forged status, invalid proof and signed-out session. [Outlet change](../../server/store/readiness.test.ts) denied review, claim and charge for the old ticket. |

## Module and AI review

[Counter access](../../server/store/counterAccess.ts) shares the original staff and outlet policy with Holds. The [read-only review](../../server/store/readiness.ts) reads current Menu, authorized cart or hold, stock and the trading day. Recipes returns eligibility within that transaction. Inventory records the exact decision under optional `sale.clearance` in existing movement JSON. Billing adds the decision to its own preview proof. A previously paid operation is resolved before new-sale checks. There is no schema migration.

Reviewed [public names](../../scripts/architecture/public.json) and [dependencies](../../scripts/architecture/dependencies.json) for the readiness operation, shared inputs and comparisons, Recipes and Inventory reads, payment callers, local prompt parser, browser API, review dialog and hook. The [action guide](../07-ai/action-guide.md) and [coverage](../07-ai/operation-coverage.md) describe the same authorized operations. An initial compatibility run identified a stronger database dependency on existing callers. Keeping that capability optional on the old interfaces restored compatibility. A missing capability cannot clear a made-to-order item. Existing success fixtures now explicitly supply the stock and decision needed to reach their original assertions.

## Closed-copy upgrade and recovery

1. Ran the previous store from `ec52f9e` at a fixed practice time on 30 December. The isolated mapped counter had 12 products, six in made-to-order mode, two recipes (bread and pineapple), one open coffee ticket and a ₹180 coffee-and-bread receipt. Closed the store and copied the directory.
2. Opened the candidate on the working copy. Stock, held orders, menu, recipes, inventory and Sales matched. The original paid request with no review reference returned receipt 1 unchanged. The unlinked hold was blocked. A second fresh order could not charge. With an explicit measured recipe, stock and Owner clearance in this fixture, the same hold became eligible.
3. Closed and reopened. The original retry still returned receipt 1. A separate deliberate payment returned receipt 2 and brought the total to ₹360. Retrying it preserved that receipt and the unpaid hold. A separate restore with the old store matched the original snapshot at ₹180 with one open hold.
4. Before any real upgrade stop new payments, reconcile unresolved attempts, inventory unlinked products, close the database and retain an independent backup. Reopen a copy and compare receipts, tickets, counts and usage. Never overwrite later activity. Reconcile a confirmed but unsettled tender by its original reference with the Owner before considering a new collection.

## Verification

Linux, Node 24.22.3 and pnpm 11.25.0 locally. The isolated GitHub jobs used Node 24, pnpm 11.25.0, the frozen lockfile and Chromium. The practice branch split the jobs for verification. Its temporary workflow and generated files are excluded from the release. Local browser runs used the same fixture server through `node --import tsx` because the local launcher could not open its IPC socket.

- [Release checks](https://github.com/parmarkm/aurvenik/actions/runs/52808950732) passed architecture and AI coverage with zero cycles, eight ownership and port tests and 1,044 action and workflow checks. These Vitest subsets overlap the full suite. Typed compatibility passed against `6504a925f6`, `7a492fdd9a` and `c1f422a1e5`.
- The three unit jobs passed 1,332, 1,244 and 1,406 cases across 346 test files. Two more tests for wrong-outlet access and incomplete legacy allocations passed in a local 26-case repeat that included the corrected checkout and payment-setting fixtures. Total unique Vitest cases passed across runs were **3,984**.
- The extra browser run found a time-dependent stock alert test. The server used 18 December but the browser validated its practice indent against the machine date. The browser now uses the same fixture instant. All assertions and Procurement’s date rule are unchanged. The Activity test now distinguishes Cash sale from Materials used and confirms both rows.
- All **325 browser cases across 139 files** passed across runs. The [first browser group](https://github.com/parmarkm/aurvenik/actions/runs/52808950732) passed 160 of 161 and the [additional group](https://github.com/parmarkm/aurvenik/actions/runs/52809646640) passed 128 of 129. These runs retain their initial failures. The two corrected cases passed on repeat. The remaining 35 cases passed locally, covering barcodes, holds, material ledger, menu management, order drafts, printing and purchased stock. A first local material-ledger timeout cleared on both repeats. The shortage recovery exercise now selects **Back to basket** on the paused review. Counts exclude repeats.
- The [final targeted GitHub rerun](https://github.com/parmarkm/aurvenik/actions/runs/52810346564) used the release application and test sources. Lint, build, all 10 focused Vitest cases and all five browser cases passed, including the two corrected browser tests and all three sale readiness scenarios.
- The action guide was regenerated. Lint reported 0 errors and 44 length warnings. Type checking and the production build passed. Vite flagged a bundle over 500 kB. GitHub also reported an action runtime deprecation warning. Local documentation checks covered relative links and anchors, table structure, all eight IDs, all six website IDs, four identical shared files and staged whitespace.

To repeat from the repository root, use an isolated checkout with full history and the test browser installed. The final command runs all browser files.

```sh
pnpm install --frozen-lockfile
pnpm docs:actions
AURVENIK_BASE_SHA=c1f422a1e5918d19b4631efef2d2e82176d3588f pnpm check:drift
pnpm lint
pnpm build
pnpm exec vitest run --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000
pnpm exec playwright install --with-deps chromium
pnpm exec playwright test --workers=1 --timeout=90000
```

## Limits and stop

The tests use local practice data, simulated payments and Chromium. Physical printers, scanners, the Qbit W55, shop LAN, live money, external inference, real SMS and connected membership remain unverified. The separate [Nu’Ark W02 result](https://github.com/parmarkm/nuark/blob/main/horizons/SMS-01-W02-evidence.md) keeps sending disabled. Stop for Owner review before a separate pre-order permissions brief. No OB-03, local AUR or deployment.
