# Production to POS build brief

The first release sequence implements the [agreed practice shift](nuark-practice-shift.md) on one shared Aurvenik instance. Staff set up the product and recipe in the app. The existing Batches screen saves a plan and recipe snapshot. A saved plan gains stock only when the chef records actual output through a new operation.

| Order | Deliverable | Acceptance check |
| --- | --- | --- |
| 1 | Record actual output from a saved batch plan. Show expected ready time, expiry and actual quantity. | Completing a plan for 14 with 10 good units creates 10 downstairs and zero upstairs. Retrying returns the same result. Old plans open without creating stock. |
| 2 | Record outlet receipts against a produced batch. Support typed or scanned batch codes and quantity entry. Require bakery dispatch and outlet acceptance as separate operations. | Receive 7 of 10. Another device sees 7 upstairs and 3 downstairs. Retrying the same receipt does not add another 7. A second intentional receipt can move remaining stock. |
| 3 | Connect tracked products to POS reservations, cancellation and checkout. | The first cashier to add the last eligible unit reserves it. Checkout consumes the reservation once. Cancellation releases eligible stock. Bakery and expired units are blocked. |
| 4 | Record photo-backed waste, reconcile both locations and obtain second sign-off. | The baseline closes with 5 sold, 2 upstairs and 3 downstairs. A documented waste and an unexplained shortage appear as distinct outcomes. |

## Shared state

The server owns stock and reservations. Each business action validates and saves the movement and its outcome together. A retry carries the same operation ID and returns the original outcome. Separate sessions see the same availability. During an interrupted request, the UI must recover the outcome before implying it succeeded or encouraging a new write.

Record product, batch, quantity, origin, destination, event time and operation ID for each movement. Keep the operational history available to live reporting and future forecasting. Track required dispatch and outlet acceptance separately. Support individual or bulk tracking during transfer. At POS, use the shared batch barcode, reserve one unit per scan, and persist the actual batch picked. Show outlet and bakery availability separately and support replenishment requests.

## Practice build through v0.1.50

The [operational foundation trial](../18-progress/operational-foundation.md) combines role-based production, actual expiry and labels, partial deliveries, cart recovery, one sale, approved waste and a signed close. The [admin history](../10-modules/33-reports/activity-log.md) follows the batch from plan to close. Individual pieces are tracked only during delivery. Counter staff sell from the received batch by name or code.

