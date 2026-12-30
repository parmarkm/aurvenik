# P10 · OB-02A · Kitchen amendment evidence

30 December 2026 · v0.1.105 · **4 of 4 acceptance IDs verified in isolated practice**. Shop equipment, LAN model and live approval remain open. [Operator steps](../10-modules/18-pos/kitchen-amendments.md) · [Handoff](current-status.md)

The Owner authorized the [amendment brief](../16-tasks/foundation/OB-02A.md) alongside independent website work. The [OB-01 audit](ob01-ordering-billing-audit.md) at `53f1a03`, the pause at `f8f3521` and the joint plan at `9e65d89` remain in history. The design and test boundary were committed and verified on GitHub at `4ddc7ee` before wiring. The preceding runnable version was v0.1.104.

## Acceptance record

All four checks use the existing counter permission (Owner `admin`, Café `cafe`, Barista `cashier`) at the active outlet. The [route policy test](../../server/staff-policy.test.ts) covers the role matrix. The local prompt opens the same manual review. Only confirmation sends the [amendment command](../../server/holds.ts).

| Requirement and ID | Operation and authority | Implementation | Observed practice result | Status |
| --- | --- | --- | --- | --- |
| P10 · OB-02A-01 · Correct a quantity | Counter operator confirms a resumed order | [Review](../../web/holds/Amendment.tsx), [order owner](../../server/store/holds/amend.ts), [ticket history](../../server/store/holdTickets.ts) | [Table 4](../../tests/hold-amendment.spec.ts) retained the original two Cappuccinos. The saved slip showed 2 → 1 and current instructions showed one. Charge was blocked pending confirmation. | Passed |
| P10 · OB-02A-02 · Equivalent access | Counter operator reviews manually or asks “Review kitchen amendment for Table 4” | [Prompt](../../shared/counterPrompt.ts), [routing](../../web/OrderAssistant.tsx), [shared review state](../../web/holds/useAmendment.ts) | [Desktop and mobile](../../tests/hold-amendment.spec.ts) showed matching review details with the model off. Cancelling and opening via prompt made zero amendment requests. Table 5 was refused. Manual Enter confirmation at 375 px saved 1 → 2 → 1 as two revisions, with three selectable slips and no horizontal overflow. | Passed |
| P10 · OB-02A-03 · Repeat safely | Counter operator retries the same operation. Session, site, role and revision checked on the server | [Command](../../server/store/holds/amend.ts), [stock](../../server/store/stock.ts), [pending request](../../web/holds/useAmendment.ts) | [Lost response](../../tests/hold-amendment.spec.ts) after commit, reload and identical retry recovered one slip. [Store](../../server/store/holdAmendment.test.ts), [stock](../../server/store/holdAmendmentStock.test.ts) and [API](../../tests/holds-api.test.ts) checked concurrent repeats, restart, changed input, unchanged quantity, stale or closed orders, payment claims, wrong site, denied roles and insufficient stock. Revocation during commit rolled back order, stock, ticket and audit. | Passed |
| P10 · OB-02A-04 · Print separately from billing | Counter operator selects a saved revision. Payment requires separate confirmation | [Slip selector](../../web/holds/KitchenTicket.tsx), [reservation](../../server/store/stock.ts), [checkout guard](../../server/store/holds.ts) | [Browser print capture](../../tests/hold-amendment.spec.ts) selected the amendment and original independently. [Stock and Books checks](../../server/store/holdAmendmentStock.test.ts) found only the reservation delta, no sale or posting on edit, retry or reprint. Separate checkout charged ₹120. [Ordinary checkout](../../tests/checkout.spec.ts) kept one ₹180 sale on retry and reached ₹360 on a new order. | Passed in browser. Physical printing open. |

## Module and regression review

