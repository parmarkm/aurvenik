# P10 OB-02B · Whole kitchen ticket cancellation

30 December 2026 · v0.1.106 · [Owner brief](../16-tasks/foundation/OB-02B.md) · [Operator steps](../10-modules/18-pos/kitchen-cancellation.md) · [Handoff](current-status.md)

**Practice result.** The counter can stop one whole unpaid order through its latest saved revision. The kitchen receives a printable stop notice. Staff must confirm physical delivery separately. Paid voids, partial cancellations, reconciliation of actual waste, paid orders and membership remain outside this feature.

## Release boundary

The approved documentation at [72d2cb5](https://github.com/parmarkm/aurvenik/commit/72d2cb5) preceded implementation. The separate Nu’Ark ARK-01 rehearsal used a simulated device. No application imports the other, no new SMS transport was added and no café installation changed.

The [typed port](../../server/ports/counter.ts) keeps older adapters compatible. The existing held-order module authorizes the operator and coordinates [review, commit and recovery](../../server/store/holds/cancel.ts). The stock owner supplies [remaining units](../../server/store/stock/heldReservation.ts). The [terminal row](../../server/store/holdRows.ts) gains nullable cancellation and actor fields and unique notice references. The redacted notice and [activity projection](../../server/store/activity/orders.ts) commit with the release. No new financial writer or cross-module table access. The dependency inventory adds the site read and kitchen types. Only the required operations and schemas are published.

## Acceptance

The test counter used an isolated mapped café and synthetic staff. Counter roles are Owner, Café and Barista. Manual and local prompts use the same review and read paths. An AI request can neither submit the cancellation nor print.

| Case | Operator and check | Observed result |
| --- | --- | --- |
| OB-02B-01 | Counter · [original and amended orders](../../server/store/holdCancellation.test.ts) | Revision zero and revision one each produced one notice. Reusing the table label could not redirect a retry. Closure removed active lines, label, amendments and ticket access. |
| OB-02B-02 | Counter · [screen and local prompts](../../tests/hold-cancellation.spec.ts) | Reviewed Table 4 at two Cappuccinos reduced to one. Back had no effect. Switched between the manual review and local command. Checked keyboard, 375 px layout, mixed input, unsaved edits and the two notice lookup methods. |
| OB-02B-03 | Counter, wrong role and revoked operator · [access and legacy API](../../tests/hold-cancellation-api.test.ts) and [races](../../server/store/holdCancellation.test.ts) | Rejected missing authority, sibling and foreign origins, stale revision, inactive identity, wrong site and payment claim. Both terminal orderings of payment and cancellation had just one winner. An amended ticket needed a fresh review. |
| OB-02B-04 | Original operator · [rollback and restart](../../server/store/holdCancellationRecovery.test.ts) and [client recovery](../../web/holds/useCancellation.ts) | Lost a response after commit and retried the same request on reload. Concurrent identical retries recovered one result. Changed input or actor failed. Reservation, audit and final session failures rolled back. Reopening storage retained the result. |
| OB-02B-05 | Two orders · [last-unit test](../../server/store/holdCancellationStock.test.ts) | The competing order could reserve the last bakery unit only after release. A duplicate could not free it again. Night close reserved count fell from 2 to 1 and the preview version changed. Sales, Books, inventory and batches stayed the same. One audit event. |
| OB-02B-06 | Owner and counter · [legacy responses](../../tests/hold-cancellation-api.test.ts), [printing](../../tests/hold-cancellation.spec.ts) and [practice shift](../../tests/practice-day.spec.ts) | Older callers retained the order-ID response. No invented outlet or unticketed notice. Blocked a stale preparation preview and simulated printer failure. Reprinting used the same reference without private lines. Checkout, customer linking, amendments, stock and the 10 → 7 → 5 shift passed. |

## Reproduction

On the development host, used Node 24.22.3, pnpm 11.25.0 and Chromium. A host disconnect interrupted the final local compatibility run. Recovered the edits from the approved base and reran them in [clean GitHub jobs](https://github.com/parmarkm/aurvenik/actions/runs/52750123381) at `5edcdb2` using Node 24, the frozen lockfile and Playwright. The isolated verification branch contains only test-specific workflow changes beyond the application snapshot and review note. The release preserves the normal workflow.

| Check | Result |
| --- | --- |
| `git diff --check`, `pnpm lint`, `pnpm build` | Passed. ESLint reported 27 warnings and zero errors. The build reported the large bundle warning. |
| `AURVENIK_BASE_SHA=72d2cb5290e9c99f01bf6026078beaaf3ac33e94 pnpm check:drift` | Passed. 23 architecture checks, 8 ownership and port tests, 1,034 AI and workflow tests. Public compatibility held against the two historical baselines and the approved commit. |
| [API and module checks](https://github.com/parmarkm/aurvenik/actions/runs/52750123381/job/163264732034) | 370 passed across 21 files. Includes cancellation, amendment, active tickets, authorization, claims, checkout, stock, audit, storage ownership and both assistant paths. |
| [Chromium checks](https://github.com/parmarkm/aurvenik/actions/runs/52750123381/job/163264731618) | 23 kitchen and hold scenarios plus 16 billing and shift scenarios passed. The test job records the exact selected files and commands. |

Each suite has its own scope. Some test files occur in more than one group. The original local checks exposed a compatibility issue with the old discard preview and a difference in field order on retry. Both were corrected. A later type check protected the published held-order shape by moving notice lookup into an optional callback. The tested code and generated action guide were verified against the candidate before publication.

## Upgrade and field limits

In a separate local rehearsal, created a mapped v0.1.105 practice store from `72d2cb5`, paid ₹180, saved and amended a held order, closed the store and copied it. Opened the working copy on the new implementation, compared stock and ticket, cancelled revision 1, restarted and recovered the same notice. Replaying the first bill kept ₹180. A distinct sale brought the total to ₹360. Restoring the untouched copy separately on v0.1.105 recovered the amended ticket, stock and original ₹180 sale. The release jobs also check restart and rollback with disposable records.

Before any field upgrade, stop all writers, close the practice store and retain a verified backup. If comparison fails, stop affected writes, isolate the copy, preserve activity and reconcile later entries before recovery. Never overwrite later sales with a stale copy. Real printer delivery, café LAN model quality, the Qbit device, Hostinger connectivity and live use remain unverified. Stop here for Owner review before any further OB-02 brief.
