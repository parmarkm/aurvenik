# v0.1.6 · Today's sales by product

**13 December 2026 · Development demo** — [Start](../../README.md) with `pnpm dev`. **Sales → Products** and **Ask AI → Sales by product** show the same report. Rank products by money, quantity or order count. See the [report definition](../10-modules/33-reports/todays-products.md).

| Check | Observed result |
| --- | --- |
| Automated | Lint, strict TypeScript, Vite, 259 Vitest checks and 30 Chromium tests passed. |
| Counter comparison | After two ₹180 transactions, both paths returned two cappuccinos worth ₹240 and two loaves worth ₹120. The report total was ₹360. All six model calls across ordering, menu changes and reporting went to a simulated HTTP API using its default model. |
| Price and retry checks | Charge checks prices before showing cash confirmation. Changed prices interrupt slow proposals. Legacy pending cash retries keep the original request. Closing a menu prompt or opening another item ignores a late reply. |

The [owner's LAN comparison](../00-index/working-agreement.md) is still open. Continue to use isolated demo data. Next, reopen a saved receipt by prompt and require a separate action to print it.
