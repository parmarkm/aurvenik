# Production advice · v0.1.57

**Outcome** — The chef can decide how much to bake today, check whether the café and bakery have enough materials and open a draft for one product. This uses the current [recipe and stock rules](../06-recipes/recipe-quantities.md).

## Review the shift

1. Sign in as Owner, Executive Chef or Bakery and open **Workspaces → Batches → Production advice**. Outlet staff continue to receive finished products. The counter opens on POS for sales staff.
2. Choose an item. Check **Forecast**, **Sold today**, **Still needed** and **Can bake** or **Can serve**. Expand **How the estimate was calculated** to see sales history and the stock already counted. If history is sparse, enter the chef’s full-day sales target and choose **Recalculate**. Changing the product or choosing **Use forecast** clears the target.
3. Check pending plans, transfers, surplus and shortages. Expand **Materials** for the required quantities, other projected use and last invoice prices. A missing price leaves the total incomplete. The amounts exclude tax, labour and overhead. Check actual stock before a commitment.
4. Choose **Ask AI to prioritise** to rank the checks for this product using the configured model. All checks remain accessible. The figures and manual workflow still work with AI disabled or unavailable.
5. For a bakery product, choose **Draft batch** to open the normal planner at the quantity current materials allow. Review the number of complete recipes and supply the shelf life. Choose **Review plan** and **Save plan**. If the figures changed, close the draft and review current advice. A saved plan changes the next estimate. The first production start or direct output posts usage.
6. For a café product, use the serving estimate to prepare the counter. Checkout deducts what was sold. A café forecast never creates bakery stock.

## Try a croissant order

Use a practice database. The screenshots use 14 completed days with 12 paid croissants each day. This gives a forecast of 12. You can run the same target check with no history.

- Save a Butter Croissant recipe yielding 6 with 300 g Wheat flour and 100 g Butter. This simplified example tests arithmetic only.
- With no other demand or finished stock, enter a bill for 600 g flour at ₹36 and 200 g butter at ₹100, before tax.
- Set today’s target to **14**. Fourteen remaining pieces require three whole mixes. The full 18 would cost ₹204 and leave four extra pieces. The counter has enough for two mixes, so it offers a **12-piece draft costing ₹136**. It flags 300 g flour and 100 g butter short for the third mix.
- Close the draft without saving. Material balances remain 600 g and 200 g. If you save it, those quantities count toward planned use in the next forecast. Production still requires confirmation.

[Desktop example](../../05-ux-design/counter/production-advice.png) · [Phone example](../../05-ux-design/counter/production-advice-mobile.png)

## Use a prompt

With AI enabled, open **Ask AI** or **Batch AI**. Each request below opens a local read. The additional prioritisation call happens only when you select it.

| Prompt | Check |
| --- | --- |
| What should I bake today? | Review products needing attention. |
| Show production advice for Butter Croissant with a sales target of 14 | Compare the original forecast with the temporary target. |
| How many Sourdough Loaf should I make today? | Check free bakery stock and incoming units before making more. |
| Check production for Cappuccino with a sales target of 4 | With the one-cup sample and no cups sold, budget 72 g coffee beans and 480 g milk. |

The target includes today’s paid sales and covered orders. It is a temporary estimate. It creates no customer promise, reservation, purchase or production order. **Can make** quantities only cover the projected need. They do not measure maximum oven capacity or guarantee a ready time.

See [how Aurvenik calculates, limits and verifies advice](../../07-ai/05-intelligence/production-advice.md).
