# Refund an advance on a cancelled pre-order

[P09 PAY-04](../../16-tasks/foundation/P09.md#pay-04--refund-advances-on-cancelled-pre-orders) · [Pre-order advances](preorder-advances.md) · [Night close](../32-shifts/collections.md)

Use practice data. Set up the company, an open accounting period, the customer advances liability and the cash or clearing account for the original payment method. Use a separate account for your Executive Chef and barista when rehearsing the handoff.

1. As Owner, cancel a funded booking under **Books → Billing → Pre-orders**. The cancellation makes each advance receipt available for refund review. It records no payout.
2. As Executive Chef or Owner, open **Pre-order refunds** from Workspaces as Executive Chef or from **Sales** as Owner or ask “Approve advance refund for pre-order B12”. Select the receipt, check the exact amount and enter the reason for the refund. The method defaults to the original. If the customer agrees to another method, choose it and record the exception reason. Review and confirm the approval.
3. As barista or café staff, open **Sales → Pre-order refunds** or ask “Record advance refund for pre-order B12”. Find the approved receipt and verify the amount and method. Return the funds through the agreed means. Add the payment reference if available. Review and select **Confirm money returned**. If the reply is lost, use **Retry refund confirmation** under the same account, including after a reload. Check the refund history before returning funds again.
4. Confirm the original receipt is marked **Refunded** in Sales → Pre-order advances. Under Night close, check the gross collections and refunds by method. Cash refunds reduce expected cash, and digital refunds appear in their own lines. If the outgoing cash exceeds that day's receipts, the expected cash line shows negative net movement. Count the physical drawer separately.

In the two-day exercise, a ₹200 cash advance appears as ₹200 collected on the original day. The ₹200 cash return appears on the second day. The liability is cleared with a debit to customer advances and a credit to cash. There is no paid order or invoice on either day. If the close had already been submitted, the payout puts the selected trading day back into recount and second sign-off.

Use one approval and payout per original receipt. A booking with multiple payments can have separate refunds for each. The register shows booking and staff references without buyer details. Refund prompts use the local router, and confirmation stays in the workspace. The activity log links the approval and payout to the source receipt. Automatic gateway refunds, refunds of part of a receipt, paid-sale refunds and bank reconciliation are later work.
