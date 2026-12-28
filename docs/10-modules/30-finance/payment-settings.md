# Payment settings and demand drafts

[PAY-05 task brief](../../16-tasks/foundation/P09.md#pay-05--configure-payment-modes-and-rehearse-a-gateway) · [Counter payments](counter-payments.md) · [Night close](../32-shifts/collections.md)

## Set checkout methods

Open **Workspaces → Settings → Payments** as Owner or ask “Open payment settings.” The screen names the active mapped outlet or standalone counter.

- Enable Cash, UPI or Card separately for Dine in and Takeaway. Card covers credit and debit cards recorded through the existing terminal flow.
- Choose one enabled default per service. Check the tenders staff may combine in Split. At least two split-enabled tenders are needed to offer Split.
- Review and confirm changes. The cashier sees the current selection under Charge. A final confirmation checks the same policy, along with the existing price, reservation and receipt rules. Before configuring a policy, the counter continues to offer the familiar cash-first choices.
- “Review UPI checkout” and the other counter prompts use the same enabled methods. A disabled method prompts the operator to review available choices. Retrying an already paid checkout returns its original receipt, including after a settings change.

## Rehearse a gateway

Select **Simulated gateway**, review and save, then open **Simulated gateway test** or ask “Test simulated payment gateway.” Choose UPI or Card and a pending, confirmed or failed outcome. Run the fictional ₹1.00 payment and check the returned status. This exercise stays inside Settings. The shop QR or terminal remains the source the cashier checks before confirming an actual payment.

The simulator has an explicit adapter interface. A live integration will add provider-specific setup, verification and reconciliation in its own slice. Evaluate QR, hosted payment and terminal connections separately. [Razorpay QR](https://github.com/razorpay/razorpay-node/blob/master/documents/qrcode.md) · [PhonePe sandbox](https://github.com/PhonePe/phonepe-pg-sdk-node) · [Cashfree SDK](https://github.com/cashfree/cashfree-pg)

## Accept a demand draft

1. Enable **Demand draft for credit invoices** in Payment Settings or ask “Enable demand drafts.” Confirm the change.
2. In **Workspaces → Books → Demand drafts**, choose a credit invoice with an available balance. “Record demand draft for invoice TI/2026/000001” prepares the same form. Use the actual invoice number from Books. Enter the issuing bank, instrument reference and amount and confirm receipt.
3. Pending receipt holds that portion of the invoice balance against duplicate collection. It leaves the journal and receivable open. When the bank credits the funds, choose **Clear draft**, select the bank asset account from Books and confirm clearance. To release a returned instrument, choose **Return draft**, enter the reason and confirm.
4. Review the document balance in Billing. Clearance credits receivables and debits the selected bank account. The original invoice and drawer figures retain their original meaning. If demand draft intake is disabled, the Owner can still resolve pending items.

If confirmation is interrupted, reopen the same screen under the same staff account and use its retry action before recording the operation again. Keep demand draft references in the register. “Review demand draft clearance” and “Review demand draft return” open pending records for the Owner. The bank movement and confirmation remain human actions.
