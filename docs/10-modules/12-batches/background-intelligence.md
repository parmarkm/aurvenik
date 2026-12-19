# ADV-003 · Review background production and stock checks

**Outcome** — Owner, Executive Chef and Bakery can identify the next production or supply issue with the counter running and the browser closed between visits.

## During a shift

1. Start Aurvenik as usual. Leave the counter server running. The first check runs automatically. Later checks start one minute after the previous one finishes. Multiple staff members share the result.
2. Open **Workspaces → Dashboard → Background intelligence**. An urgent count may already appear in the workspace menu. A local **Dashboard prompt** accepts “Show background intelligence” or “Show shift priorities”. With AI enabled, the same prompts work through **Ask AI**. Neither prompt sends operating data to a model.
3. Check the time of the last report and the next check. A warning or **Previous report** means the figures need verification. **Refresh** reconnects to the latest server result. A failed background check retries automatically.
4. **Review production** opens today's live calculation for the selected product. Check a transfer before a new mix, or check how many café servings supplies will cover. Use [Forecast accuracy](forecast-learning.md) to see the reason for any correction. For a second opinion, choose **Ask AI to prioritise** inside the product review.
5. **Review stock** opens the material in [Stock alerts](../08-inventory/stock-alerts.md). Check expiry, overdue deliveries and planned use before raising an indent. Review actions create no reservations, purchases or production. A resolved issue leaves the next report automatically.

The card shows one leading check per affected item, with urgent checks first. Material counts cover items with use, supply history, configuration or recipe links. The full catalog and other risks remain available under Inventory management. The cashier's sales screen stays clear.

## Example from a practice counter

Eight days of increasing cappuccino sales produced seven saved forecasts with comparable outcomes. The latest base estimate was 18 cups. An adjustment tested on the most recent three eligible days reduced the test error from 7 to 4.33 cups per day, so the counter suggested **21 cups**. With no usable stock, the sample recipe was short 378 g of coffee beans and 2,520 g of milk. Opening the recommendation left the stock and current POS order untouched.

[Dashboard](../../05-ux-design/counter/background-intelligence.png) · [Phone](../../05-ux-design/counter/background-intelligence-mobile.png) · [Forecast comparison](../../05-ux-design/counter/forecast-learning.png)

## Check on an isolated counter

Start with `pnpm dev:demo`. Set a reorder level above the quantity available for Wheat flour. Close the browser for a little over a minute, leaving the server running. Reopen the Dashboard and follow the flour alert. Receive enough flour to cover the level and any recorded needs. Wait for the next completed check. Verify the inventory movement shows only the confirmed receipt. Old lot expiry or an overdue delivery can still justify a separate warning.

Run `pnpm exec vitest run server/intelligence server/store/intelligence.test.ts shared/intelligence` and, after building, `pnpm exec playwright test tests/intelligence.spec.ts tests/forecast-learning.spec.ts`. See the [architecture decision](../../17-decisions/009-background-intelligence.md) for failure handling, data boundaries and timing.
