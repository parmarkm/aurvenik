# v0.1.6 · Product sales today

**REPORT-001** — The operator can see how much each product sold on the current India business day. Open **Sales → Products** or choose **Ask AI** and type “Give me the product by sales for today”. Use **View today’s sales directly** if the model is offline. Reads require no confirmation and leave sales unchanged.

| Example | Expected result |
| --- | --- |
| Two paid orders, each with a ₹120 cappuccino and a ₹60 loaf | ₹360 cash sales across two orders. Cappuccino ₹240 and Sourdough Loaf ₹120, each with quantity two and two receipts. |
| Tap Qty, or ask “Rank products by quantity today” | Largest quantity first. Choose Orders to rank by receipts containing each item, or Sales to rank by rupees. |
| Search for a product | Matching rows retain their original rank. The daily figures remain the totals for the entire day. |
| Rename or reprice a product | The report groups by stable product ID and uses the most recent sold name. Each line retains the actual price charged. |
| No sales yet | Empty product list. An unpaid basket and an AI preview both contribute zero. |

The [shared calculation](../../../shared/productSales.ts) runs over stored receipt lines using integer paise. Each product counts at most once per receipt. The assistant selects a read operation, never supplies figures or SQL and receives no receipts. A repeat question reads fresh sales. **Refresh** updates the Sales page. Unsupported periods and invalid model output show an error.

[Model and calculation tests](../../../server/assistant/product-sales.test.ts) · [Browser comparison](../../../tests/product-sales.spec.ts) · [Rollout gates](../../00-index/working-agreement.md). This version covers today’s local cash receipts. It does not calculate tax, profit, refunds or inventory.
