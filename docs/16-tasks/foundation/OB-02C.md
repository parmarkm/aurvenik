# OB-02C · Can the counter sell this item?

30 December 2026 · P10 · **Owner review only. No wiring.** Baseline [v0.1.106](../../18-progress/ob02b-evidence.md) at `ef65817`. [Current handoff](../../18-progress/current-status.md) · [P10](P10.md) · [Decision 017](../../17-decisions/017-aur-counter.md) · [OB-01 gap](../../18-progress/ob01-ordering-billing-audit.md#reproduced-gaps)

**Outcome.** Stop a new made-to-order sale before money is requested if Aurvenik cannot account for its ingredients and applicable packaging, and enforce the same rule when the sale is committed.

## Decision for the Owner

I recommend applying this rule to **every active made-to-order item** that actually consumes ingredients at sale. Preserve the existing finished-stock path for a legacy item with an authoritative batch allocation. Use the current recipe for that product, a positive yield, an explicit packaging decision and enough eligible materials. Require an Owner decision for that exact recipe revision. A changed revision needs fresh clearance. No cashier override. A bought-in bottle or a finished croissant continues through its existing stock path.

**Example.** A ₹99 drink has no recipe. The cashier sees “Cannot charge for this drink. Recipe missing. Ask the recipe team to link it, or remove the drink.” Keep the other lines and the unpaid order. After the team links the measured recipe and the Owner approves it, staff recheck the same basket. The cashier can still take the drink off the order using the normal correction process. Approval never charges the customer.

**Decision still open.** A saved recipe, a reviewed edit and an approved trial are different records. The current recipe read cannot attest to permission to sell that revision. Review [OB-02C-P · recipe clearance](OB-02C-P.md) first. If the Owner chooses another approval authority, revise both briefs and examples before implementation. No permission or exemption is implied by the existence of a recipe. The prerequisite and counter change require separate decisions and commits.

## What the review found

| Evidence at `ef65817` | Consequence for the change |
| --- | --- |
| [OB-01](../../18-progress/ob01-ordering-billing-audit.md) reproduced the ₹99 sale at the original gap audit. [Sale materials](../../../server/store/saleMaterials.ts) still returns an empty requirement list for a missing recipe. Missing yield and insufficient eligible materials already block a linked item. | Close the missing-link path. Keep the existing quantity calculation and shortage protection. The original probe was not rerun for this review. |
| [Menu](../../../shared/products.ts) identifies a product and its stock mode. [Recipes](../../../server/store/recipes.ts) reads the latest product revision. [Trial promotion](../../../server/store/studio/commands.ts) can associate a production revision with an SOP. | Match the product ID, never the display name. Keep material matching under the existing [inventory identity rules](../../17-decisions/005-material-stock.md). Avoid selecting an older cleared recipe automatically. A trial link alone cannot establish current authorization. |
| [Cart claims](../../../server/store/cartClaims.ts) and [stock](../../../server/store/stock.ts) share checks with held orders. [Checkout](../../../server/store/checkout.ts) uses different paths for a direct sale, a billing preview and future booking. | Do not turn a shared availability check into a blanket hold restriction. Preserve recovery, amendment, cancellation and existing limits. Booking a future order does not consume today’s ingredients. |
| [HTTP validation](../../../server/app.ts) handles tender and billing rules. Both direct checkout and billed sale issue reach settlement, where materials are prepared before receipt issue and usage is written with the sale. | A browser button or the existing validation route alone cannot guard a sale. Require a current server decision before initiating tender and again in the settlement transaction. |

## Ownership and proposed contract

The counter coordinates a read and presents its result. [Decision 013](../../17-decisions/013-module-boundaries.md) applies. Reuse equivalent public operations where available. The following v1 names are design proposals. Do not import another module’s implementation or query its tables. Inject the clock, authorization, menu, recipe, stock and transaction interfaces. Keep legacy requests and saved results compatible.

| Owner | Inputs, result and allowed effects |
| --- | --- |
| Counter and [counter port](../../../server/ports/counter.ts) | Propose `reviewSaleReadiness` for an authorized basket at the mapped outlet. Input is the current menu revision, product IDs and positive quantities, with the existing order or claim reference and revision where applicable. Resolve actor, outlet, business day and current order on the server. A read makes no reservation or business write. |
| Menu | Validate current product, availability, price, mode and menu revision through the menu contract. Keep existing fiscal and price checks. Reject unknown, archived, stale or ambiguous items. Never infer a mode from a category or barcode label. |
| Recipes | Supply current measured requirements and the [revision decision](OB-02C-P.md) by exact product ID. A missing record, approval for another revision, absent yield, missing material mapping or unresolved packaging blocks that line. Recipe authoring stays in Recipes. |
| Inventory | Use the existing allocation decision and [yield rule](../../17-decisions/006-recipe-yield.md). Aggregate needs across lines before declaring stock sufficient. Exclude expired, held and ineligible stock. Respect the existing location and transfer rules. Only Inventory can prepare and commit movements. |
| Checkout and Billing | Each entry point calls the same readiness rule through its authorized operation. Preserve each module’s permissions. Recheck current versions, stock and authorization in the local write transaction before issue. Commit the existing sale, receipt, usage, order transition and associated financial effects together or roll back all. |

Return `ready`, `blocked` or `unavailable` with the current review reference, affected product IDs, safe reason and corrective step. Distinguish `NO_RECIPE`, `REVIEW_REQUIRED`, `INVALID_YIELD`, `MATERIAL_UNMAPPED`, `PACKAGING_UNRESOLVED`, `SHORTAGE` and `STALE`. Missing dependencies block new payment. Retain existing validation, access denial and conflict errors. A denied read must expose no order or recipe detail. Use existing authorized errors for legacy callers. No client-supplied “ready” flag, override, direct recipe write or new dependency.

## Screen and AI access

| Screen | Local request | Same operation and result |
| --- | --- | --- |
| Counter → Basket → Review before Charge | “Can I charge this order?” | `reviewSaleReadiness` returns exactly the affected items, safe reason and next step. Select the order on ambiguity. No automatic removal, tender or print. |
| Held orders → Resume → Check again | “Recheck the order for Table 4.” | Use the existing authorized selection, then review the current basket. Never resume, amend or close a different ticket by label alone. |
| Billing → Review issue | “Check whether I can issue this order.” | Use Billing’s existing authority and the same material decision. Show only permitted detail. Issuing remains a separate human confirmation. |
| Recipes → Selected item → Review | “Show the recipe review for this drink.” | Only authorized staff can enter the recipe workflow. Use [the separate approval operation](OB-02C-P.md). A cashier receives guidance, never an elevation of rights. |

Counter access follows [staff policy](../../../server/staff-policy.ts) for Owner (`admin`), Café (`cafe`) and Barista (`cashier`) in scope. Recheck at read and commit, including outlet, session, current claim and permission. Preserve the existing authenticated, same-origin request protections. Handle commands locally. Keep recipes, order labels, personal information and prompts off remote models. Allow screen to prompt and prompt to screen without changing the reviewed basket. Back cancels the review. Provide keyboard and 375 px layouts, clear pending and unavailable states and full manual service without AI. Update the action catalogue, generated guide and operator instructions with the eventual change. No model can approve, charge or skip a check.

## Settlement and recovery

1. Recheck on edits, outlet change, resume and immediately before taking cash or opening a payment attempt, including split and simulated UPI. Lock the reviewed basket to its current menu, order and relevant recipe revisions. A read guarantees no stock reservation. If anything changes, refresh and require a fresh human review. Preserve agreed booking and deposit behaviour until fulfilment.
2. Enforce the same conditions even if a caller skips the screen. Serialize the final check against a concurrent edit, clearance change or last-unit sale. An unready line blocks the entire bill. No new receipt, consumed stock, closed hold, posting, discount or points. Existing holds and kitchen tickets remain recoverable. Do not silently discard a paid or in-progress tender. If money may already have moved, stop and reconcile its existing reference before any retry.
3. Preserve the current operation ID and request identity. For a retry by an authorized caller, return the matching saved sale first, even if today’s recipe has changed. Reject a changed payload under the same ID. No second issue, charge, material use or print. Two deliberate purchases have separate IDs. Reprints read only the existing receipt.
4. Record the product and actual recipe revision with the existing successful usage and sale references, actor, outlet and time. Keep refusal details minimal in the authorized operational log. Never write sale data during a preview. If current evidence cannot link a committed sale to its decision, document the gap before extending any record.

## Pending acceptance cases

| ID | Practice exercise and required observation | Evidence to collect |
| --- | --- | --- |
| OB-02C-01 | Repeat the unlinked ₹99 item alone and with a valid purchased product. Block before tender and on direct submission. Keep both lines editable. No partial issue. | Counter and API result, receipt sequence, stock, ledger and hold before and after |
| OB-02C-02 | Exercise a same-name different ID, archived item, wrong mode, missing or zero yield, absent mapping, missing clearance, unconfirmed packaging and a changed recipe after review. A fresh review succeeds only after correction. | Menu, revision, role and reason matrix |
| OB-02C-03 | Approve a four-serving drink using 73 g of beans and 480 g of milk with one cup per serving. Sell two. Expect 37 g, 240 g and two cups. Repeat with explicitly approved no packaging. | [Sale materials tests](../../../server/store/saleMaterials.test.ts), movement and count comparison |
| OB-02C-04 | Combine lines that need the same last ingredient. Try held, expired, transferred and insufficient quantities and missing cups. Race two valid orders for the last eligible serving. | [Stock tests](../../../server/store/saleMaterialsStock.test.ts), one winner and no negative balance |
| OB-02C-05 | Sell a bakery batch after transfer and a purchased unit. Keep the original legacy batch allocation for an old order. Do not consume their ingredients again. | Finished and raw ledger, [stock regression](../../../tests/stock-pos.spec.ts) |
| OB-02C-06 | Exercise cart, claimed hold, amendment, cancellation, lost response, restart, duplicate and conflicting IDs, failure after allocation and retry after recipe change. Old paid receipt remains stable. | [OB-02A](../../18-progress/ob02a-evidence.md), [OB-02B](../../18-progress/ob02b-evidence.md), rollback and once-only evidence |
| OB-02C-07 | Cover cash, card, split, UPI, immediate billed issue, deferred fulfilment and a changed basket during payment. Future booking and existing deposits retain their current rules. | [Billing](../../../server/store/billingCheckout.test.ts), tender, reconciliation, Books and close |
| OB-02C-08 | Compare every screen and prompt, switches both ways, disabled AI, wrong outlet, forged status, revocation, cancellation, offline use, restart, keyboard and mobile. | Role matrix, catalogue, privacy checks, screenshots and unchanged consumer tests |

## Scope and stop

Limit future edits to the owning readiness rule, its public port, necessary composition, existing checkout and Billing entry points, local actions, views, tests and evidence. No new booking privileges, menu redesign, tax, tender policy, discount, AUR, SMS, marketplace, hosted change or live operation. Keep [P09](P09.md#p09-work-after-pay-06) obligations intact.

Before enabling the rule, inventory unlinked practice items and open orders on a closed backup copy. Some fixtures depend on permissive unlinked sales. Supply explicit measured recipes and approvals for intended successes. Keep negative fixtures. Never mass-approve a seed, silently change stock mode or introduce a demo bypass. Rehearse upgrade, reopening existing holds, restoring the closed copy and protecting committed sales. Stop new attempts and reconcile any payments before rollback. Never restore over later transactions.

After approval, pin the reviewed brief SHA. Run `pnpm install --frozen-lockfile`, `pnpm docs:actions` when actions change, `pnpm lint`, `pnpm build` and `AURVENIK_BASE_SHA="${reviewed_sha:?Set the approved brief commit}" pnpm check:drift` with `reviewed_sha` set to the verified GitHub commit. Include the [module checks](../../13-testing/module-checks.md), full release suite and these focused runs.

```sh
pnpm exec vitest run server/store/{recipes,recipeYield,menuRules,products,saleMaterials,saleMaterialsStock,billingCheckout,stock,holdCancellationStock}.test.ts
pnpm exec playwright test tests/{cafe-materials,practice-day,checkout,checkout-tender,hold-amendment,hold-cancellation,stock-pos}.spec.ts
```

**Stop now for Owner review.** All eight cases are pending. After separately authorized implementation, record actual checks, blocked cases, revisions and rollback evidence. Update the handoff, commit and verify GitHub before the next task. Keep pre-order permissions, OB-03 and local AUR-01 closed.