The [practice audit](../18-progress/nuark-practice-audit.md) checks the sequence below against the original operating decisions. This build also protects the [original batch when a cashier edits a cart](../10-modules/18-pos/counter-prompts.md#pos-012--keep-an-earlier-pick-when-the-cart-changes).

The [stock rule](../10-modules/14-barcodes/stock-rules.md) now applies from item creation. Staff can select the product by name or use an optional barcode. Bakery batches and bought-in lots start at zero until outlet receipt. Made-to-order items skip finished stock.

For [goods expiring in transit](../10-modules/12-batches/expired-transfers.md), staff record the physical destination, count, reason and evidence in a single report. Arrivals and returns update location counts immediately. The separate admin decision controls disposal.

A [cutoff change](../10-modules/32-shifts/trading-cutoff.md) preserves the active period once there is a paid sale or submitted close. The same dates drive sales, dashboard and close review.

The original steps below are a record of delivery order. The current build adds [individual staff access](staff-accounts.md), a [shared live dashboard](../10-modules/34-dashboard/DASH-001.md), [production material accounting](../10-modules/08-inventory/production-inputs.md) and [reviewed prompts by role](../07-ai/operation-coverage.md). Both terminals must connect to the same Aurvenik instance. Start from **Point of sale** for a cashier or **Batches** for a chef.

**Stock to deduct** uses net material balances. **Compare ingredient receipts** is a separate historical comparison with all deliveries. Use the former for deciding how much to start. New plans and starts require [whole recipe multiples](../10-modules/06-recipes/recipe-quantities.md). Packaging is per unit. Café drinks use ingredients at payment. Confirmed usage is kept separately from actual finished output.

## Dependencies and limits of the first increment

- The existing recipe snapshot captures ingredients but has no recipe yield. Define yield and ingredient stock before deducting materials when production starts. The first output increment can verify finished quantity independently.
- The [owner creates the first account](staff-accounts.md) before the counter opens. Server checks apply to every role and to local prompts.
- Use the configured trading day and cutoff for sales and night close. Expiry follows its own recorded local date or time. Advance and balance due timing are settings for the pre-order workflow.
- Reuse the saved-plan screen and barcode handling. Manual and AI paths call the same server operation. For example, “Record 10 croissants completed for batch 12” and the completion form both preview the actual quantity and require the same confirmation.
- Capture live stock and sales history from the first increment. Longer-term forecasting, customer occasions and campaign execution build on those records.

## Actual output increment

Open a saved plan in Batches, enter the actual units and choose **Confirm output**. In Batch AI, “Record 10 units completed for batch 12” opens the same form with the quantity filled in. The actual production date comes from the server’s current local calendar date. The recorded shelf life determines the actual expiry.

Each saved plan has one completion. Repeating the same confirmed quantity returns the existing result. A different quantity after completion is rejected. This record represents production in the bakery. Checkout stock enforcement, ready-time tracking and ingredient deduction are separate increments.

## Outlet receiving increment

In Batches, open a completed plan by selecting it or scanning or typing its existing plan code. Enter the quantity that arrived and choose **Confirm outlet receipt**. “Receive 7 units from batch 12” in Batch AI opens the same form for review. The completed plan shows the remaining bakery count and total received at the outlet. Another device can reload Batches to see those counts.

Receipts record a quantity and timestamp against a batch. They move quantities directly from the bakery. Reopening a batch with an unconfirmed receipt lets staff retry it with the same quantity and operation ID. The server prevents over-receiving, receiving an expired batch and double counting a retry. This describes v0.1.23. The revised workflow requires a dispatch before outlet acceptance, individual or bulk tracking during transfer, separate staff permissions, and stock enforcement at checkout.

## Required dispatch increment

In v0.1.24, open a completed batch and confirm the quantity sent under **Bakery dispatch**. Outlet staff open the same batch by selecting it or entering its batch code and confirm the quantity that arrived. The batch shows bakery, in-transit and received counts. Receipts can only use in-transit quantity for that batch. Historical direct receipts continue to count at the outlet.

The current practice workflow includes staff authentication, role permissions, individually tracked transfers and outlet stock checks. A made-to-order sale uses the [recipe stock rules](../10-modules/08-inventory/materials-workspace.md) at payment.

## Staff accounts increment

v0.1.25 adds configurable staff accounts and server-enforced production, dispatch, outlet acceptance and checkout permissions. See [staff account setup and checks](staff-accounts.md). The configured staff mode is available for a local practice shift. Live network deployment and the later approval workflows still require their own verification.

## POS reservations and deductions

v0.1.26 tracks POS stock for products with saved batch plans. Unrelated menu products keep their existing checkout flow. The menu shows total available, outlet available and bakery available. A batch barcode scan reserves one unit of that batch. A menu add or an approved AI cart change uses earliest available expiry first. A sale records its batch allocations. Cash confirmation rechecks the reservation and expiry, then saves the sale and deduction in one transaction.

Test two POS tabs against one outlet unit. The first successful add removes that unit from availability. Clear the winning cart to release it, then scan and sell from the other cart. A repeated checkout returns the original receipt. A held order retains reserved units until checkout or discard. To change a held order backed by reserved stock, discard it and create a new order.

A cashier can [recover an interrupted cart](../10-modules/18-pos/cart-recovery.md) from another tab or device at the last server-confirmed change. Stock reservations have no automatic timeout. The temporary cash review lock expires independently. A [piece or bulk receipt](../10-modules/12-batches/dispatch-matching.md) is tied to its dispatch.

## Outlet replenishment

In v0.1.27, select **Request replenishment** in the POS and choose a batch with stock in the bakery. You can also open a batch in Batches or use **Batch AI** with “Request 2 units from bakery batch 12”. Review the quantity and send the request. The bakery sees outstanding requests in Batches after refresh. The outlet can cancel a request’s remaining quantity from the batch.

The request does not move stock or reserve units for a customer. A dispatch from the same batch fulfils outstanding requests in creation order, up to the dispatched quantity. Only the outlet receipt increases stock available for sale. A dispatch retry does not fulfil a request twice.

## Photo-backed waste review

In v0.1.28, open the completed batch and choose **Report waste**. Select the location, enter the quantity and reason, and attach a photo. On a phone, the file picker can open the camera. A connected browser camera also works where the browser grants access. Use a saved photo if the camera is unavailable. In Batch AI, “Report 1 unit as waste from batch 12” pre-fills the form. Staff still provide the evidence and submit it.

A report sets aside the affected quantity so it cannot be sold or dispatched while under review. It remains in physical stock until approved. The Executive Chef or Owner opens **Waste awaiting review** in Batches, checks the evidence and approves or rejects the report. Approval records who decided and deducts the waste once. Discard the item after approval. Rejection releases the blocked quantity. Expired pieces can be reported as waste even though they are already blocked from sale. This workflow covers finished batches in the bakery or outlet. Ingredient disposal and full closing reconciliation are separate increments.

### Night close

In v0.1.29, an admin sets the IST trading-day cutoff and selects a second signer under **Night close → Close settings**. A cashier opens **Night close** or asks AI “Open night close,” selects the trading day, enters physical counts for both locations and enters counted cash. Review shortages, overages and cash differences before submitting. The designated signer reviews the same snapshot from a separate account and selects **Sign off close**. Repeat submissions and signatures return the saved result.

The expected counts include reserved, expired and pending-waste stock still on hand. Approved waste has already been deducted. In-transit quantity appears separately. The close preserves the physical count and records discrepancies for review. Cash uses paid counter sales within the selected trading day. For a previous trading day, the report combines that day’s cash with stock at the actual time of count. Staff can submit a close for the current or previous trading day and reopen any saved close by date. This release records cash only.

In v0.1.41 [late sales](../10-modules/32-shifts/late-sales.md) require a fresh count and second sign-off. The previous counts and signatures stay available for review. Use **Refresh** or “Recount night close” on the selected trading day.

In v0.1.42 [stock shortages](../10-modules/32-shifts/stock-shortages.md) reduce availability at the affected location when the count is submitted. The first cart retains priority for the units still present. The Owner reviews missing quantities under **Night close** and records a reason for any recovery or confirmed loss. The [agreed Executive Chef authority](nuark-operational-decisions.md) is still pending in v0.1.59. Each confirmed loss lowers the next expected count. Waste retains its own evidence and approval.

### Production readiness

In v0.1.30 the chef opens a saved batch, enters an expected ready date and time in IST, and selects **Start production**. Batches show **Planned**, **In progress** or **Completed**. The chef can revise the estimate while the batch is underway. A prompt such as “Start batch #12, ready 2026-12-13 16:30 IST” opens the same ticket with the estimate filled in for review. Finished stock is recorded when confirming actual output. Ingredient shortages, recipe yield and capacity estimates are separate dependencies.

### Recipe yield

In v0.1.31 choose a saved recipe and select **Set recipe yield**, or ask “Set recipe yield for Sourdough Loaf to 8 units”. Enter the number of sale units made by the saved ingredient list and review the change before saving. New batch previews scale the ingredients to the planned count and round each requirement up to a whole gram. Saved batches retain the reviewed recipe and yield. Recipes without a yield still show their base quantities. The materials ledger added in v0.1.38 uses this yield.

### Materials from purchase to sale

In v0.1.51 the chef can select [coded production supplies](../10-modules/08-inventory/starter-list.md), post supplier bills and follow material usage through a saved batch to the outlet and sale. The [ten-loaf walkthrough](../10-modules/08-inventory/materials-workspace.md) covers lot balances and explains where to check usage after the sale.

### Materials receipts

In v0.1.32 the chef records whole grams of ingredients or individual packaging pieces under **Materials**. “Receive 2000 g of Wheat flour” and “Receive 100 units of Bread bags” open the same form for confirmation. The server records the receipt, staff account and time. An unconfirmed receipt can be retried from the same browser tab without doubling the delivery.

A batch with a saved recipe yield has a **Compare ingredient receipts** section. The comparison uses matching material names and cumulative receipts. The later inventory workflow adds physical counts, consumption deductions and packaging requirements for on-hand shortages. The comparison leaves the production decision with the chef.
