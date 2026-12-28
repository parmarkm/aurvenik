# Collections by payment method

Open **Workspaces → Night close** or ask “Reconcile today's collections”. Both open the same current trading day and work with the model disabled. Use **Trading period** to review the previous day or **Open saved close** to inspect a submitted count.

| Field | Meaning |
| --- | --- |
| Expected cash | Cash collected less cash refunded in the selected trading interval. Compare this with the physical cash count. |
| UPI recorded and Card recorded | Confirmed allocations from paid sales and advances on their collection day. |
| Total collected | Cash, UPI and card combined, with each paid order counted once. |
| Cash, UPI and card refunded | Confirmed payouts by method on the day they were returned. Gross collections and order count remain visible. |
| On account | Credit sales counted for stock at fulfilment. Their balance remains in receivables. |

The practice split fixture uses a ₹300 sale with ₹100 cash and ₹200 UPI. Entering ₹100 as counted cash shows a ₹0 difference. Historic cash-only sales contribute their full paid total to the drawer. A sale with inconsistent recorded payment amounts blocks the close and points staff to the paid receipts.

Submit the physical counts for the separately designated signer. Both staff review the saved collection breakdown. A late sale or refund can require a recount when the drawer amount is unchanged. Earlier signed counts remain available in history. Follow the [late sales walkthrough](late-sales.md) for replacement and sign-off.

Use [Cash, UPI, Card or Split at checkout](../30-finance/counter-payments.md) to populate the collection report. Record [pre-order advances](../30-finance/preorder-advances.md) on the day they are received. The pickup adds only new money. [Approved advance refunds](../30-finance/preorder-refunds.md) appear under the relevant refund method on the payout day. Gateway settlement and bank reconciliation are planned in [P09](../../16-tasks/foundation/P09.md).
