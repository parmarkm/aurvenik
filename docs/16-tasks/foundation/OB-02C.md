# OB-02C · Can the counter sell this item?

30 December 2026 · P10 · **Owner approved implementation at `ec52f9e`.** Baseline [v0.1.107](../../18-progress/ob02cp-evidence.md) at `36dda58`. [Proposed counter workflow](../../10-modules/18-pos/sale-readiness.md) · [Current handoff](../../18-progress/current-status.md) · [P10](P10.md) · [Decision 017](../../17-decisions/017-aur-counter.md) · [OB-01 gap](../../18-progress/ob01-ordering-billing-audit.md#reproduced-gaps)

**Outcome.** Stop a new made-to-order sale before money is requested if Aurvenik cannot account for its ingredients and applicable packaging, and enforce the same rule when the sale is committed.

## Implementation boundary

The Owner approved OB-02C on 30 December, including the compatibility decision below. Keep the eight acceptance IDs. Extend the existing usage JSON with optional decision evidence. No new table or backfill. Carry a server-computed comparison reference separately from editable order data, including in payment recovery. Include the current decision in the existing Billing preview proof. Read eligibility through the Recipes operation using the current transaction. Keep inventory allocation and existing hold management independent of the interactive review. Use explicit approved test fixtures with stock only in tests requiring successful sales. Leave all real and demo recipes subject to human Owner approval. Stop before the next task.

## Approved decision

I recommend applying this rule to **every active made-to-order item** that actually consumes ingredients at sale. Preserve the existing finished-stock path for a legacy item with an authoritative batch allocation. Use the current recipe for that product, a positive yield, an explicit packaging decision and enough eligible materials. Require an Owner decision for that exact recipe revision. A changed revision needs fresh clearance. No cashier override. A bought-in bottle or a finished croissant continues through its existing stock path.

**Example.** A ₹99 drink has no recipe. The cashier sees “Cannot charge for this drink. Recipe missing. Ask the recipe team to link it, or remove the drink.” Keep the other lines and the unpaid order. After the team links the measured recipe and the Owner approves it, staff recheck the same basket. The cashier can still take the drink off the order using the normal correction process. Approval never charges the customer.

**Prerequisite update · 30 December.** The Owner approved [OB-02C-P](OB-02C-P.md) separately. [v0.1.107](../../18-progress/ob02cp-evidence.md) records explicit sale clearance of an exact revision. The counter still needs a separate decision on when to enforce it. A save, trial or SOP alone confers no clearance. The original review is linked below.

## Current implementation and proposed enforcement points

Compared [36dda58](https://github.com/parmarkm/aurvenik/commit/36dda58e3771c1309d9f27e2b576903977e388df) with the [four completed clearance cases](../../18-progress/ob02cp-evidence.md). The following table supersedes the earlier starting point. No sale was run for this documentation review.

| Path at v0.1.107 | Change for review |
| --- | --- |
| [Recipes review](../../../server/store/recipes/approval.ts) returns a detailed production view inside its own transaction. It can show pending, stale or revoked decisions. | Add a narrow Recipes-owned read for use **inside the caller’s transaction**. Do not open a nested transaction or expose production history to a cashier. Reject a missing or unsuitable recipe before allocation. |
| [Sale materials](../../../server/store/saleMaterials.ts) returns no needs for a missing recipe. Both [cart payment claims](../../../server/store/cartClaims.ts) and [held-stock changes](../../../server/store/stock.ts) use its checks. | Enforce at payment claim and issue. Keep hold creation, recovery, amendment and cancellation under their current availability rules. Do not add a blanket clearance check to the shared hold path. A blocked unpaid item can still be removed. |
| [Validate and checkout](../../../server/app.ts) check tender and [automatic billing](../../../server/store/billing/automatic.ts). Neither proves clearance. [Settlement](../../../server/store/checkout.ts) prepares actual usage before receipt allocation. | Run a side-effect-free review before presenting tender. Repeat it at validation, claim and final issue, including a direct API call and orders without a tender object. Preserve automatic fiscal, customer, payment and period checks. |
| [Sandbox pricing](../../../server/store/upiSandbox/bill.ts) and [attempt handling](../../../server/store/upiSandbox/index.ts) separate a new QR from a known attempt and settlement. | Check before creating a **new** attempt. Keep previous attempt lookup, cancellation and status accessible. Carry its reviewed order into finish and revalidate before writing a sale. Never hide a confirmed payment behind a new readiness error. |
| [Billing allocation](../../../server/store/billing/allocation.ts) distinguishes issue, fulfilment, future reservation and a receipt already paid. [Billing approval](../../../server/store/billing/index.ts) checks its own proof before [posting](../../../server/store/billing/post.ts). | Include readiness in preview and proof comparison for a fresh immediate issue or fulfilment, including credit. Keep existing reservation and advance rules at booking. Reuse the original sale for a receipt conversion. Never consume twice. |

### Versioned interfaces and decision evidence

These operations are proposed additions under [Decision 013](../../17-decisions/013-module-boundaries.md). Use typed injected operations and the existing transaction coordinator. Each module keeps its own validation and persistence. No cross-module SQL, new role, package or second database.

1. **Counter** exposes `reviewSaleReadiness` v1 through a proposed authenticated `POST /api/checkout/readiness`. Validate the [existing review fields](../../../shared/contracts.ts), unique product IDs, service, quantities, menu revision and applicable cart command, hold and claim. Resolve the authenticated actor, installation, outlet, trading day and authoritative order server-side. Use the same local rule from Billing through its own access boundary. A stale or unauthorized selection cannot fall back to a different order.
2. **Recipes** supplies a proposed internal `readSaleRequirements` v1 for the exact product, menu revision and installation in the current transaction. Return the verified recipe revision, decision revision and decision reference, approved packaging choice and measured inputs to Inventory, or a typed blocking reason. Reuse the current approval rule, including active mode and current material identity checks. Require a whole yield from 1 to 999 and a current approved decision. An empty packaging list requires explicit `none`. A nonempty list requires `tracked`. Never borrow the latest approved older recipe or an approval from another installation. Keep the existing production review and Owner write contracts unchanged.
3. **Inventory** uses the authoritative stock allocation to separate purchased products and fully allocated finished units. A partial or inconsistent batch allocation blocks payment. For each made-to-order product, [round up once per ingredient per sale line](../../../shared/recipeYield.ts), then combine demand for the same material across products. Multiply packaging by servings, without dividing by yield. Use one eligible pool and the existing outlet, lot, hold, transfer and expiry rules. Prepare exact picks again under the write transaction. A preview never locks stock for a future payment.
4. **Counter result** follows the table below. Return no ingredient weights, decision history or cost. If the new optional port is missing, block an in-scope payment. Preserve existing success payloads.
5. **Confirmation** binds the comparison reference to the order, quantities, service, operator, installation, outlet, business day, applicable cart or hold version, current menu and relevant recipe and decision revisions. Recalculate from authoritative state. A reference is never permission or a stock reservation. Bind Billing through its existing approval proof and sandbox UPI through its attempt. Recheck access, session and current availability even on a matching review. A withdrawal followed by reapproval invalidates the old review even if the recipe revision is unchanged.

**Compatibility decision for review.** Keep old requests parseable and preserve historical operation fingerprints. For a new sale requiring clearance, propose a fresh review when the incoming caller has no matching review evidence. Return a recoverable conflict before issue. Do not infer consent from an omitted reference. This requires existing counter clients to refresh before their first affected payment. Preserve ordinary purchased or batch-only orders, original receipt retries and authorized status lookups. Test original callers and the reviewed path together. If this rollout would strand an outstanding tender, stop the upgrade and reconcile it first.

**Audit gap.** Present usage carries product, recipe revision and receipt. It cannot distinguish two Owner decisions on the same revision. Propose an additive reference to the exact decision on each new applicable sale usage record, written by Inventory in the same transaction. Resolve the installation, decision revision and operation through the owning interfaces. Retain the original sale and movement IDs, actor, outlet context and time. Historical records remain readable with no invented approval. Confirm the storage representation and old-reader compatibility before implementation. Any required schema migration, privilege or new persistent ledger needs its own review. A refused review cannot write a sale, reservation or audit movement.

## What the review found

The [original comparison at v0.1.106](https://github.com/parmarkm/aurvenik/blob/246a207ac11dc9c2fa2103e7efa1300a6098dbba/docs/16-tasks/foundation/OB-02C.md#what-the-review-found) traced the [₹99 case](../../18-progress/ob01-ordering-billing-audit.md#reproduced-gaps) to an empty material list. The prerequisite added approval history. A trial, SOP or product name still cannot prove clearance. This review followed the current code paths without repeating the sale.

## Ownership and proposed contract

The [counter port](../../../server/ports/counter.ts) coordinates selection and presents a safe result. [Menu](../../../shared/products.ts) validates product ID, availability, price, stock mode and revision. A barcode label or category cannot establish mode. Recipes determines clearance. Inventory applies the existing [material identity rules](../../17-decisions/005-material-stock.md) and owns movement writes. Billing and Checkout retain their own authority, prices and posting operations. Use injected interfaces for identity, clock and transaction access. Review each new public name and dependency before wiring.

| Proposed v1 result | Meaning and permitted next action |
| --- | --- |
| `ready` | Return `reviewRef` for the exact eligible order. Enable human tender review. No stock or money moves. |
| `blocked` | Return affected product IDs with a safe reason and corrective step. Use `NO_RECIPE`, `REVIEW_REQUIRED`, `INVALID_YIELD`, `MATERIAL_UNMAPPED`, `PACKAGING_UNRESOLVED`, `SHORTAGE` or `STALE` as applicable. No usable reference. |
| `unavailable` | A required local dependency cannot establish readiness. Offer a manual recheck after recovery. Never default to ready. |
| Invalid or denied | Preserve existing validation, authorization and conflict errors. Return no protected information. Reject a supplied ready flag or override. |

For the proposed counter path, carry the optional `reviewRef` as separate comparison metadata through validation, the applicable payment claim, payment initiation and confirmation. Keep it out of the editable basket. Preserve old saved-operation parsing and fingerprint rules. For new reviewed submissions, bind the original reference to retry identity and reject substitution. Return a saved result before recomputing today's clearance. Never replace an unresolved payment with a newly reviewed attempt.

## Screen and AI access

| Screen | Local request | Same operation and result |
| --- | --- | --- |
| Counter → Basket → Review before Charge | “Can I charge this order?” | `reviewSaleReadiness` returns exactly the affected items, safe reason and next step. Select the order on ambiguity. No automatic removal, tender or print. |
| Held orders → Resume → Check again | “Recheck the order for Table 4.” | Use the existing authorized selection, then review the current basket. Never resume, amend or close a different ticket by label alone. |
| Billing → Review issue | “Check whether I can issue this order.” | Use Billing’s existing authority and the same material decision. Show only permitted detail. Issuing remains a separate human confirmation. |
| Recipes → Selected item → Review | “Show the sale review for Cappuccino.” | Only authorized staff can enter the recipe workflow. Use [the separate approval operation](OB-02C-P.md). A cashier receives guidance, never an elevation of rights. |

Counter access follows [staff policy](../../../server/staff-policy.ts) for Owner (`admin`), Café (`cafe`) and Barista (`cashier`) in scope. Recheck at read and commit, including outlet, session, current claim and permission. Preserve the existing authenticated, same-origin request protections. Handle commands locally. Keep recipes, order labels, personal information and prompts off remote models. Allow screen to prompt and prompt to screen without changing the reviewed basket. Back cancels the review. Provide keyboard and 375 px layouts, clear pending and unavailable states and full manual service without AI. Update the action catalogue, generated guide and operator instructions with the eventual change. No model can approve, charge or skip a check.

## Settlement and recovery

1. Invalidate review on edits, outlet change or resume. Recheck immediately before taking cash or opening a payment attempt, including split and simulated UPI. Lock the reviewed basket to its current menu, order and relevant recipe revisions. A read guarantees no stock reservation. If anything changes, refresh and require a fresh human review. Preserve agreed booking and deposit behaviour until fulfilment.
2. Enforce the same conditions even if a caller skips the screen. Serialize the final check against a concurrent edit, clearance change or last-unit sale. An unready line blocks the entire bill. No new receipt, consumed stock, closed hold, posting, discount or points. Existing holds and kitchen tickets remain recoverable. Do not silently discard a paid or in-progress tender. If money may already have moved, stop and reconcile its existing reference before any retry.
3. Preserve the current operation ID and request identity. For a retry by an authorized caller, return the matching saved sale first, even if today’s recipe has changed. Reject a changed payload under the same ID. No second issue, charge, material use or print. Two deliberate purchases have separate IDs. Reprints read only the existing receipt.
4. Record the product and actual recipe revision with the existing successful usage and sale references, actor, outlet and time. If the existing authorized operational log records refusal, restrict it to a safe reason and reference. Never write sale data during a preview. Use the proposed decision link above only after approval. Preserve all existing evidence.

## Pending acceptance cases

**0 of 8 verified for enforcement.** P01–P04 established only that clearance can be recorded. Collect evidence against all eight existing IDs below. Include the authorized user, interface, test, observed result and outstanding limits.

| ID | Practice exercise and required observation | Evidence to collect |
| --- | --- | --- |
| OB-02C-01 | Repeat the unlinked ₹99 item alone and with a valid purchased product. Block before tender and on direct submission. Keep both lines editable. No partial issue. | Counter and API result, receipt sequence, stock, ledger and hold before and after |
| OB-02C-02 | Exercise a same-name different ID, archived item, wrong mode, missing or zero yield, absent mapping, missing clearance, unconfirmed packaging and a changed recipe after review, withdrawal and reapproval of the same revision. A fresh review succeeds only after correction. | Menu, revision, role and reason matrix |
| OB-02C-03 | Approve a four-serving drink using 73 g of beans and 480 g of milk with one cup per serving. Sell two. Expect 37 g, 240 g and two cups. Repeat with explicitly approved no packaging. | [Sale materials tests](../../../server/store/saleMaterials.test.ts), movement and count comparison |
| OB-02C-04 | Combine lines that need the same last ingredient. Try held, expired, transferred and insufficient quantities and missing cups. Race two valid orders for the last eligible serving. | [Stock tests](../../../server/store/saleMaterialsStock.test.ts), one winner, no negative balance and no stranded claim |
| OB-02C-05 | Sell a bakery batch after transfer and a purchased unit. Keep the original legacy batch allocation for an old order. Do not consume their ingredients again. | Finished and raw ledger, [stock regression](../../../tests/stock-pos.spec.ts) |
| OB-02C-06 | Exercise cart, claimed hold, amendment, cancellation, lost response, restart, duplicate and conflicting IDs, failure after allocation and retry after recipe change. Old paid receipt remains stable. Test a legacy fresh request without proof separately from historical replay. | [OB-02A](../../18-progress/ob02a-evidence.md), [OB-02B](../../18-progress/ob02b-evidence.md), rollback and once-only evidence |
| OB-02C-07 | Cover cash, card, split, UPI, immediate billed issue, deferred fulfilment and a changed basket during payment. Refuse new QR creation if blocked. Reconcile confirmed attempts without recollection. Preserve bookings, deposits and conversion of a saved receipt. | [Billing](../../../server/store/billingCheckout.test.ts), tender, reconciliation, Books and close |
| OB-02C-08 | Compare every screen and prompt, switches both ways, disabled AI, wrong outlet, forged status, revocation, cancellation, offline use, restart, keyboard and mobile. | Role matrix, catalogue, privacy checks, screenshots and unchanged consumer tests |

## Scope and stop

Limit future edits to the owning readiness rule, its public port, necessary composition, existing checkout and Billing entry points, local actions, views, tests and evidence. No new booking privileges, menu redesign, tax, tender policy, discount, AUR, SMS, marketplace, hosted change or live operation. Keep [P09](P09.md#p09-work-after-pay-06) obligations intact.

Before enabling the rule, inventory unlinked practice items and open orders on a closed backup copy. Some fixtures depend on permissive unlinked sales. Supply explicit measured recipes and approvals for intended successes. Keep negative fixtures. Never mass-approve a seed, silently change stock mode or introduce a demo bypass. Rehearse upgrade, reopening existing holds, restoring the closed copy and protecting committed sales. Stop new attempts and reconcile any payments before rollback. Never restore over later transactions.

After approval, pin the reviewed brief SHA. Run `pnpm install --frozen-lockfile`, `pnpm docs:actions` when actions change, `pnpm lint`, `pnpm build` and `AURVENIK_BASE_SHA="${reviewed_sha:?Set the approved brief commit}" pnpm check:drift` with `reviewed_sha` set to the verified GitHub commit. Include the [module checks](../../13-testing/module-checks.md), full release suite and these focused runs.

```sh
pnpm exec vitest run server/store/{recipes,recipeYield,menuRules,products,saleMaterials,saleMaterialsStock,billingCheckout,stock,holdCancellationStock}.test.ts
pnpm exec playwright test tests/{sale-review,cafe-materials,practice-day,checkout,checkout-tender,cart-recovery,hold-amendment,hold-cancellation,stock-pos,upi-sandbox,pos-billing,billing-orders,preorder-advance,night-close}.spec.ts
```

Add dedicated tests for the new read, authorized server calls, transaction rollback, UI and prompt parity. Follow the [release checklist](../../13-testing/release-checklist.md), including the ₹180 sale, lost response, restart and ₹360 deliberate repeat. Reconcile 10 produced, 7 transferred and 5 sold. Compare residue, receipt numbers, exact decision links, posting totals and Night Close. Existing regression commands alone cannot satisfy these cases.

**Stop after OB-02C.** All eight cases are pending. Before closing the task, record actual checks, blocked cases, revisions and rollback evidence. Update the handoff, commit and verify GitHub before the next task. Keep pre-order permissions, OB-03 and local AUR-01 closed.
