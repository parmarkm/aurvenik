# Nu’Ark practice shift and architecture review · v0.1.40

> **Historical findings from 15 December.** See the [v0.1.50 trial](operational-foundation.md) for current coverage. [Recounts](../10-modules/32-shifts/late-sales.md) and [stock shortage controls](../10-modules/32-shifts/stock-shortages.md) address the two risks described below.

**15 December 2026 · Development demo.** The normal cash shift balances across three accounts. Keep the current business records authoritative. A cashier can still promise a missing item, and the owner can sign a close that omits a sale. Resolve the exceptions below before using Aurvenik to control real stock or cash.

This review checks the [questionnaire](../00-index/nuark-questionnaire.md), [follow-up decisions](../00-index/nuark-operational-decisions.md), [practice shift](../00-index/nuark-practice-shift.md) and [architecture](../TECHNOLOGY-ARCHITECTURE.md). Earlier descriptions of planned features are requirements. The evidence here distinguishes the working slice from the remaining work.

**Follow-up** — [Late-sale reconciliation](../10-modules/32-shifts/late-sales.md) in v0.1.41 addresses priority 1. [Stock shortage review](../10-modules/32-shifts/stock-shortages.md) in v0.1.42 addresses priority 2. [Barcodes and stock rules](../10-modules/14-barcodes/stock-rules.md) in v0.1.43 address priority 3. [Expired transfer handling](../10-modules/12-batches/expired-transfers.md) in v0.1.44 addresses priority 4. [Dated trading cutoffs](../10-modules/32-shifts/trading-cutoff.md) in v0.1.45 address priority 5. The owner also revised priority 3. A [product barcode is optional](../17-decisions/002-finished-stock.md) and received stock is still required for stocked products. The observations below describe the v0.1.40 baseline.

## What the team could do

The [automated day](../../tests/practice-day.spec.ts) uses a new PGlite database, one app and three Chromium sessions. The [owner and chef](../../tests/practice-day/setup.ts) set up accounts, a menu item, recipe, yield, packaging, deliveries and the close through the app. The [handoff](../../tests/practice-day/handoff.ts) mixes manual entry with approved prompt drafts. Times, “Practice Loaf”, recipe, quantities, prices, shelf life and signer are test choices. No business records or real credentials are used.

| Check | Observed result |
| --- | --- |
| Owner sets up the trial | Separate owner, baker and barista accounts. The owner sets a 02:00 IST cutoff and selects the owner as the required second signer. |
| 08:00, chef starts 10 loaves | From 750 g flour, 500 g water and 12 bags the run uses 500 g, 300 g and 10 bags once. The ledger shows 250 g, 200 g and 2 bags available. No finished goods yet. |
| 09:30, chef records output and dispatch | 10 produced, 7 sent upstairs. The barista cannot sell until receipt. After acceptance the counter shows 10 available, 7 at the outlet and 3 in the bakery. |
| 10:00, cashier scans the same batch five times | One cash sale of 5 × ₹60 = ₹300. The server records 5 sold, 2 at the outlet and 3 in the bakery. The test deliberately loses the first reply after each of receipt and checkout. Retrying leaves one receipt of stock and one paid order. |
| Barista reports one torn packet | Pending review, the outlet has 2 physically and 1 available. Only the owner account in this trial can approve. A sample image exercises the upload and review. |
| 22:55, cashier submits and owner signs | ₹300 expected and counted. **10 produced = 5 sold + 3 bakery + 1 outlet + 1 approved waste.** No unexplained difference in this run. |
| Database reopened, next day | The saved counts, signatures, usage and cash survive. At 01:59 the previous trading day still shows ₹300. At 02:00 the new day shows ₹0. |
| Expiry, independent of closing time | At 23:59 on the printed expiry date the remaining four are available in their respective locations. At midnight both available balances fall to zero. The physical records still show 3 and 1. |

The earlier [manual shift](../../tests/counter-shift.spec.ts), [two-cashier checks](../../tests/stock-pos.spec.ts) and [original checkout](../../tests/checkout.spec.ts) cover other paths. The ₹180 checkout retry and deliberate second sale to ₹360 are a separate demonstration. They do not explain the ₹300 in the practice day.

