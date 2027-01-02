# Counter pre-orders · Who can promise a pickup?

2 January 2027 · **v0.1.115 · Practice only.** [OB-02D permission matrix and acceptance](../../16-tasks/foundation/OB-02D.md) · [Current handoff](../../18-progress/current-status.md)

Before the Owner confirms the first policy, **Books → Billing → Pre-orders** and the existing payment roles retain their previous behaviour. After activation, each action follows the saved policy, even for the Owner. Staff with access to sales reports use **Workspaces → Sales**. Other assigned staff use **Workspaces → Pre-orders**. Both routes use the [same checks](../../18-progress/ob02d-evidence.md).

Use a closed practice copy with a mapped outlet, a configured Billing policy, an approved POS menu and eligible finished stock. Run `pnpm install --frozen-lockfile` and `pnpm dev:demo` from the repository root. Open [the local counter](http://127.0.0.1:3001). Use fictional buyers. An empty counter must be configured first. The [isolated exercise](../../../tests/pickup-counter.spec.ts) builds those prerequisites itself.

## Configure the outlet

As Owner, open **Workspaces → Settings → Pre-orders** or ask “Show pre-order settings for my outlet.” Confirm the outlet shown. The grid lists the current staff roles and a separate checkbox for each action. Select **Billing address** and **Postal PIN** independently as **Required** or **Optional**.

Select the named staff who work at the outlet. Expand each role and choose its actions. An action requires an assignment and a grant. Removing a grant leaves past orders unchanged. The full Billing register and Settings stay restricted. The review shows uncovered actions and the number of open bookings. If assignments change, reopen Settings and check the names again.

**Practice example.** The Owner can change these sample selections.

| Action | Café | Barista |
| --- | --- | --- |
| Book pickup | Allow | Allow |
| Receive advance | Allow | Allow |
| Cancel booking | Allow | Deny |
| Approve advance refund | Deny | Deny |
| Record refund payout | Allow | Deny |
| Final billing | Allow | Deny |
| Authorize pickup | Allow | Allow |

Assign refund approval separately to an authorized reviewer in this example. The Barista can reserve two loaves, take an eligible advance and hand over an order after authorized billing. If the café needs the Barista to issue the final bill too, the Owner changes that one cell. No staff member needs access to the full Books workspace to perform a delegated action.

1. Start on screen or ask “Prepare a change to allow Barista final billing at this outlet.” The same private settings review shows the existing and proposed values, affected staff and any action left without coverage. Check that pickup and refunds did not change. If the outlet or role is unclear, select it before proceeding.
2. Choose the buyer fields, or ask “Make postal PIN optional for pickup bookings.” The assistant prepares the change. An address that remains required must still be supplied.
3. Review the changes, enter a reason and select **Confirm settings** personally. Reopen the settings to check the saved revision and history. Repeating confirmation after an interrupted response must show the same result. To restore earlier values, review and confirm a new revision.
4. Revoke final billing while the Barista is reviewing a bill. The old confirmation must stop. A permitted operator can reopen the existing booking. Previously confirmed receipts remain payable or applied according to their original terms.

## One customer at the café

A customer wants two finished loaves tomorrow at 4 pm IST. Three at this outlet remain eligible through tomorrow. The staff member has the customer's permission to enter the required billing details. There is no need to check Nu’Ark, use a member ID or ask the kitchen to produce another batch.

1. Sign in at the mapped practice counter with an active account granted **Book pickup**. Start **Sales → Book pickup**. Choose two loaves from the approved menu and enter tomorrow’s date and 4 pm. Check the outlet and exact date, especially near midnight.
2. Enter the buyer’s name and state with permission on the private screen. Complete required fields and leave optional ones blank if the buyer prefers. If consent or a required detail is missing, stop. Never fill a blank with invented data. Route business tax IDs or nonstandard terms to the authorized Billing workflow.
3. **Review booking** shows two eligible units, current estimate, pickup time, outlet and advance terms. No stock moves during review. State that the price will be checked again at pickup. If only one loaf is eligible, tell the customer the full order cannot be reserved. Make no promise of future production.
4. Read back the details. Only the operator selects **Confirm booking**. Obtain the B reference. Two units become reserved, one remains free and all three are physically on hand. The reference is evidence of a reservation. No money was received.
5. If confirmation is interrupted, use **Check last booking** under the same account at the same outlet. Resolve that operation before re-entering anything. If it remains uncertain, have the Owner reconcile Billing and the reservation. Never assume a failed response means a failed booking.

## Same action from the screen or local assistant

Use **Ask AI** and type one request at a time. The local parser requires no model service. Keep the existing financial reviews and use the scoped controls for delegated work. Substitute the actual B reference for B12. The example prompts use no buyer information.

| Operator and screen | Example prompt | Shared operation and limit |
| --- | --- | --- |
| Book pickup · Sales → Book pickup | “Start a pickup booking for two loaves.” | Open the limited draft. Resolve a unique product or ask the operator to choose. Require the exact date, time, identity and permission on screen. |
| Same operator · Review booking | “Review this pickup booking.” | Use `reviewCounterPreorder`. Show the same availability, terms and estimate. Both routes end at the same private review. Only a human button can invoke `confirmCounterPreorder`. |
| Same operator · Check last booking | “Did my last pickup booking save?” | Use `recoverCounterPreorder` for the current operation. Show the masked result or reconcile. No search, resubmission or payment. Use the same browser and account. |
| Receive advance · Sales → Pre-order advances | “Record a ₹200 advance for pre-order 12.” | [PAY-03](../30-finance/preorder-advances.md) reviews eligible terms and the balance. A person checks the funds and confirms once. |
| Final billing · Pre-orders → Fulfil order | “Fulfil pre-order 12.” | Check the selected booking, buyer details needed for issue, actual stock, invoice, applied advance and balance. Resolve omissions privately before taking the balance. Human confirms issue once. |
| Authorize pickup · Pre-orders → Check pickup | “Can I hand over pre-order 12?” | Check current permission, exact order, completed issue and settlement. Review the paid receipt and any existing collection. Staff [confirm the handover](#record-a-handover) separately. No new invoice or payment. |
| Cancel booking · Pre-orders → Cancel | “Cancel pre-order 12.” | Existing Billing cancellation. Operator checks the reason and confirms. A funded booking leaves money due. |
| Approve advance refund · Pre-order refunds | “Approve advance refund for pre-order B12.” | [PAY-04](../30-finance/preorder-refunds.md) requires a human review of the exact receipt, amount, method and reasons. |
| Record refund payout · Sales → Pre-order refunds | “Record advance refund for pre-order B12.” | Confirm only after actual return of funds. Check the recorded result before repeating an interrupted operation. |

**Privacy and refusal.** Resolve the prompt against the active account before reading records. Never forward names, addresses, PINs, tokens or private order details to a model. Keep the existing Owner prompts subject to the same action check. Deny an ungranted request without opening a protected screen. An authorized pre-order action never permits a price override, a stock bypass or general buyer lookup. “Yes” in chat never confirms. Clear the review on an account or outlet change.

**Handoff test.** Run this for Owner configuration and for each staff action. Start with the prompt, complete the private fields manually and use the review button. Repeat from a screen draft and ask for the review. Verify the same selections, figures, proof and recovery handle within one operation. Try keyboard-only use on a narrow screen, with the model unavailable and the internet disconnected. The local counter remains usable. No remote fallback.

## Record a handover

[OB-02E practice workflow](../../15-roadmap/ordering-and-billing.md#ob-02e--record-pickup-once). Only staff assigned **Authorize pickup** at the outlet can confirm collection. The billing operator can be a different person.

1. In Sales or Pre-orders, enter B12 and choose **Check pickup**, or ask “Record handover for pre-order B12”. Replace B12 with the actual booking reference. A prompt opens the review only.
2. Check the outlet, receipt, items and quantities. Verify the collector privately and check for prior delivery, especially on orders billed before recorded pickups. If a handover time already appears, stop. Refer adjustments or conflicting evidence to the Owner.
3. At the exchange, choose **Confirm handover** once. Only one staff member should release the goods. A read or a dismissed review records nothing.
4. If interrupted, repeat **Check pickup** or ask “Can I hand over pre-order 12?” Look for the saved time in IST. Reconcile any uncertain exchange with the Owner. Never release the goods twice or bill again.

## What the Owner checks at close

Use a separate practice example with an unchanged ₹500 bill. On day one a ₹200 cash advance creates a liability and a collection. On day two the authorized billing operator applies it once, receives the ₹300 balance and issues the ₹500 sale. Match the original booking to the advance, invoice and two close records. A booking alone contributes no sales or cash.

Repeat on a second booking and cancel instead. The authorized cancellation releases the reservation once. The ₹200 remains due until an approved refund is actually returned and recorded. Check the original collection and the later payout separately. No invoice arises from cancellation. Reconcile the existing [Night close](../32-shifts/collections.md) before any restore or retry.
