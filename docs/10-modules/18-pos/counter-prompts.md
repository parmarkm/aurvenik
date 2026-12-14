# POS-011 · Review an existing counter action by prompt

**Outcome** — A cashier or administrator can identify an exact bakery batch or open a counter review without a model selecting the batch, changing the basket or taking payment.

| Point of sale control | Ask AI request | What the cashier sees |
| --- | --- | --- |
| Search menu, scan P000002 and press Enter | Add barcode P000002 | One additional item from the specified batch, with a proposed total. Choose **Apply to order** to reserve it. |
| Current order or View order | Show current order | A read-only summary with the current service and total. |
| Clear | Clear current order | The same confirmation to remove items. Cancelling keeps reservations. |
| Held orders | Show held orders | The saved baskets. Select one to review it. |
| Put back after resuming a saved order | Put back resumed order | The original label and a warning that unsaved changes will be lost. Choose **Return original** to put it back. |
| Charge | Review cash checkout | A summary with **Charge**. This checks prices and, for a held order, acquires the payment claim. A separate **Confirm cash** records the sale. |

**Scope and repetition** — These exact phrases are recognized locally when AI is enabled. Counter permissions still apply. A scan from a keyboard or reader adds one directly. A prompt prepares a proposal for one unit. The scanner and prompt resolve the same active product and validate the same limits. The existing reservation command carries the exact batch number and a retry ID. An empty or expired batch cannot silently use a different batch. A changed cart invalidates an outstanding proposal. Reopening a review creates no sale.

**Evidence and stop** — Run the [shortcut tests](../../../shared/counterPrompt.test.ts) and [browser trial](../../../tests/counter-prompts.spec.ts). With two one-unit batches, reserve the later batch explicitly, retry the scan after it runs out, then clear the order. Verify the other batch was untouched. For a held order, verify an edited cart can return to the original basket. For a cash sale, verify zero sales until manual confirmation and one afterwards. Printer and scanner hardware are separate trials.