- The [counter port](../../server/ports/counter.ts) adds an optional amendment operation. Held revision and kitchen history are additive. The held order coordinates its own update with published ticket and stock operations inside one transaction. The ticket owner retains the original while the order is open and clears recoverable content on closure. Checkout supplies its lines to the hold owner to reject a stale basket. No pricing, tax, journal or settlement rule changed.
- Reviewed [dependencies](../../scripts/architecture/dependencies.json) and [exports](../../scripts/architecture/public.json) for the session, staff permission, directory, site mapping, hold, kitchen, stock, prompt and browser operations. No new runtime package. The first compatibility check exposed a storage-only outlet field in the prior record contract. Keeping it internal restored compatibility without changing the baselines.
- The original OB-01 browser failure came from an incomplete checkout mock. The [fixture](../../tests/hold-billing-fixture.ts) now verifies checkout validation and supplies the payment policy. Production checkout checks remain enabled. A lost-response test caught field reordering on reload. Normalizing the request with the shared schema made both submissions identical.
- [Practice shift](../../tests/practice-day.spec.ts) passed through signed close and restart. Ten produced, seven received, five sold, three left at the bakery and two at the outlet after sale. [Two counters](../../tests/stock-pos.spec.ts) competed for one piece and billed the released batch once.

## Reproduce on a clean practice copy

Linux, Node 24.22.3, pnpm 11.25.0, Chromium, local Fastify and PGlite. Install dependencies with `pnpm install --frozen-lockfile`. Use fresh practice data for each browser group. These commands use the repository Playwright configuration. The test environment blocked the tsx launcher's IPC socket, so the local run started the same fixture with `node --import tsx tests/fixture-server.ts` in a temporary configuration. No assertion or committed runner setting changed.

```sh
pnpm exec vitest run server/store/hold*.test.ts server/store/stock*.test.ts tests/holds-api.test.ts tests/hold-model.test.ts tests/kitchen-intent.test.ts server/staff-policy.test.ts server/store/checkout server/store/carts.test.ts server/store/ownership.test.ts server/ports.test.ts --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000
pnpm exec playwright test --workers=1 --timeout=30000 tests/hold-amendment.spec.ts tests/holds.spec.ts tests/kitchen.spec.ts tests/hold-claim.spec.ts tests/hold-retry.spec.ts
pnpm exec playwright test --workers=1 --timeout=90000 tests/checkout.spec.ts tests/checkout-tender.spec.ts tests/practice-day.spec.ts tests/stock-pos.spec.ts tests/local-assistant.spec.ts tests/customer-checkout.spec.ts
AURVENIK_BASE_SHA=4ddc7ee pnpm check:drift
pnpm build
pnpm lint
```

- Focused tests passed 254/254 in 18 files. Chromium passed 20/20 held-order checks and 16/16 regression checks.
- Drift passed 23 tooling checks, 8 ownership and port tests and 1,029 action and workflow tests. Counts overlap the focused run. The architecture scan found zero cycles across 1,083 production files and 357 owners. Compatibility passed against `6504a925f6`, `7a492fdd9a` and `4ddc7ee057`.
- Build passed with a bundle size warning. Lint passed with zero errors and 25 size warnings. Reviewed the affected test scenarios, checkout fixture and order assistant for scope. The scenarios retain their ordered assertions. The assistant routes the new request into the existing review.

## Upgrade and recovery

A separate v0.1.104 practice store at `4ddc7ee` contained a paid ₹180 receipt, active hold, ticket and stock. After a clean close, a backup was kept separate. v0.1.105 opened the working copy with matching ticket and stock. Retrying the receipt left one sale. An amendment survived restart and a replay produced one slip. A distinct sale took the total to ₹360. Opening the separate backup under v0.1.104 reproduced the earlier ticket, stock and single ₹180 sale.

Before any rollout, close the app and back up the store. On a discrepancy, pause affected writes, preserve current data and compare receipts, holds, stock and audit with the backup in isolation. Reconcile later activity before recovery. Never overwrite new sales with an older copy.

**Stop here.** Physical printer delivery and kitchen acknowledgement, the shop device, real LAN model, connected AUR testing and Owner live approval remain unverified. No live counter, customer data, website deployment or membership transport was used for this practice test. Cancellation and the remaining gaps require separate briefs.
