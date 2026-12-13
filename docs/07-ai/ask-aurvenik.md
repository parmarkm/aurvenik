# ASK-001 · Use one prompt from any screen

**v0.1.12 · Counter demo**. An operator can ask a question or start a review from **Ask AI** without finding the module first.

| Starting state | Screen path | Example in Ask AI | Stop |
| --- | --- | --- | --- |
| One cappuccino, takeaway | Add Sourdough Loaf | Add one sourdough loaf | The proposed total is ₹180. Apply to see the same unpaid order. |
| One unpaid order | Held orders → enter a label | Hold this order as Table 4 | Confirm the named hold before the basket is put aside. |
| Sample menu | Menu items → Cappuccino | Set Cappuccino to ₹130.25 | Review the editable price. Cancelling keeps ₹120. |
| Sample cake recipe | Recipes → Pineapple Cake → Edit Egg | Change Egg in Pineapple Cake from 250g to 300g | Check both weights before confirming a new revision. |
| Saved Table 4 | Held orders → chef hat | Print kitchen ticket for Table 4 | Inspect the saved items, then choose Print ticket. |
| Sample bread recipe | Batches → Plan batch | Plan 10 bread packets, mfg today, exp +7 days | Check dates and recipe, then save the plan. |
| Sales today | Sales → Products or Receipts | Show today’s sales by product / Show the latest receipt | Read the local figures or receipt. Printing requires another click. |
| One completed sale today | Sales → receipt → View invoice | Show the latest invoice | Review the same A4 invoice. Choose Print invoice to print. |
| Business settings | Settings → Branding | Use the Nu’Ark preset | Review the [branding draft](../09-core/configuration/branding.md). Select a different logo manually or ask “Set print font to DM Sans” before saving. |

## ASK-002 · Start with an example

**v0.1.19.** When AI is enabled, the action examples in **Ask AI** put text into an editable field. Try **Plan a batch**, replace ten packets with six and change the expiry interval. Nothing goes to the model until you press Enter or select the arrow. Shift+Enter adds a line. The quick lookup buttons send their read requests immediately.

The [browser checks](../../tests/assistant-examples.spec.ts) verify every example leaves the basket alone and a revised mobile request sends exactly the final text. The [workflow checks](02-providers/workflow-checks.md) offer an isolated way to exercise a newly configured model.

## Boundaries

- The browser sends one prompt of up to 500 characters to the local assistant endpoint. The model can return a single permitted operation. The server rejects extra fields, unknown operations and obvious conflicting instructions. A model can still misunderstand. Try one action at a time.
- A report uses one classification followed by a local read. An order, menu, hold, recipe or batch edit uses a second model call in the destination module to prepare the suggestion. A branding draft uses the literal preset, font, layout or colour from the original request after classification. Logo files stay local. Opening the module directly skips classification. Both routes use the same original text and normal business checks. The model supplies no executable queries or prices for checkout.
- A destination receives the request once when its editor is available. Closing Ask AI while waiting prevents late navigation. Declining to discard unsaved settings keeps them intact. Changing the current order invalidates an outdated preview.
- No route confirms a change, collects payment or starts printing. A retry before approval may generate another suggestion. After approval the owning workflow handles retry and operation IDs. Disabled or unreachable AI leaves manual controls available.

Run `pnpm test` and `pnpm test:e2e`. The [classifier checks](../../tests/assistant-routing.test.ts) and [browser examples](../../tests/routing.spec.ts) use simulated responses. Repeat on the owner's saved default API to judge recognition and response time.
