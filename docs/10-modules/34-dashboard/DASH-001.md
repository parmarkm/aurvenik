# DASH-001 · Live shift visibility

**Outcome** — A cashier sees the same sellable outlet quantity as checkout while the chef can see what is still in production or in the bakery.

**Contract** — Workspaces → Dashboard and “Show stock in transit” use the same filtered view. Search by product or batch. Read active batches and trading-day activity in one transaction using the existing stock, expiry, holds, sales and night close calculations. The date of expiry follows the calendar in India, independent of the sales cutoff. Only the counter and admin see sales totals when accounts are enabled.

**Scope** — The dashboard package owns filters and response types. The Fastify adapter sends refresh events without stock or sales details. The browser reloads the authorized view after a change and every 30 seconds. A failed refresh marks old results stale. POS remains the default. All writes stay in their original modules.

**Repetition** — Read and reconnect as often as needed. Never reserve a unit, confirm a transfer or create a sale on refresh.

**Evidence and stop** — Run the dashboard module and store tests, then Playwright dashboard.spec.ts on a fresh build. Dispatch seven of ten from a second terminal, see seven in transit, then receive them. Observe three in the bakery and seven at the outlet. Return to the open counter order on mobile. Historical reporting and demand forecasting are separate work.
