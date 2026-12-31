# Counter pre-orders · Who can promise a pickup?

31 December 2026 · **Proposed for practice.** [OB-02D permission matrix and acceptance](../../16-tasks/foundation/OB-02D.md) · [Current handoff](../../18-progress/current-status.md)

In v0.1.108 the Owner still books, cancels and fulfils through **Books → Billing → Pre-orders**. The new **Sales → Book pickup** steps below are for review. No new staff permission is enabled.

## One customer at the café

A customer wants two finished loaves tomorrow at 4 pm IST. Three at this outlet remain eligible through tomorrow. The staff member has the customer's permission to enter the required billing details. There is no need to check Nu’Ark, use a member ID or ask the kitchen to produce another batch.

1. Sign in on the mapped practice counter with an active Café or Barista account. Start **Sales → Book pickup**. Choose two of the mapped loaf and enter tomorrow’s date and 4 pm. Check the outlet and exact date, especially near midnight.
2. On the private screen, enter the consenting buyer’s name, address, state and PIN. If the buyer declines, stop. Do not enter fictional details for an actual customer. A business tax ID or nonstandard terms require the Owner.
3. **Review booking** shows two eligible units, current estimate, pickup time, outlet and advance terms. No stock moves during review. State that the price will be checked again at pickup. If only one loaf is eligible, tell the customer the full order cannot be reserved. Make no promise of future production.
4. Read back the details. Only the operator selects **Confirm booking**. Obtain the B reference. Two units become reserved, one remains free and all three are physically on hand. The reference is evidence of a reservation. No money was received.
5. If confirmation is interrupted, use **Check last booking** under the same account at the same outlet. Resolve that operation before re-entering anything. If it remains uncertain, have the Owner reconcile Billing and the reservation. Never assume a failed response means a failed booking.

## Same action from the screen or local assistant

The first three rows are proposed. The other rows preserve the existing handoffs. Substitute the actual B reference for B12. The example prompts use no buyer information.

| Operator and screen | Example prompt | Shared operation and limit |
| --- | --- | --- |
| Café or Barista · Sales → Book pickup | “Start a pickup booking for two loaves.” | Open the limited draft. Resolve a unique product or ask the operator to choose. Require the exact date, time, identity and permission on screen. |
| Same operator · Review booking | “Review this pickup booking.” | Use `reviewCounterPreorder`. Show the same availability, terms and estimate. Both routes end at the same private review. Only a human button can invoke `confirmCounterPreorder`. |
| Same operator · Check last booking | “Did my last pickup booking save?” | Use `recoverCounterPreorder` for the current operation. Show the masked result or reconcile. No search, resubmission or payment. |
| Authorized counter · Sales → Pre-order advances | “Record a ₹200 advance for pre-order 12.” | [PAY-03](../30-finance/preorder-advances.md) reviews eligible terms and the balance. A person checks the funds and confirms once. |
| Owner · Books → Billing → Pre-orders | “Show pre-orders.” Then “Fulfil pre-order 12.” | Existing Billing review. Check the customer, order, actual stock, final invoice, applied advance and balance. Owner confirms issue before authorizing handover. |
| Owner · Pre-orders → Cancel | “Cancel pre-order 12.” | Existing Billing cancellation. Owner checks the reason and confirms. A funded booking leaves money due. |
| Owner or Executive Chef · Pre-order refunds | “Approve advance refund for pre-order B12.” | [PAY-04](../30-finance/preorder-refunds.md) requires a human review of the exact receipt, amount, method and reasons. |
| Authorized counter · Sales → Pre-order refunds | “Record advance refund for pre-order B12.” | Confirm only after actual return of funds. Check the recorded result before repeating an interrupted operation. |

**Privacy and refusal.** Resolve the prompt against the active account before reading records. Never forward names, addresses, PINs, tokens or private order details to a model. Keep the existing Owner prompts intact. On a counter request to issue, reveal a buyer, cancel, override a price or bypass stock, explain who can help without opening Owner Billing. “Yes” in chat never confirms. Clear the review on an account or outlet change.

**Handoff test.** Start with the prompt, complete the private fields manually and use the review button. Repeat from a screen draft and ask for the review. Verify the same selections, figures, proof and recovery handle within one operation. Try keyboard-only use on a narrow screen, with the model unavailable and the internet disconnected. The local counter remains usable. No remote fallback.

## What the Owner checks at close

Use a separate practice example with an unchanged ₹500 bill. On day one a ₹200 cash advance creates a liability and a collection. On day two the Owner applies it once, receives the ₹300 balance and issues the ₹500 sale. Match the original booking to the advance, invoice and two close records. A booking alone contributes no sales or cash.

Repeat on a second booking and cancel instead. The Owner releases the reservation once. The ₹200 remains due until an approved refund is actually returned and recorded. Check the original collection and the later payout separately. No invoice arises from cancellation. Reconcile the existing [Night close](../32-shifts/collections.md) before any restore or retry.
