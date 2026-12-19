# BAT-001 · Plan a batch for today

**Current workflow** — Use [Production advice](production-advice.md) for a suggested quantity or open the planner directly. Since v0.1.56, new bakery plans require [whole recipes](../06-recipes/recipe-quantities.md). The exercise below records the original planning workflow.

**v0.1.13 · Practice data, one operator.** Review and save the same dated packet plan from the screen or the default AI model. Keep the ingredient list available even if the recipe changes later.

## First exercise

Use the sample Sourdough Loaf. An upgrade leaves an existing bread recipe untouched. To use another item, add an active menu item and [save a recipe](../06-recipes/counter-recipes.md) first.

| Method | Start |
| --- | --- |
| Screen | **Batches → Plan batch**. Select Sourdough Loaf, enter 10 packets and 7 days. |
| Prompt | Choose **Ask AI** or **Batches → Batch AI**. Enter “Generate a new batch of 10 bread packets, mfg today, exp +7 days, generate barcode and ingredients details”. |

Both methods open the same editable form. Choose **Review plan**. If today is 29 December 2026 in India, the projected expiry is 5 January 2027. Check the recipe version and weights. Use **Back** to correct a field, **Close** to abandon the review or **Save plan** to record it. Reopen the plan after restarting the counter.

## What the plan records

- Enter 1–999 whole packets in complete multiples of the [recipe yield](../06-recipes/recipe-quantities.md) and an interval of 1–365 calendar days. These are input limits. The business must independently validate shelf life. Manufacture is planned for the current counter day in Asia/Kolkata.
- The assistant proposes one item, a quantity and a number of days. Aurvenik checks the prompt, resolves the item and supplies the date and versions. Ask for one active item by full name if the short name is ambiguous.
- The local batch store checks the day and menu and recipe revisions again, then assigns a plan number and saves an immutable copy of the name and ingredients. New plans require a yield and show ingredient totals for the planned mixes. A pre-existing plan without a yield still shows weights for one recipe.
- Approval uses one operation ID. If the reply is lost, reopen **Batches** in the same tab and choose **Retry save**. Check the saved list before creating a new plan after closing that tab.
- A plan cannot record production, consume stock, approve shelf life or issue a retail label. Ingredient names and suggested dates are for practice only. Never use the samples as food safety or allergen advice.

## Evidence

Run `pnpm test` and `pnpm test:e2e`. Check [store retries and midnight](../../../tests/batch-store.test.ts), [prompt mismatches](../../../tests/batch-intent.test.ts), [API boundaries](../../../tests/batches-api.test.ts) and [manual, AI and disconnected browser flows](../../../tests/batches.spec.ts). After saving, change a recipe and confirm that the old plan still shows the original ingredients.

## BAT-002 · Find and print a saved plan

**v0.1.14.** The saved plan number determines its internal Code 39 barcode. Plan #0001 has code `P000001`. A code identifies a plan within one demo database. Once actual output is confirmed, the same code identifies the [finished batch](production-lifecycle.md). Each packet in that batch may use the same code.

- **Screen** — Choose a saved row in **Batches**. Alternatively, focus **Search plans** and scan the full code followed by Enter. To simulate a scanner, type `P000001` and press Enter. An unknown code cannot open another plan.
- **Prompt** — In **Ask AI** or **Batch AI**, type “Print batch plan #0001” or “Show plan P000001”. The application takes the exact number from the request and displays the stored snapshot. Ask AI uses the model to route the request. Batch AI recognizes this exact lookup locally.
- **Paper** — Verify quantities, dates and ingredients. Click **Print plan** yourself, then choose the printer and paper in the system dialog. The layout targets 80 mm paper or a wider sheet. If delivery is uncertain, inspect the printer before reprinting. Reprints reuse the same number and barcode and never trigger production or another save.
- **Device trial** — Enable Code 39 on the scanner with an Enter suffix. Scan the printed code with no extra prefix, checksum or start and stop characters. Confirm the same plan opens under Batches. At the register, choose the product manually or scan a received batch code. A [menu barcode](../14-barcodes/counter-scanning.md) is optional.

[Barcode and ID tests](../../../tests/plan-code.test.ts) and [browser checks](../../../tests/batches.spec.ts) cover both paths. The business must validate physical readability and delivery with its scanner and printer before relying on paper tickets.