## Exceptions that block live use

Each example below was reproduced separately with synthetic data through the store. The normal shift does not exercise these failures. The proposed controls are acceptance checks for future work. They do not change business policy in this build.

| Priority and owner | What happened | Required result for a repeat trial |
| --- | --- | --- |
| 1 · Night close | At 01:30 IST with a 02:00 cutoff, submit ₹120 for 13 December. Add a ₹120 sale before signing. The owner can still sign ₹120 while Sales shows ₹240. A sale after signing can also leave the stored snapshot behind. | Flag the difference before signing. Preserve the original submission, require a fresh review and let the owner trace every later sale. Repeated submission or sign-off must have one effect. Decide whether to stop further sales on a closed day or use an approved correction. |
| 2 · Finished stock | Produce 10, accept 7, sell 5. Count 3 downstairs and 1 upstairs. The screen flags a shortage of 1. After signing, the next cashier can reserve **both** expected outlet units. | Keep the original count. Hold the disputed unit out of new reservations and escalate any existing promise affected. Require an owner or Executive Chef decision. A missing item must never silently become waste. |
| 3 · Menu and stock | A fresh demo lets a cashier buy a ₹60 loaf before any plan or outlet receipt. [Stock enforcement](../../server/store/stock.ts) starts when a product has a batch plan. The menu barcode field is optional. | Give stocked items an explicit stock rule and enforce a barcode before enabling sale. Test before first receipt, during transit, after receipt and at zero. Include bought-in items. Keep the original sample sale runnable with explicit demo data. |
| 4 · Transfers | Dispatch 7, then let the batch expire before outlet receipt. [Receipt](../../server/store/batches.ts) is blocked. All 7 remain in transit. Waste can only be recorded against bakery or outlet stock. | Record the physical arrival or return into a non-sellable location once. Keep a link to the dispatch, photo, quantity and admin decision. Never raise sellable stock. |
| 5 · Trading day | With the same 01:30 sales, moving the cutoff to midnight moves the live ₹240 to 14 December while the signed 13 December close still includes ₹120. | Apply a dated change to future trading windows. Reopening a saved day and running its report must use the same original boundary. Each sale belongs to exactly one trading day. |

**First task to take forward** — [Night close](../../server/store/closing.ts) should compare the submitted day's cash and sale count with committed sales in the original trading window when the second signer reviews it. Test a sale from another terminal between review and signature, both through the screen and “Sign night close”. Preserve the first submission and provide a way to recount and resubmit. A retry of a completed signature must return the original result. Keep this change separate from payment integration, cutoff policy and automatic stock corrections.

## What changed during this audit

