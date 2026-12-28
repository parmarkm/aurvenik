# Record a payment at checkout

Use fictional amounts in the practice counter. The cashier verifies payment on the UPI app or card terminal and records what arrived in Aurvenik.

| Method | At the counter |
| --- | --- |
| Cash | Choose **Charge**, take the displayed amount and choose **Confirm cash**. |
| UPI or card | Choose **Charge**, select **UPI** or **Card**, and choose **Review payment**. Check the displayed amount on the payment device before choosing **Confirm payment received**. |
| Split | Choose **Charge → Split**. Enter the rupee amounts for at least two methods and leave unused fields blank. **Review payment** checks the exact total. Change amounts with **Edit payment** or confirm after verifying every portion. |

Try “Review UPI checkout”, “Review card checkout” or “Review split checkout with ₹100 cash and ₹200 UPI”. The prompt opens the same review and can fill the split fields. The cashier chooses **Charge**, checks the payment and confirms. Cancel before confirmation to keep the basket open. If a request loses its response, use **Retry checkout** with the original amounts before taking another payment.

## Books and Night close

1. As Owner, open **Workspaces → Books → Billing → Billing terms** or ask “Configure billing terms”. Fill **UPI clearing** and **Card clearing** for the methods used. Review the existing or proposed asset accounts and choose **Confirm changes**. For example, use AR.UPI and AR.CARD on a fresh practice chart. Existing approved account links are fixed.
2. If [automatic billing](billing.md#automatic-pos-billing) is active, a covered sale posts its invoice and journal at confirmation. The drawer debit is the cash portion and the UPI and card portions debit their respective clearing accounts. If automatic billing is paused or off, use **Bill a receipt** on the original paid sale after configuring the applicable links.
3. For a ₹300 split, enter ₹100 cash and ₹200 UPI. Verify that the receipt and invoice show the same amounts and that [Night close](../32-shifts/collections.md) displays ₹100 expected cash. Reprints use the original receipt. Submit the physical cash and stock count to the existing second signer.

This slice records cashier-confirmed amounts. Provider confirmation, bank payout reconciliation, advances and refund execution are later P09 work. [Scope and acceptance](../../16-tasks/foundation/P09.md#pay-02--record-the-payment-at-pos-checkout)
