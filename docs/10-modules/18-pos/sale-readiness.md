# OB-02C · Review an order before collecting payment

30 December 2026 · **v0.1.108 · Practice only.** [Evidence and recovery](../../18-progress/ob02c-evidence.md) · [Owner clearance](../../18-progress/ob02cp-evidence.md). [P10 task and acceptance tests](../../16-tasks/foundation/OB-02C.md) · [Kitchen amendments](kitchen-amendments.md) · [Recipe decisions](../06-recipes/sale-clearance.md)

**What the cashier needs to know** — Can I take payment for this basket at this outlet, and if I cannot, what should I do next?

## A customer orders a drink and a sealed bottle

1. Select **Charge** or ask “Can I charge this order?” Aurvenik checks the whole order locally. Keep the items, quantities and total visible. During the check, disable payment controls. A second tap must not open a second tender.
2. The ₹99 drink has no linked recipe. Show **Payment paused** and “Fresh drink · Recipe missing. Ask the recipe team to link it, or remove the item.” Keep the bottle and the drink on the unpaid order. Show **Check again** and **Back to basket**. No money, receipt number or ingredient movement follows.
3. A production user links the measured recipe. The Owner reviews that version and its packaging in Recipes. Only the Owner may confirm clearance. Returning to the order never accepts it automatically. The cashier chooses **Check again**.
4. If the customer declines the drink, use the ordinary basket edit or the existing kitchen amendment procedure for a sent ticket. Show the revised total and review the resulting order again. Never silently remove a line, cancel a ticket or reissue a kitchen slip.
5. A successful prompt or recheck displays **Ready for payment**. Select **Charge** to check the order again and open payment choices. Starting with **Charge** goes directly to those choices when the order passes. The person confirms the actual tender. Aurvenik checks again when committing the bill. If a decision changes before money moves, close the tender review and ask for a new check. If money may have moved, keep the original payment reference and follow recovery below.

## Screen and local AI use the same operation

| Starting point | Manual path | Local request | Authority and result |
| --- | --- | --- | --- |
| Current cart | Counter → Charge → Review | “Can I charge this order?” | Counter user runs `reviewSaleReadiness` for the selected cart. Show ready, blocked or unavailable. No automatic tender. |
| Existing unpaid ticket | Held orders → Select → Resume → Check again | “Recheck the order for Table 4.” | Resolve only an authorized current selection. Ask the operator to choose or resume if necessary. A label never claims a ticket. Run the same review. |
| Blocked order after correction | Review → Check again | “Check this basket again.” | Resolve the current basket again. Replace the prior result, preserving manual edits. A late reply for a different basket cannot enable payment. |
| Direct bill or collection | Billing → Select the draft → Review changes | “Check whether I can issue this order.” | Billing checks its own access and uses its preview with the same readiness rule. Only an authorized person can confirm issue. |
| Recipe team | Recipes → Cappuccino → Sale review | “Show the sale review for Cappuccino.” | Existing production review only. A cashier gets the corrective instruction. Owner approval and withdrawal remain in the existing review dialog. |
| Interrupted payment | Return to the existing payment or saved receipt | “Can I charge this order?” | If an attempt may be outstanding, direct staff to the existing status or receipt. No new collection or silent retry. |

Use the existing counter permission for Owner, Café and Barista. Apply the stricter permission of the selected workflow at every step. A command may prepare the same review or open the correct authorized screen. Keep the final tender, correction, withdrawal and approval human. Do not add a cashier permission for viewing recipe contents or stock cost.

## What to show when the counter cannot proceed

| Observation | Operator instruction |
| --- | --- |
| Missing recipe, invalid yield, unknown material or missing packaging decision | Show the affected item and the specific problem. Ask the recipe team to correct it. The Owner must clear any revised recipe. |
| Pending, withdrawn or outdated clearance | “Owner review required for this version.” Never suggest using an older version. |
| Insufficient usable material or packaging | “Insufficient stock. Check with the stock team or adjust the quantity.” Include each affected item. Use the appropriate existing permission for stock detail. |
| Menu, claim, outlet or order changed | Discard the displayed result. Reload the authorized order and total, then review again. |
| Service unavailable or access lost | Stop payment. Retry the local check when available or sign in again. Clear private details on logout. There is no override. |

Render status in text and announce changes to assistive technology. Put focus on the first problem and return it to the initiating control on cancellation. Verify 375 px and desktop layouts, keyboard operation and both directions of switching between prompt and screen. A missing AI service must leave the complete manual workflow available. Keep amounts, prompts and ticket details on this installation.

## Recovery

A check reserves nothing. Continue to respect existing reservations and claims. If a payment response was lost, first recover the original operation and current payment status. A matching committed order returns its original receipt even after a recipe edit. If the payment is confirmed but the order cannot settle, reconcile the original reference with the Owner. Do not collect again, release the order as unpaid, automatically refund it or create a second sale. A reprint only reads the recorded receipt. A separate intentional purchase starts a new operation.
