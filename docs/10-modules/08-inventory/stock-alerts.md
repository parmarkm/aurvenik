# INV-009 · Stock alerts and purchase timing

**Outcome** — The bakery can see which ingredient or packaging item may run short, why, and what to request for the next delivery.

Open **Workspaces → Inventory management → Stock alerts** as Owner, Executive Chef or Bakery. The dashboard links to the same list. Barista, Café and receiving staff continue to receive finished products. No ingredient alert interrupts a sale.

[Alerts list](../../05-ux-design/counter/stock-alerts.png) · [Coffee beans](../../05-ux-design/counter/stock-forecast.png) · [Phone](../../05-ux-design/counter/stock-forecast-mobile.png)

## At the start of a shift

1. Choose **Order due**. Expand a material to compare available stock, the first date demand may exceed supply, and the last day to order. Check the seven-day chart for gaps before a delivery. It shows the current plan before any new request.
2. For **Follow up**, check open indents and outstanding orders. Confirm or expedite deliveries with the supplier. A late purchase can still leave a shortage.
3. Check **Waste & expiry** before buying. Use eligible lots with the earliest expiry first. Verify dates on undated stock and review expired quantities through the existing inventory controls.
4. Compare supplier totals, credit and timing. **Price movement** opens the original purchase history. Confirm terms, pack sizes, minimum order, transport costs and the supplier’s available credit.
5. Choose **Draft indent** for one item. For multiple items use **Draft all due** or **Draft by delivery date**. Each indent has a single requested date and at most 100 lines. Check other staff’s open requests before confirming. An indent records a request. Follow the [purchasing workflow](../09-purchasing/material-purchases.md) to raise a PO and receive a delivery.

### Worked example

Five cappuccinos use 90 g of coffee beans daily. On 18 December, after today’s sales, 180 g remain. At that rate the last beans will be used on 20 December and the first unmet demand is on 21 December. With a one-day buffer and two days for delivery, order on 18 December for arrival on 20 December. Seven days of demand require **630 g**. The invoice estimate in the screenshot is ₹756. The supplier’s recorded limit of ₹5,000 less ₹972 outstanding leaves ₹4,028 of estimated credit.

Changing the dates, available quantity or receipt history changes the result. In a separate flour example, 100 g daily use and a five-day usable life including arrival allow four days of cover with one buffer day. The proposed purchase falls from 700 g to **400 g**.

## Set up the business

| Where | What to record |
| --- | --- |
| **Material stock → Edit material → Purchase planning** | Whole days of delivery lead time, usable life on arrival, interval between deliveries and safety buffer. The reorder level remains a separate warning. Enter actual expiry on individual bill lines. |
| **Suppliers → Edit supplier** | Lead time, credit days and limit in rupees. Zero days means payment on receipt. Missing terms stay unknown. Record bills and settlements promptly. |
| **Stock alerts → Festivals and seasons** | Owner or Executive Chef enters each occurrence with inclusive local dates. For a festival that moves, use the same name and type each year. Include the lead-up days if that is when demand changes. Review and save. Bakery can view the calendar. |
| **Recipes and batches** | Keep ingredients, packaging, yields, planned quantities and actual output up to date. Sales without recorded material consumption cannot establish reliable material equivalents. |

The list covers active recipe links, stock movements, sales, planned batches, outstanding requests and orders, custom materials and items with planning settings. Untouched starter entries stay quiet. **Check opening stock** means no starting balance is known. When usage is sparse, confirm the estimate with the chef. With no demand history, a configured minimum can suggest a top-up only if shelf life is unknown and there is no recent waste. A known batch requirement can trigger an alert before the first sale.

## How the estimates work

| Signal | Rule |
| --- | --- |
| Daily use and selling trend | Compare the latest seven calendar days including today with up to 21 preceding days. New items use the available days. After 14 days use a 70/30 recent-to-earlier blend. When both use and sales equivalents are positive, weight use 70% and sales 30%. A batch sale uses the share of material actually consumed for the output sold. Never add that sale to production usage. |
| Production | Subtract today’s posted usage from today’s estimate, then take the larger of remaining daily demand and unstarted batch needs for each date. Average demand, planned quantities and safety settings can be reviewed independently. |
| Seasons and festivals | Compare an earlier matching period to its preceding 28 days. Require at least 14 usable baseline days and four active days. Sparse evidence stays neutral. Prior stockouts prevent a downward adjustment. The effect is bounded between −30% and +50%. A supported festival takes priority over a season, then the calendar month. Effects never multiply together. |
| Prices and stockouts | A price spike is a daily invoice rate before tax at least 15% above the median of the preceding 2–12 purchase days. Rates are per kg or packaging unit. A past stockout is a physical ledger balance depleted at day end. Same-day refills, temporary holds, lost demand and expiry alone cannot establish an historical day-end depletion. |
| Availability | Use unheld, unexpired stock first by expiry. A dated lot is usable through its recorded expiry day. Count only the remaining portion of each open PO on its requested arrival day. Overdue or undated POs and unconverted indents reduce suggested purchases without being treated as confirmed supply. A delivery beyond the proposed coverage window cannot erase an earlier gap. |
| Timing | Plan at least 30 days ahead in IST, extending for longer lead times. Start with the material setting, then an available priced supplier’s lead time, then two days. Default to a one-day buffer and seven days between deliveries. Back up from the shortage date by the buffer and lead time. Flag missed deadlines. |
| Waste and shelf life | Shorten cover by the share of approved material disposal in use plus disposal over 28 days, capped at a 50% reduction before rounding down to whole days, with at least one day. Cap cover plus buffer by the configured usable life or the lower median from up to five recent dated receipts. Undated stock requires a manual expiry check. |
| Supplier choice | Compare active registered suppliers using an open valid quote or latest invoice, including tax. Prefer feasible delivery, then lower estimated cost, then sufficient credit on ties. Subtract unpaid balances and unbilled PO commitments from each recorded limit. Check combined purchases separately, since each material’s estimate uses the same available line. |

## Prompts, access and safe repetition

Try “What should I order today?”, “When will Coffee beans run out?”, “Show expiring materials”, “Show expensive materials”, “Show suppliers with credit”, “Open festival calendar” or “Draft indent from forecast”. These local requests use the same inventory permissions, screens and review controls. No model calculates stock, sends a message or commits an order.

The inventory book and dashboard recalculate from the local ledger on read. While open, the stock list, alerts and dashboard use change notifications and a 30-second refresh. There is no unattended notification service. Missing connectivity hides stale purchasing suggestions after a failed refresh. Material settings, supplier changes and calendar edits use the existing staff audit path. Calendar retries reuse the original operation ID and competing calendar changes require review.

**Verification** — Run `pnpm exec vitest run shared/planning server/store/planning server/planningCalendar.test.ts web/materials/alerts` and, after `pnpm build`, `pnpm exec playwright test tests/stock-alerts.spec.ts`. Repeat the forecast with the same snapshot, verify the 400 g capped request, and check that a confirmed indent changes the suggestion to follow-up without changing physical stock.
