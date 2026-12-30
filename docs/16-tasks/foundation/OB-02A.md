# OB-02A · Amend the kitchen ticket for an edited held order

**Status** · Documented and queued. Start implementation only after the Owner gives the go-ahead.

[P10 phase brief](P10.md) · [Delivery order](../../15-roadmap/ordering-and-billing.md) · [OB-01 evidence](../../18-progress/ob01-ordering-billing-audit.md#reproduced-gaps) · [Module boundaries](../../17-decisions/013-module-boundaries.md)

## Outcome

A cashier changing the quantity of an existing item on an open held order can review and confirm one kitchen amendment. The kitchen can see the changed quantity and the current instructions for the same order. For example, the original ticket for Table 4 says two cappuccinos and the amendment says two → one.

## Contract and scope

- **Order and ticket ownership.** The held-order owner validates the current order revision and applies the approved quantity change through the existing stock eligibility and reservation rules. The kitchen ticket owner stores the amendment against the original ticket and order revision. Keep the original ticket available as history, with the amendment identified separately. Other consumers use published operations and retain their current contracts.
- **Review and confirmation.** The request identifies the held order, the expected revision, the existing item and the target quantity. The server resolves current facts and checks the active actor, site, permission, order state and stock before confirming. Reject a stale review, an unavailable increase, a closed order or an unauthorized request. An unchanged quantity creates no amendment. A draft is visibly pending until confirmed.
- **Retry.** One operation ID binds the confirmed edit to its saved result. A lost reply, reload or concurrent retry returns that result with the same amendment reference. A second intentional edit starts from the current revision. Reserve or release only the quantity affected by the accepted edit through the stock owner.
- **Screen and AI.** From the resumed held order, change the quantity and open the amendment review. “Review kitchen amendment for Table 4” opens that same review for the current edit. Show the original quantity, proposed quantity and order label. Keep confirmation explicit and the screen usable with the model off. Printing is a separate staff action that reads a saved ticket.
- **Boundary.** This slice covers a positive quantity change on an existing line. Adding or removing lines, cancelling tickets, preparation status and kitchen routing follow separately. The amendment has no sale, payment, invoice, material-use or Books effect. Keep the ordinary checkout and existing receipt and kitchen ticket reprint paths available.

## Acceptance and stop

| ID | Practice proof |
| --- | --- |
| OB-02A-01 | Hold two cappuccinos as Table 4, reduce the quantity to one, and confirm. The original ticket still shows two, the saved amendment shows two → one and current kitchen instructions show one. |
| OB-02A-02 | Compare the screen and prompt reviews from the same state. Review makes no write. Confirm with the same authorized role. Repeat the screen flow with the model off. |
| OB-02A-03 | Lose the reply and retry the same operation after reload. Recover one amendment. Reject a competing stale edit, an unauthorized actor, a closed hold and an increase for which tracked outlet stock is unavailable. |
| OB-02A-04 | Reprint the original and the saved amendment. Compare reservations and verify that printing, retrying and the amendment produce no sale or financial posting. Complete a separate ordinary checkout to verify its existing behavior. |

Stop after these checks pass on isolated practice data. Run the focused held-order and kitchen tests, the checkout and stock regression checks, `pnpm build` and `pnpm check:drift`. Record the version, results and any physical-printer checks still open in the handoff before opening the next implementation brief.
