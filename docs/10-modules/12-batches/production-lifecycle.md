# Production and batch labels · v0.1.48

The chef can report progress, confirm the quantity and expiry of the finished batch, and give staff a reusable label. Start with [a saved plan](planning.md) for 10 Sourdough Loaves. Use the actual plan number and a future ready time in India.

| Action | Screen under Batches | Prompt under Ask AI or Batch AI |
| --- | --- | --- |
| Start production | Open the plan, review units, stage, ingredients and packaging, set the expected ready time and select **Start production**. | “Start batch #1, ready 2026-12-14 18:00 IST” |
| Report a stage | Choose **Production stage** and select **Update production**. | “Set batch #1 stage to proofing” |
| Change the estimate | Change **Expected ready time (IST)** and select **Update ready time**. | “Update batch #1, ready 2026-12-14 18:30 IST” |
| Record output | Review actual units, shelf life or expiry, then choose **Confirm output**. For production already completed without a recorded start, choose **Record output**. | “Record 8 units completed for batch #1, expiry +3 days” or “Record 8 units completed for batch #1, expiry 2026-12-17” |
| Inspect the label | Open the finished batch, check the label, and select **Print batch label**. | “Print batch label #1” |
| Request another copy | Check the paper and select **Reprint batch label**. | “Reprint batch label #1” |

These exact prompts work locally when AI is enabled. Each opens the same editable form or label preview. Manual entry remains available with AI turned off. The operator must confirm each write and open the print dialog.

## BAT-003 · Record production

- A chef or admin sets the stage. Use **In progress**, **Preparation**, **Proofing**, **Baking**, **Cooling** or **Packing** as appropriate for the item. The current stage appears in Batches and the dashboard. Changes to the stage alone can keep an overdue estimate. A replacement estimate must be in the future.
- Starting production deducts the whole recipes started. For [new plans](../06-recipes/recipe-quantities.md), confirming output directly consumes the full planned mix. To use fewer mixes, start the smaller run first. Production updates and confirmed output after a start never deduct materials again. Actual output can differ from the planned and started units.
- Confirm 1–999 whole units. The server sets the manufacture date on confirmation in Asia/Kolkata. The planned shelf life is a suggestion. Choose 0–365 calendar days or set the expiry date directly. Zero means sell through today. These are practice input limits. The business needs to validate safe product-specific limits.
- Confirming 8 units on 14 December with +3 days adds 8 to bakery stock through 17 December. An outlet must still receive dispatched units before sale. After that date, expired units remain physically accounted for at either location and are blocked from sale.
- A changed production revision or manufacture day requires a fresh review. Repeating the same confirmation with the same user and values returns the saved result even after midnight. A conflicting confirmation fails. Older clients omitting the date review retain the planned shelf life on the actual production day.

## BAT-004 · Print a finished batch label

The saved output and its single label job share a transaction. The batch number supplies a stable internal Code 39 identifier, for example `P000001`. Before output, the plan ticket shows projections. After output, the label shows the actual name, quantity, dates and original recipe ingredients. Weights describe the recorded material deduction when a yield and stock usage exist. Otherwise they describe one recipe. **Original production plan** stays on screen for comparison.

Any signed-in staff role can request this label. Each request stores the staff member, time and operation ID. An interrupted request can be retried with the same ID. A stale attempt count requires refreshing Batches. Each deliberate reprint reuses the job. Older completed batches acquire a job on the first print request. Supplier lots retain their separate lot ticket.

The browser opens the installed system printer dialog. Delivery stays unconfirmed because the browser cannot verify paper delivery. Check the printer before requesting another copy. A retry never repeats production. The practice label requires physical printer, scanner and food-label checks before real use.

## Evidence

Run `pnpm test` and `pnpm test:e2e`. Check [store concurrency and expiry](../../../server/store/productionLifecycle.test.ts), [prompt routing and permissions](../../../shared/productionPrompt.test.ts) and [manual and prompt paths](../../../tests/production-lifecycle.spec.ts). The browser test uses a disconnected model and a simulated printer. Verify real LAN inference and physical delivery separately.
