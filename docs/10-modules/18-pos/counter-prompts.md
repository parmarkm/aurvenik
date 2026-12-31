# POS-011 · Review an existing counter action by prompt

**Outcome** — A cashier or administrator can identify an exact bakery batch or open a counter review without a model selecting the batch, changing the basket or taking payment.

| Point of sale control | Ask AI request | What the cashier sees |
| --- | --- | --- |
| Search menu, scan P000002 and press Enter | Add barcode P000002 | One additional item from the specified batch, with a proposed total. Choose **Apply to order** to reserve it. |
| Current order or View order | Show current order | A read-only summary with the current service and total. |
| [Review total](../../15-roadmap/ordering-and-billing.md#ob-03a--review-the-payable-amount) | Explain this bill · Show the GST breakdown | Check menu prices, any trusted practice saving, included GST and payable before Charge. Works with the model disabled. **Back to basket** leaves the order unchanged. |
| [Member discount](../../15-roadmap/ordering-and-billing.md#ob-03c--review-a-member-discount) · OB-03C brief | Show this order’s member discount. | Review a verified member’s saving via **Member → Review discount**. Keep the private comparison manual. No payment or points. |
| [Member](../../15-roadmap/ordering-and-billing.md#ob-03b--identify-and-verify-a-member) | Find a member for this order · Verify membership for this order | Open the same empty, private form. Explain the notice and ask permission. Scan or enter the ID or verified mobile there. Compare the masked result and verify it yourself. A scan inside **Member** never adds a product. |
| Clear | Clear current order | The same confirmation to remove items. Cancelling keeps reservations. |
| Held orders | Show held orders | The saved baskets. Select one to review it. |
| Put back after resuming a saved order | Put back resumed order | The original label and a warning that unsaved changes will be lost. Choose **Return original** to put it back. |
| [Review kitchen amendment](kitchen-amendments.md) | Review kitchen amendment for Table 4 | Check the resumed item and quantity change. Confirm explicitly to update one saved instruction. |
| Charge | Review cash checkout | A summary with **Charge**. This checks prices and, for a held order, acquires the payment claim. A separate **Confirm cash** records the sale. |

**Scope and repetition** — These exact phrases use local commands. The bill breakdown also works with the model disabled. Counter permissions still apply. A scan from a keyboard or reader adds one directly. A prompt prepares a proposal for one unit. The scanner and prompt resolve the same active product and validate the same limits. The existing reservation command carries the exact batch number and a retry ID. An empty or expired batch cannot silently use a different batch. A changed cart invalidates an outstanding proposal. Reopening a review creates no sale.

**Evidence and stop** — Run the [shortcut tests](../../../shared/counterPrompt.test.ts) and [browser trial](../../../tests/counter-prompts.spec.ts). With two one-unit batches, reserve the later batch explicitly, retry the scan after it runs out, then clear the order. Verify the other batch was untouched. For a held order, verify an edited cart can return to the original basket. For a cash sale, verify zero sales until manual confirmation and one afterwards. Printer and scanner hardware are separate trials.

## POS-012 · Keep an earlier pick when the cart changes

Scan a batch or review “Add barcode P000001”. After that batch expires, add a coffee while another batch of the same loaf is fresh. The [allocator](../../../server/store/stockAllocation.ts) must reject the edit and preserve the original reservation. Display a request to remove the affected item and scan fresh stock. Clearing the cart remains possible. For a reduction, retain eligible previously reserved units. Only additional units can come from new batches.

The same reservation command can be retried without reallocating. Checkout still checks availability and expiry. Run the [allocation tests](../../../server/store/stockAllocation.test.ts) and [database checks](../../../server/store/stock.test.ts). Stop when the failed edit and checkout leave the fresh stock untouched and an explicit removal and rescan record the correct batch on the receipt.