- [POS-012](../10-modules/18-pos/counter-prompts.md#pos-012--keep-an-earlier-pick-when-the-cart-changes) protects the actual batch. Previously a cashier could scan a loaf, cross midnight and add a coffee. The cart silently moved the expired loaf to a fresh batch. Now the edit stops. Remove the affected item and scan a fresh one. Existing eligible picks remain reserved.
- [ASK-005 and ASK-006](../07-ai/operation-coverage.md#v0140--prompt-safety-checks) keep recognizable PIN and passcode requests away from inference and reject conflicting sales answers. A simulated model returning a daily total for “Give me the product by sales for today” can no longer pass that total off as an item breakdown. Requests such as “Show sales for 14 Dec” or “Sales in last 24 hours?” stop before today's data is read.

## Remaining functional dependencies

| Area | Available in this build | Still required |
| --- | --- | --- |
| Staff and POS | Up to three active accounts. Cashier opens on POS, chef on Batches. Other pages are in Workspaces. Role checks, held orders, cash, dine-in and takeaway, branded receipts and daily product totals. | Recover abandoned reservations under accountable staff control. Test interrupted service and real shift handoff. |
| Production and supplies | Recipe changes, yield, packaging, receipts, review of shortages and material variances, chef-entered ready time, actual output and a live dashboard. | Agree packaging conversions and exceptions. Plan split runs, dough, proofing, ovens and workload. Link delays to promised pickups and barista follow-up. |
| Transfers and expiry | Batch quantities, replenishment requests, manual entry, batch codes, earliest eligible expiry by default and one unit reserved per scan. Separate dispatch and acceptance. | Individual identifiers during transfer, matching each receipt to a dispatch, timed expiry and labels verified against actual output. The current plan slip can show projected dates. |
| Payments and orders | Immediate cash and a second signature on location counts and cash. | UPI, card, split payments, configurable advance and balance timing, full or partial refund approval and return, settlement reconciliation. Delivery, wholesale, pre-orders, custom promises and channel integrations remain open. |
| Customers and AI planning | Sales, batch history, material movements and live stock provide some inputs. | Capture customer permissions, occasions, order channels, missed demand, lead times, promotions and availability history. Add seasonal and event data, evaluate forecasts against actual demand, then review production recommendations and consent-based campaigns. No continuous forecast, RAG service or Instagram or WhatsApp delivery runs today. |

## Architecture and AI review

| Original commitment | Evidence and remaining risk |
| --- | --- |
| One shared instance | React and TypeScript use Fastify, Zod, Drizzle and embedded PostgreSQL through PGlite. The dashboard refreshes across sessions. All terminals must reach one server. The test used one host. Remote access, disconnection recovery and restoration from an independent backup need trials. |
| Small, independent operations | [Registered shortcuts](../../shared/operations.ts) use [shared permissions and review rules](../../modules/operations/index.ts). The [model classifier](../../server/assistant/index.ts) maintains a separate operation list. Several writers update the same batch snapshot. Give each operation one owner and test the permission and confirmation contract across both entry paths before expanding it. |
| Repeatable commands and accountability | [Checkout](../../server/store/index.ts) saves the paid receipt and stock deduction together. Replaying a dispatch avoids a duplicate movement but returns the current plan, which may include subsequent receipts. Actor and event-time coverage is uneven across sales, output and transfers. Capture the original result, actor, timestamp and linked identifiers before using this history for audit or forecasting. |
| Screen and AI equivalence | With AI enabled, the [prompt library](../../shared/promptExamples.ts) filters examples by role. Exact shortcuts work during inference loss. Other supported wording depends on a configured model. The app resolves records, calculates figures and checks permission. The model has no SQL execution path. Cash, evidence, credentials and signatures require the operator. Full free-form coverage is unverified. |
| Model and data boundaries | The [API transport](../../server/assistant/transport.ts) supports local or private addresses and the server-selected default. Public provider routing needs a separate data-sharing decision. Phrase checks cannot identify every secret or date. Never enter credentials in prompts. |
| Two years of data | [Stock](../../server/store/stock.ts), [dashboard](../../server/store/dashboard.ts) and [material balances](../../server/store/inventory.ts) currently read broad histories. Measure representative two-year data with three concurrent users. Preserve immutable events and compare indexed summaries to source totals before adding background forecasting. |
| Devices and printing | Keyboard-style scans, a file upload and browser print previews are testable. Verify a real scanner, phone or USB camera, system printers, paper sizing, barcode readability and reprint recovery. Durable print delivery and physical device behavior remain unverified. |

## Repeat the checks

Use Node 24, pnpm 11.25.0 and Chromium. From the repository root with the test port 3407 free, run the following commands.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm exec playwright test tests/practice-day.spec.ts tests/counter-shift.spec.ts tests/stock-pos.spec.ts tests/checkout.spec.ts --workers=2
pnpm exec vitest run server/store/stock.test.ts server/store/stockAllocation.test.ts tests/assistant-routing.test.ts server/directory.test.ts --maxWorkers=2
```

The trial uses a simulated server clock and local prompt handling with an unavailable model. Sales classifier regression tests use simulated responses. The next on-site trial needs the configured LAN model, real staff devices and a separate practice database. Ask for today's total and its product breakdown, compare both with the screen, then disconnect inference and finish a manual order. Keep the [rollout gates](../00-index/working-agreement.md) in effect. See [verification for this build](current-status.md) for full suite results.
