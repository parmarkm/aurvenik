# Cancel an unpaid kitchen order

[OB-02B requirements](../../16-tasks/foundation/OB-02B.md) · [Practice evidence](../../18-progress/ob02b-evidence.md) · [Amend a quantity](kitchen-amendments.md)

Use this for the **entire unpaid ticket**. The signed-in Owner, Café operator or Barista needs counter access at the original mapped outlet. Resolve unsaved edits first. Never cancel a paid bill here.

1. Select **Held orders** and **Discard** beside the correct order. With local Ask AI, enter **Review kitchen cancellation for Table 4** or **Discard Table 4**. If there is any doubt, choose the order manually.
2. Compare outlet, label, KOT, revision, quantities and reserved units with the kitchen. For example, if two Cappuccinos became one at revision 1, expect one Cappuccino. **Back** leaves the order unchanged.
3. Only **Confirm cancellation** stops the entire ticket. Contact the kitchen immediately. The remaining reservation becomes available once. Account for prepared food through the separate waste procedure. There is no payment, refund, new receipt, points entry or automatic waste adjustment.
4. Check the cancellation reference and time. Choose **Print cancellation**. The stop notice covers all revisions through the one shown. It omits the order label, items and prices. Confirm receipt with kitchen staff.

## Recovery

| Situation | Action |
| --- | --- |
| Lost reply | Stay on the same signed-in counter. After reload use **Retry cancellation**. Do not create another request using the table name. |
| Printer problem | Notify the kitchen directly. Check the print queue. Open **Held orders → Cancellations**, enter the KOT number and choose **Show cancellation**. Alternatively ask **Show kitchen cancellation for ticket 42**. Check the same reference before reprinting. |
| Stale ticket or payment in progress | Stop. Reopen Held orders and check Sales. Review the latest saved quantities only if the ticket remains unpaid and unclaimed. |
| Missing outlet, missing ticket or denied access | Ask the Owner to reconcile the original record and outlet. Do not invent a KOT or bypass the reviewed action. |

## Module contract

The [counter port](../../../server/ports/counter.ts) exposes optional typed operations for older adapters. The [routes](../../../server/holds.ts) reject unavailable operations. The [held-order owner](../../../server/store/holds/cancel.ts) alone coordinates this transition. The [stock owner](../../../server/store/stock/heldReservation.ts) checks the open allocation and the [activity projection](../../../server/store/activity/orders.ts) records the actor, outlet, KOT, operation and revision. The notice is stored on the terminal held row in the same transaction. No membership dependency.

| Route | Purpose |
| --- | --- |
| `GET /api/holds/:operationId/cancellation-review` | Read the current ticket and reservation without a write. |
| `POST /api/holds/cancel` | Submit the held order ID, reviewed revision and one new operation ID. An authorized identical replay recovers the saved result. |
| `GET /api/holds/cancellations/:key` | Read by cancellation reference or outlet-scoped KOT. Recheck before printing. |
| `POST /api/holds/discard` | Preserve the legacy order ID and response shape. The current counter never falls back here. Older records lacking a real ticket or outlet cannot gain a fabricated notice. |
