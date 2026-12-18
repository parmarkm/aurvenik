# Materials · v0.1.51

The chef or admin opens **Workspaces → Materials**. The stock list shows items with movements first. Search for a name, item code or supplier GTIN. Select a row to see the balance, bills, linked recipes, production, transfers and sales. Use **Refresh inventory** after another terminal makes a change.

[Stock list](../../05-ux-design/counter/materials.png) · [Phone](../../05-ux-design/counter/materials-mobile.png) · [Wheat flour from purchase to sale](../../05-ux-design/counter/material-trace.png)

## Receive a delivery once

1. Check the [starter catalogue and code references](starter-list.md). The 870 starter entries begin with no stock. Choose the same item that the recipe uses. Use **Add material** for a missing ingredient or packaging item. Enter a category and leave the code blank for an automatic `MAT-` code. Supplier GTIN, HSN and reorder level are optional.
2. For a supplier invoice, choose **Purchase bills → New purchase bill**. Enter the supplier, invoice number and date. Enter a line for each material and lot. Select a material by name, code or GTIN. For ingredients, record grams, kilograms or packs with the grams per pack. For packaging, record units or packs with the pieces per pack. Weigh liquids or use verified weights.
3. Enter each line’s full amount before tax and its tax in rupees. Check the supplier lot and expiry against the delivery. Leave an expiry blank only if it is genuinely unknown or inapplicable. Aurvenik cannot enforce a missing expiry.
4. Choose **Review bill**, check each quantity and the invoice total, then **Post bill and receive stock**. This posts all lines together. A failed line leaves the whole bill unposted. A posted bill can be searched, opened and printed. Always review before posting. This version has no supplier returns, credit notes or invoice reversal.
5. For an unpriced delivery without a bill, use **Receive stock** or the item's **Quick receipt**. Enter grams or units. A new free-text name creates a distinct balance. Check spelling first. Do not enter the same delivery again under Purchase bills. A quick receipt has no supplier, cost, lot or expiry.

Use the same supplier spelling and invoice number for duplicate protection. The same supplier cannot reuse an invoice number in another year in this version. Leading zeros and punctuation matter. If a connection drops, use **Retry** in the same tab, even after reload. Closing the tab can lose the saved request. Check the bill register or history before re-entering any delivery.

## Follow ten loaves

These are practice quantities. Use future dates and set the Sourdough Loaf stock rule to **Bakery batch**. The bill and sales do not interact with a payment provider.

| Step | What to record | Expected result |
| --- | --- | --- |
| Receive supplies | 200 g and 650 g of Wheat flour in separate lots. Use the earlier expiry for the 200 g lot. Receive 1 kg each of Water, Salt and Sourdough starter, plus 15 Bread bags. | 850 g flour and 15 bags on hand |
| Set recipe | In **Recipes**, set Sourdough Loaf yield to 10 units. Check 500 g flour, 350 g water, 100 g starter, 10 g salt and one Bread bag per loaf. | The stock link on each recipe line opens its material |
| Plan and start | In **Batches** plan 10, then start 10 with an expected ready time. | No deduction at planning. Starting takes 200 g from the earlier flour lot and 300 g from the later one. 350 g flour and five bags remain. |
| Record output and transfer | Record 10 produced. Dispatch seven from the bakery. Accept seven at the outlet. | Three remain in the bakery and seven are available at the outlet |
| Sell two | Add two from that batch and confirm cash. Open Wheat flour and expand the batch under **Production to sale**. | Three in the bakery, five at the outlet, two sold. The flour and bags stay at 350 g and five. |

[Production accounting](production-inputs.md) describes yield, direct output and shortage decisions. Set the yield **before** planning to track ingredient use. Each plan retains its recipe version. Packaging is per unit started. A sale of a made-to-order item without a production batch does not deduct recipe materials. Bought-in finished goods use **Batches → Receive purchase**. The materials ledger covers the production stock pool. Locations apply to finished goods.

## Reconcile quantities and costs

- **Received** accumulates quick receipts and supplier bill lines. **Used** counts production deductions. **On hand** is received minus used and approved disposal, plus signed count adjustments. **Available** excludes held and expired quantities, counting their overlap once. The stock screen can show a shortfall if the chef previously proceeded with a documented shortage.
- **Low stock** includes items at or below their reorder level. With no threshold, it shows tracked items at zero or below. Unused starter entries generate no alerts. Choose **Edit material** to change these settings. Names, types and codes stay fixed to preserve history.
- **Billed stock on hand** is the remaining billed quantity at the original net line cost, including any held or expired units still physically present. Each remaining line is rounded to the nearest paisa. Unpriced stock is shown separately. The register includes tax. These are internal purchase records and purchase-cost estimates. They do not calculate margins, tax returns or amounts due to suppliers.
- **Lot allocation** uses the earliest eligible expiry first, then receipt time. Undated billed lots follow dated ones. Loose unpriced stock is used last. Physically pick in that order. A delivery that covers a previous negative balance displays the offset separately. It does not assign the new lot to an earlier batch.
- Stock is usable through its expiry date in India. Expiry blocks use from midnight, regardless of trading-day cutoff. Neither expired stock nor stock on hold can cover a production shortage, even with a reason. Report expired or damaged stock with **Report disposal**, selecting a specific supplier lot when applicable. The admin reviews the quantities and authorizes disposal.
- **Count stock** records an observed total and reason. Missing quantities are held for admin review. The count adjustment preserves later movements. Open **History** for staff, time, movement, linked batch, lot allocations and review outcomes. Use **Activity log** as admin to trace who posted an invoice.

## Implementation and verification

Each task has a matching [local prompt](../../07-ai/operation-coverage.md). The screen and prompt share the same validation, role checks and confirmation. The model never posts bills or queries the database. Keep the existing Fastify app, Drizzle/PGlite store and React workspace. Use the production permission for supplier data and admin permission for reviews.

| Task and outcome | Contract, repetition and stop condition | Evidence |
| --- | --- | --- |
| INV-003 · Identify a material | Merge the starter list, existing names by type and custom entries. Validate new names, codes and GTINs. An operation ID repeats one result. A stale settings version fails. Reading creates no stock. | `materialCatalog` and `materialCatalogProfiles` store tests, `material-catalog.spec.ts` |
| INV-004 · Receive a bill | Save one immutable supplier invoice and receipt per line in one transaction. Retry the same operator and payload. Reject duplicates and mismatches. Printed copies have no stock effect. | `materialBills.test.ts`, `material-bills.spec.ts` |
| INV-005 · Protect a lot | Persist the selected receipt quantities when production begins or a report holds stock. Reject changes against stale inventory, expired usage and disposal above the selected balance. | `materialLots.test.ts`, `inventory.spec.ts` |
| INV-006 · Trace through sale | Read the saved recipe and material movements, batch locations, reservations and settled quantities. Refresh preserves history and omits customer and payment details. No second consumption. | `materialTrace.test.ts`, `recipe-catalog.spec.ts`, `material-ledger.spec.ts` |

Run from the repository root.

```sh
pnpm exec vitest run modules/materials shared/material server/materialBook server/store/material server/store/inventory web/materials web/recipes/materials
pnpm build
pnpm exec playwright test tests/material-catalog.spec.ts tests/material-bills.spec.ts tests/material-ledger.spec.ts tests/recipe-catalog.spec.ts tests/materials.spec.ts tests/inventory.spec.ts
```
