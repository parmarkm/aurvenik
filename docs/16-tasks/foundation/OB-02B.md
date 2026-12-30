# OB-02B · Cancel an unpaid kitchen ticket

30 December 2026 · P10 · **Implementation authorized on 30 December.** Isolated practice only. Start from `e590264`. Preserve all six cases, the old discard contract and the separate website work. [Current handoff](../../18-progress/current-status.md) · [P10](P10.md) · [OB-01 gap](../../18-progress/ob01-ordering-billing-audit.md#reproduced-gaps) · [OB-02A evidence](../../18-progress/ob02a-evidence.md)

## Decision for the Owner

When staff discard an entire unpaid held order, the kitchen needs a clear instruction to stop work. The proposed cancellation reverses the outstanding reservation once. It does not reverse a sale, refund money or return consumed ingredients to stock. Keep the existing counter permission and require human confirmation. If preparation has started, staff must alert the kitchen and reconcile actual waste separately.

**Example.** Table 4 originally ordered two Cappuccinos on KOT 0042. An amendment reduced that to one. On cancellation, show **CANCEL KOT 0042 · through revision 1 · stop all preparation** with outlet, cancellation reference and time. The notice supersedes the whole ticket, including the original. Never print a negative drink, a new preparation line or a customer name. A later order at Table 4 has a different KOT.

## Existing behaviour and the gap

At `f68cd8d` (v0.1.105), [Discard](../../../web/holds/useHolds.ts) calls the [hold route](../../../server/holds.ts). The [hold owner](../../../server/store/holds.ts) already arbitrates with payment and releases reservations. [Closure](../../../server/store/holdRows.ts) clears the label, basket, ticket lines and recoverable amendments. [Activity](../../../server/store/activity/orders.ts) records the discard. The [kitchen preview](../../../web/holds/KitchenTicket.tsx) reads only an active ticket. There is no durable stop notice. Opening print preview cannot establish physical delivery.

The [staff contract](../../../modules/staff/index.ts) identifies Owner as `admin`, Café as `cafe` and Barista as `cashier`. The earlier evidence used `owner` as a role identifier. This review corrects that label only. No permissions change.

## Screen and AI access

1. An active [counter operator](../../../modules/staff/index.ts) at the mapped outlet selects **Held orders → Table 4 → Discard** or asks **“Review kitchen cancellation for Table 4”**. Preserve “Discard Table 4”. Resolve one active hold. Ask for selection on ambiguity. A model cannot select a different order, grant permission or submit the command.
2. Show the same review with outlet, label, KOT, latest saved revision and quantities, reservation impact and the warning to contact the kitchen. An unsaved edit must be resolved first. **Back** writes nothing. Only **Confirm cancellation** submits. Recheck authority and revision at commit. Cancelled or stale reviews cannot be confirmed later.
3. Show the saved notice with **Print cancellation**. For recovery use **Held orders → Cancellations → KOT 0042** or **“Show kitchen cancellation for ticket 42”**. Select the exact outlet and ticket when needed. Both open the same saved notice. Printing is a separate human action. On printer failure, contact the kitchen directly, check the printer queue and reprint the same reference.
4. Support both commands locally with the external model unavailable. Publish their permission, review boundary and examples in the action catalogue and generated guide alongside the implementation. Never send order labels or private slips to a remote model.

## Proposed contract and responsibilities

| Owner | Operation and limits |
| --- | --- |
| Counter UI and [port](../../../server/ports/counter.ts) | Add a typed cancellation review and read. Carry the reviewed hold ID and revision, with zero for the original, plus one fresh cancellation operation ID. Keep a pending command scoped to the signed-in operator across reload. Disable duplicate submit. Never retry by table name. |
| Held orders | Proposed `cancelHeldOrder({orderId, expectedRevision, operationId}, actor)` via `POST /api/holds/cancel`. Resolve actor and outlet on the server. Require same-origin session, active counter permission, matching site, active unpaid hold, current revision and no active payment claim. Recheck session before commit. |
| Kitchen tickets | Create one immutable cancellation notice per held order. Return cancellation reference, KOT number, outlet, last cancelled revision and server UTC time. Use a separate authorized `readCancellation` by saved reference or outlet-scoped KOT number. Render India time. Do not reopen the active ticket endpoint. Retain no names, basket, phone, prompt, amounts or historical instructions in the notice. |
| Stock and activity | Coordinate through the existing published operations in the same local transaction. Release only remaining reservations for that hold, close it, write the notice and record actor, outlet, KOT, revision, operation and outcome in the existing audit trail once. Keep stock allocation and audit rules with their owners. No sale, journal, material consumption, tax, receipt, loyalty or payment effect. |

**Compatibility.** Keep the [existing discard contract](../../../tests/holds-api.test.ts), including its order ID and reply. Route it through the same terminal transition and notice creation. Legacy discard means the entire current hold by immutable ID, as today. It carries no reviewed revision. Never silently downgrade a versioned request to legacy discard on conflict or timeout. Move the current screen and prompt to the reviewed path together. Keep old callers and response shapes working and explicitly test them. No fabricated site, label or lines for legacy records. If the outlet or KOT cannot be established, block the new action and require reconciliation. Preserve existing safe cleanup for legacy unticketed records without inventing a notice. If the old route cannot satisfy the same access and one-notice guarantees, pause for a compatibility decision before changing its behaviour.

**Failure and retry.** Reject malformed requests, unauthorized actors, cross-site writes and wrong outlets before disclosure. On stale review, competing payment, paid or closed order, stop and refresh. A payment and a cancellation cannot both win. After rechecking access, the original actor's identical retry returns the saved result even after closure. A reused ID with changed contents or actor fails. Use 400 for malformed input, 403 for forbidden access and 409 for stale or conflicting state. On uncertain service failure keep the pending ID. A different command on a cancelled hold cannot create another notice. An uncertain reply requires retry of the same command or lookup of its saved outcome. Roll back the entire transition on storage, reservation, audit or session failure. Never reprint stale preparation instructions after closure.

Limit edits to held orders, tickets, their typed ports and routes, minimal counter, stock and activity adapters, prompt catalogue, tests and release evidence. Preserve [Decision 013](../../17-decisions/013-module-boundaries.md) and [Decision 017](../../17-decisions/017-aur-counter.md). No direct reads or writes of another module’s tables. No partial line cancellation, kitchen acknowledgement system, new waste policy, paid void, pre-order cancellation, membership or marketplace work.

## Acceptance after approval

| ID | Rehearsal and required result |
| --- | --- |
| OB-02B-01 | Cancel an original KOT and the amended Table 4 example in separate trials. One stop notice each. Active ticket, amendments, label and basket are unavailable after close. The reused label cannot redirect a retry. |
| OB-02B-02 | Compare screen and prompts from identical data. Switch both ways, back out, try an ambiguous label and use manual controls without AI. No mutation before confirmation. Check desktop, 375 px mobile and keyboard use. Verify the notice lookup with both methods. |
| OB-02B-03 | Deny wrong role, wrong site, expired or revoked session and cross-site requests. Race an amendment, checkout and cancellation. Reject stale review, busy claim and already paid order. Prove one terminal outcome. |
| OB-02B-04 | Drop the reply after commit. Retry concurrently, reload and restart. One reference, release and audit outcome. Reject changed input. Inject a failure before commit and verify the original order, ticket, reservation and audit are intact. |
| OB-02B-05 | Use the last tracked bakery item. A competing order can reserve it only after release. Compare stock, materials, Sales, Books and close before and after cancellation and duplicate reprint. Verify no financial change or automatic waste credit. Test another independent order. |
| OB-02B-06 | Exercise the old API, current reviewed flow, legacy upgrade and backup recovery. Block stale print previews, capture the cancellation reprint and simulate printer failure. Verify OB-02A, normal checkout, ₹180 retry then ₹360 and the 10 → 7 → 5 shift. Record actual printer and LAN model trials separately. |

## Stop and handoff

All six results are pending. After explicit Owner approval, verify the documented baseline on GitHub first. Follow [module checks](../../13-testing/module-checks.md) and the [release checklist](../../13-testing/release-checklist.md). Extend [store](../../../server/store/holds.test.ts), [ticket](../../../server/store/holdTickets.test.ts), [stock](../../../server/store/holdAmendmentStock.test.ts), route, prompt and [browser](../../../tests/hold-amendment.spec.ts) coverage. Run focused Vitest and Chromium cases, checkout and practice shift regressions, `pnpm lint`, `pnpm build` and `AURVENIK_BASE_SHA=REVIEWED_SHA pnpm check:drift` after substituting the actual base SHA. Inspect the diff and links.

Before upgrade, close and back up a practice copy. Rehearse restoration separately. If evidence differs, pause affected writes and reconcile rather than overwrite later activity. Record all six IDs against source, operator, tests, observed results and open field checks. Update version, evidence and handoff, commit and verify GitHub. Stop before any other OB-02 work. This brief cannot authorize live operation.

## Isolated verification branch

The development host disconnected during the last compatibility check. Recover the edits from the approved baseline and use a dedicated test branch to repeat lint, build, drift, API, permission, stock and browser checks. Use the full production workflow on main. Keep the branch-specific test jobs out of the delivered project.
