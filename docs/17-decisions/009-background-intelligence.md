# 009 · Run local checks independently of the browser

**19 December 2026 · v0.1.59**

The counter must preserve forecasts and notice shortages even if the chef never opens Batches. A second process competing for the PGlite directory would break the single-owner architecture. The existing Fastify server starts one timer after it successfully starts listening and drains an active check on shutdown. Browser tabs and staff accounts do not create additional timers on the server.

## Lifecycle and ownership

- Run immediately and schedule the next run 60 seconds after completion. This default keeps work serial and bounds the frequency of ledger scans. If the server is asleep or stopped, there are no checks. Reconnect to the current day on restart. Never create synthetic observations for missed days.
- Use one transaction, one clock reading and the existing material book to compute production needs and stock risks. Snapshot dates use the same India calendar as production and shelf life. The unit of work is one local report plus the [daily observations](008-forecast-learning.md). Failed transactions preserve the last complete report. Refresh replaces a single row of current findings, clearing resolved risks and avoiding duplicate alerts.
- Only the timer performs this work. A production-authorised GET on `/api/intelligence` returns the latest report and scheduler status from memory. A recovered report is labelled stale until this process completes a successful check. A failed check, a backward clock, a day boundary or a report older than two intervals also makes it stale. Retry on the next scheduled check. Reconnecting a browser reads the latest result.
- Use the existing sales, recipe and supply operations for all recommendations. Only one leading finding per product or material is shown. Urgent items come first, followed by display name and stable ID. A product links by ID to a fresh calculation. A material links by code to the inventory forecast. All stock, order and purchasing actions retain their usual permissions and confirmation steps.

## Privacy and limits

The timer cannot call a provider, generate SQL from prompts, consume inventory or issue an order. Alerts are visible to production accounts in Aurvenik. No customer messages, external notifications or pricing data leave the counter. The existing model ranking is available on demand inside Production advice. The [operator guide](../10-modules/12-batches/background-intelligence.md) explains the two entry points.

The interval measures elapsed time after each completed check. A brief stockout between checks can escape observation. Each check reads local history and may contend with a sale on a large installation. Measure real shift latency before changing frequency. The service retains daily forecast evidence and the latest report. It has no continuous incident log.
