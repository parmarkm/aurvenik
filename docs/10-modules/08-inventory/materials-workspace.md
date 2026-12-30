# Inventory management · Materials · v0.1.55

**30 December · proposal only.** The unlinked sale behaviour described below remains in v0.1.106. [OB-02C](../../16-tasks/foundation/OB-02C.md) proposes blocking payment for a made-to-order item without a cleared current recipe. The existing yield calculation and finished-stock rules remain in force.

For traced site deliveries, unbilled stock, original documents and trial usage, follow [Site stock](site-stock.md). The shortcuts below still serve the shared pool. Match a bill to a saved site delivery from Site stock, since the immediate bill path receives new goods.

Bakery, Executive Chef or Owner opens **Workspaces → Inventory management**. The stock list shows items with movements first. Search for a name, item code or supplier GTIN. Select a row to see the balance, bills, linked recipes, production, transfers and sales. The stock list refreshes when another terminal posts a change. Use **Refresh inventory** to check again.

Open **[Stock alerts](stock-alerts.md)** to review expected shortages, expiry risk, supplier credit and planned purchases. Open any material and choose **Stock forecast** for its estimate.

[Stock list](../../05-ux-design/counter/materials.png) · [Phone](../../05-ux-design/counter/materials-mobile.png) · [Wheat flour from purchase to sale](../../05-ux-design/counter/material-trace.png)

## INV-008 · Separate materials from outlet products

