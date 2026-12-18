# TRANSFER-001 · Record where expired goods went

**v0.1.44 · Practice shift.** A staff member accounts for expired units still in transit by recording their actual destination and submitting a photo for waste review. This closes [priority 4 of the shift audit](../../18-progress/nuark-practice-audit.md#exceptions-that-block-live-use) for batch quantities. The [decision](../../17-decisions/003-expired-transfers.md) explains how quantities are matched to dispatches.

## Operating example

The chef produces 10 loaves and dispatches 7. The 7 expire before acceptance. All 10 stay off sale. Open **Receive products** for outlet staff or **Batches** for bakery staff and the owner. Find the expired batch by code and choose **Transfers**.

| Physical count | Prompt or screen action | After confirmation |
| --- | --- | --- |
| 4 arrived at the outlet | “Receive 4 expired units from batch 1 at outlet” or choose **Arrived at outlet** | 3 bakery, 3 in transit, 4 outlet, 4 awaiting waste review |
| 3 went back to the bakery | “Return 3 expired units from batch 1 to bakery” or choose **Returned to bakery** | 6 bakery, 0 in transit, 4 outlet, 7 awaiting review |
| Admin approves disposal of the 4 at the outlet | “Approve waste report #1 for batch 1” or open **Waste** | 6 bakery, 0 in transit, 0 outlet, 4 approved, 3 awaiting review |

The cashier or receiving helper confirms arrivals. The chef or dispatch helper confirms returns. An admin can do either. The operator checks the destination and quantity, supplies a reason and photo, then confirms. Set the goods aside. Only discard them after the owner or Executive Chef approves disposal. Rejecting a report leaves the goods where staff counted them and still expired. Use **Waste → Report waste** at that location for corrected evidence. Unaccounted units remain in transit.

[Desktop transfer form](../../05-ux-design/counter/expired-desktop.png) · [Phone transfer form](../../05-ux-design/counter/expired-mobile.png)

## Recovery

- **Lost report reply** — Use **Retry expired transfer** in the same tab. After a reload, open the original batch under **Transfers**. A retry remains available even at zero in transit. Closing the tab can lose the pending request. Check the saved report and photo under **Waste** before starting a new entry.
- **A window left open at midnight** — Refresh the workspace to load the server date. A normal receipt attempted after expiry fails. Use **Refresh transfers** on the ticket. Resolve any earlier unconfirmed movement first. If two units were accepted before expiry, only five of the original seven can still be in transit.
- **Short count** — If reported waste overlaps a missing unit, the owner checks the shortage before approving disposal. An expired unit found later remains off sale.

## Contract

- **Scope** — Reuse the waste review, staff permissions, batch records and location balances. Do not change expiry, create a saleable receipt, deduct ingredients again, write off a missing item or approve disposal automatically.
- **Inputs** — The existing `PUT /api/batches/:number/waste/:location` takes batch, destination, operation ID, positive whole quantity, reason and photo. The expired transfer form also sets `expiredTransfer` to true. Only the server assigns the actor, time and dispatch links.
- **Rules** — Use actual production expiry and the IST calendar. Normal acceptance is valid through the expiry date. Only after that date may staff account for a quantity still in transit. Use dispatch order within a batch, allocating ordinary acceptances first. A partial count can span several sends. Retain the quantities linked to each dispatch. Legacy direct receipts never consume a dispatch.
- **Effect** — One transaction records both the physical movement and the pending waste report with evidence. The destination counts include these goods until approval. Pending waste is a subset of physical stock. Disposal decisions never recreate a transfer. The POS cannot reserve, hold or charge expired units.
- **Retry** — Retain the approved input and operation ID across a lost response. An identical replay returns the report, including any later decision. Refuse conflicting reuse and excess quantities even during concurrent submissions.
- **Stop** — Reconcile all 10 units in the example through dashboard and night close. Check failed and repeated confirmations, rejection, approval, expiry at midnight, permissions and both manual and prompt routes. Verify a database from v0.1.43 with an outstanding dispatch.

## Repeat on isolated data

Run `pnpm test` and `pnpm test:e2e`. The [dispatch and retry checks](../../../server/store/expiredTransfer.test.ts) cover multiple sends, a legacy direct receipt and two destinations competing for the remaining units. The [API checks](../../../server/expiredTransfer.test.ts) use signed-in accounts. [Balance checks](../../../server/store/expiredBalances.test.ts) cover closing, shortages and sale attempts. [Browser checks](../../../tests/expired-transfer.spec.ts) cover scanning, evidence, mobile prompts and lost confirmations. The [midnight trial](../../../tests/transfer-midnight.spec.ts) controls the server clock without changing the machine clock.