Use **Add material** for a new ingredient or packaging item and **Receive materials** for an unpriced delivery. “Open inventory management” and “Receive materials” open the same screens. Only the Owner, Executive Chef and Bakery can make these entries. The [outlet workflow](../../00-index/staff-accounts.md#where-to-record-a-delivery) accepts dispatched products and finished resale lots. Confirming a product receipt never adds ingredient stock. Selling a made-to-order product still deducts its recipe automatically.

[Role and audit tests](../../../server/outletReceiving.test.ts) exercise denied material and invoice attempts, an undelivered batch and replay after dispatch. The [shift test](../../../tests/counter-shift.spec.ts) checks separate staff on screen. Confirmed entries retain their original operation IDs on retry. No stock migration or new account is required.

## Receive a delivery once

1. Check the [starter catalogue and code references](starter-list.md). The 870 starter entries begin with no stock. Choose the same item that the recipe uses. Use **Add material** for a missing ingredient or packaging item. Enter a category and leave the code blank for an automatic `MAT-` code. Supplier GTIN, HSN and reorder level are optional.
2. For a supplier invoice, choose **Purchase bills → New purchase bill**. Enter the supplier, invoice number and date. Enter a line for each material and lot. Select a material by name, code or GTIN. For ingredients, record grams, kilograms or packs with the grams per pack. For packaging, record units or packs with the pieces per pack. Weigh liquids or use verified weights.
3. Enter each line’s full amount before tax and its tax in rupees. Check the supplier lot and expiry against the delivery. Leave an expiry blank only if it is genuinely unknown or inapplicable. Aurvenik cannot enforce a missing expiry.
4. Choose **Review bill**, check each quantity and the invoice total, then **Post bill and receive stock**. This posts all lines together. A failed line leaves the whole bill unposted. A posted bill can be searched, opened and printed. Always review before posting. Posted bills stay immutable. Track credits and returns against the original bill.
5. For an unpriced delivery without a bill, use **Receive materials** or the item's **Quick receipt**. Enter grams or units. A new free-text name creates a distinct balance. Check spelling first. Do not enter the same delivery again under Purchase bills. A quick receipt has no supplier, cost, lot or expiry.

Use the same supplier spelling and invoice number for duplicate protection. The same supplier cannot reuse an invoice number in another year in this version. Leading zeros and punctuation matter. If a connection drops, use **Retry** in the same tab, even after reload. Closing the tab can lose the saved request. Check the bill register or history before re-entering any delivery.

## Check a café sale

The [sample counter screenshot](../../05-ux-design/counter/coffee-stock.png) shows 144 g left after two cups from 180 g. The independent exercise below starts with 100 g.

1. Open **Recipes → Cappuccino**. Check the sample yield of one cup, 18 g Coffee beans and 120 g Milk. Change the amounts to your actual measured recipe. Existing recipes are preserved. Select packaging per finished unit if applicable.
2. Receive 100 g Coffee beans and 500 g Milk once. For example, ask “Receive 100 g of Coffee beans” and confirm. A normal installation starts with zero ingredient stock.
3. Using the sample recipe, add two cappuccinos to an order manually or with Ask AI. **Charge** checks stock. Cancelling the review consumes nothing. **Confirm cash** saves a single ₹240 sale and deducts 36 g of beans and 240 g of milk. If a response is lost, choose **Retry checkout** without collecting cash again.
4. Ask “Show stock of Coffee beans”. Expect 64 g available, and 260 g available on Milk. Look under **Made-to-order sales** for the recipe revision, quantity sold and total grams used. **History** gives the receipt number and operator. The owner can search that receipt in **Activity log**.
5. For genuine additional use, open the material and choose **Issue stock**. Enter the grams or units and a reason. “Issue 5 g of Coffee beans because grinder calibration” opens the same confirmation and leaves 59 g after confirmation. Use the waste review process for disposal. Never issue stock a second time for the same recipe.

The checkout reads the current recipe at payment and rounds scaled weights up to whole grams per ingredient and item line. Packaging is per finished unit. A recipe without a yield blocks payment. An item with no recipe has no material tracking. Only confirmed sales consume ingredients. Open carts and held orders do not reserve raw materials. Payment checks again in the same transaction as the receipt and rejects a shortage. If someone took the last ingredient after the cash review opened, reconcile any cash before retrying.

## Settle a supplier bill

Open **Purchase bills**. Use **Open bills** for unpaid invoices and **Supplier balances** for the totals. Check that the invoice, delivery line and supplier are correct. Review each entry before confirming. The original bill remains available for reprinting.

| Action | Who | Effect |
| --- | --- | --- |
| Record payment | Owner | Enter an external payment reference, date and amount up to the outstanding balance. No funds move through Aurvenik. |
| Add credit note | Owner | Enter a price credit reference, reason and amount. This reduces the balance without changing stock. |
| Return stock | Owner or Executive Chef | Select the lot, quantity and reason. Check the calculated tax-inclusive credit and record its reference. Confirmation saves the credit and removes that stock together. |

A return uses unheld stock still on that bill line. Expired items can go back to the supplier. Each partial return takes its cumulative proportion of the gross price, less prior returns, capped by the remaining uncredited invoice amount. A multi-line return currently needs a distinct reference per line. Payments have their own supplier reference series. Price credits and returns share one series. Do not enter the same credit twice.

**Due** equals the invoice total less all payments and credits. A negative balance appears as supplier credit against that invoice. The app does not offset credit across bills automatically. Search by payment or credit reference to reopen and print the record. Retrying after a lost response uses the original operation ID.

## Follow ten loaves

These are practice quantities. Use future dates and set the Sourdough Loaf stock rule to **Bakery batch**. The bill and sales do not interact with a payment provider.

| Step | What to record | Expected result |
| --- | --- | --- |
| Receive supplies | 200 g and 650 g of Wheat flour in separate lots. Use the earlier expiry for the 200 g lot. Receive 1 kg each of Water, Salt and Sourdough starter, plus 15 Bread bags. | 850 g flour and 15 bags on hand |
| Set recipe | In **Recipes**, set Sourdough Loaf yield to 10 units. Check 500 g flour, 350 g water, 100 g starter, 10 g salt and one Bread bag per loaf. | The stock link on each recipe line opens its material |
| Plan and start | In **Batches** plan 10, then start 10 with an expected ready time. | No deduction at planning. Starting takes 200 g from the earlier flour lot and 300 g from the later one. 350 g flour and five bags remain. |
| Record output and transfer | Record 10 produced. Dispatch seven from the bakery. Accept seven at the outlet. | Three remain in the bakery and seven are available at the outlet |
| Sell two | Add two from that batch and confirm cash. Open Wheat flour and expand the batch under **Production to sale**. | Three in the bakery, five at the outlet, two sold. The flour and bags stay at 350 g and five. |

[Production accounting](production-inputs.md) describes yield, direct output and shortage decisions. Set the yield **before** planning to track ingredient use. Each plan retains its recipe version. Packaging is per unit started. A finished batch sale does not deduct ingredients again. Bought-in finished goods use **Receive products → Receive resale product** at the outlet. The materials ledger covers the production stock pool. Locations apply to finished goods.

## Reconcile quantities and costs

- **Received** accumulates quick receipts and supplier bill lines. **Used** includes production, direct recipe sales and other material issues. **On hand** is received minus used, returned and approved disposal, plus signed count adjustments. **Available** excludes held and expired quantities, counting their overlap once. The stock screen can show a shortfall if the chef previously proceeded with a documented shortage.
- **Low stock** includes items at or below their reorder level. With no threshold, it shows tracked items at zero or below. Unused starter entries generate no alerts. Choose **Edit material** to change these settings. Names, types and codes stay fixed to preserve history.
- **Billed stock on hand** is the remaining billed quantity at the original net line cost, including any held or expired units still physically present. Each remaining line is rounded to the nearest paisa. Unpriced stock is shown separately. The register includes tax. These are internal purchase records and purchase-cost estimates. Price credits affect supplier balances. They do not revalue remaining stock. Tax filing and margins are separate.
- **Lot allocation** uses the earliest eligible expiry first, then receipt time. Undated billed lots follow dated ones. Loose unpriced stock is used last. Physically pick in that order. A delivery that covers a previous negative balance displays the offset separately. It does not assign the new lot to an earlier batch.
- Stock is usable through its expiry date in India. Expiry blocks use from midnight, regardless of trading-day cutoff. Neither expired stock nor stock on hold can cover a production shortage, even with a reason. Report expired or damaged stock with **Report disposal**, selecting a specific supplier lot when applicable. The admin reviews the quantities and authorizes disposal.
- **Count stock** records an observed total and reason. Missing quantities are held for admin review. The count adjustment preserves later movements. Open **History** for staff, time, movement, linked batch, lot allocations and review outcomes. Use **Activity log** as admin to trace who posted an invoice.

## Implementation and verification

Each task has a matching [local prompt](../../07-ai/operation-coverage.md). The screen and prompt share the same validation, role checks and confirmation. The model never posts bills or queries the database. Keep the existing Fastify app, Drizzle/PGlite store and React workspace. Apply the [role guide](../../00-index/staff-accounts.md) to both input paths.

| Task and outcome | Contract, repetition and stop condition | Evidence |
| --- | --- | --- |
| INV-003 · Identify a material | Merge the starter list, existing names by type and custom entries. Validate new names, codes and GTINs. An operation ID repeats one result. A stale settings version fails. Reading creates no stock. | `materialCatalog` and `materialCatalogProfiles` store tests, `material-catalog.spec.ts` |
| INV-004 · Receive a bill | Save one immutable supplier invoice and receipt per line in one transaction. Retry the same operator and payload. Reject duplicates and mismatches. Printed copies have no stock effect. | `materialBills.test.ts`, `material-bills.spec.ts` |
| INV-005 · Protect a lot | Persist the selected receipt quantities when production begins or a report holds stock. Reject changes against stale inventory, expired usage and disposal above the selected balance. | `materialLots.test.ts`, `inventory.spec.ts` |
| INV-006 · Trace through sale | Read the saved recipe and material movements, batch locations, reservations and settled quantities. Refresh preserves history and omits customer and payment details. No second consumption. | `materialTrace.test.ts`, `recipe-catalog.spec.ts`, `material-ledger.spec.ts` |

See the [v0.1.52 task contracts](../../tasks/INV-007.md) for checkout, material issues, supplier actions and staff access. Run from the repository root.

```sh
pnpm exec vitest run modules/materials shared/material server/materialBook server/materialIssues server/store/saleMaterials server/store/material server/store/inventory web/materials web/recipes/materials
pnpm build
pnpm exec playwright test tests/cafe-materials.spec.ts tests/material-settlements.spec.ts tests/material-catalog.spec.ts tests/material-bills.spec.ts tests/material-ledger.spec.ts tests/recipe-catalog.spec.ts tests/materials.spec.ts tests/inventory.spec.ts
```
