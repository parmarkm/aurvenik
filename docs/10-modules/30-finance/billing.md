# Sales and billing · Owner practice guide

[Release checks](../../18-progress/p08-evidence.md) · [Scope and responsibilities](../../16-tasks/foundation/P08.md) · [Privacy gates](../26-customers/privacy.md)

Sign in as Owner and open **Workspaces → Books → Billing** or ask “Open billing”. Ordinary anonymous checkout stays available to counter staff. These are practice records. Keep real customer data, actual GSTINs and live invoice numbers out of this exercise.

## Prepare an isolated counter

1. Follow [company setup](../01-master-data/company.md) and the [GST exercise](gst.md). Choose a selling site with the activities you need. The example uses CAF in Maharashtra (27), with café, retail and wholesale enabled and a fictional registration covering the day of issue. If staff positions have been mapped, select the mapped outlet.
2. Open a [Books period](books.md) covering today. Review any opening balances before the first journal. Set up dated **sale** rules under **Books → GST & tax**. Use the menu name as the item, the appropriate site, activity, supply type, code and evidence. Purchase rules and material prices cannot determine a sales rate.
3. For the examples below the [fixture](../../../tests/billingFixture.ts) uses fictitious 5% rules for Cappuccino as a café restaurant service and Sourdough Loaf as wholesale goods. It explicitly exempts Iced Latte. Use these only to reproduce the calculation. Ensure enough bread has been received at the outlet and the coffee recipe has ingredients.
4. Select **Set up billing** or ask “Configure billing terms”. Review the counter cash, receivable, refund liability, sales income and five output tax accounts. Match existing chart codes carefully. For example use the same counter cash account when that balance is already tracked. Review proposed additions and approve once. The saved mapping stays fixed. Choose an advance timing and 0–365 days to balance due. Change the timing later under **Billing terms**. A booking keeps its agreed terms.
5. Use **Review changes** before **Confirm changes**. Inspect the source, stock, document and debits and credits. **Edit draft** or **Cancel** before approval. A direct cash sale requires physical cash in hand.

## Compare the figures

| Action | What to check |
| --- | --- |
| Sell one ₹120 Cappuccino in the POS. In Billing choose **Bill a receipt** or ask “Show unbilled counter receipts”. Select that number. | Choose restaurant service, café activity and performance in Maharashtra. With the example inclusive price, ₹114.29 in revenue plus ₹2.86 CGST and ₹2.85 SGST gives ₹120. The journal debits cash once. Conversion preserves the paid receipt and its material movement. |
| Ask “Prepare this wholesale invoice” or choose **New sale → Wholesale**. Use Delivery and On credit. | With permission, enter a fictional Karnataka buyer and matching test GSTIN. Select two ₹60 loaves, wholesale goods, exclusive pricing, ₹20 line discount and delivery ending in Karnataka (29). ₹100 revenue plus ₹5 IGST gives ₹105 due. A 14-day term from 21 December 2026 ends on 4 January 2027. Cash stays unchanged. |
| Ask “Prepare a retail invoice” and choose the explicitly exempt item. | Review the bill of supply with no output tax. Missing, conflicting or expired rules block issue. Split taxable and exempt supplies into separate orders. Reverse charge and non-GST supplies need further review. |
| Ask “Show customer receivables”. | Review each open source document, due date, overdue total, credit adjustments and refund liabilities. Cross-check the referenced journal in **Books → Entries**. The register omits buyer identifiers. Opening the specific document is a separate audited step. |

Use **New sale** only for an order that has not already been paid at the POS. Ordinary checkout creates a demo receipt and no automatic journal. Reconcile today's eligible receipts before midnight IST. The selection lists the number, time and amount. After billing, that receipt disappears from the list. The sale keeps its original products, quantities, recorded service and inclusive total. A direct Billing sale already has its own fiscal record. No historical backfill occurs. The trading-day cutoff continues to control the counter report and drawer reconciliation.

Choose the actual order channel, including phone, delivery, Swiggy or Zomato when appropriate. Tell the form where a service was performed, goods were handed over or delivery ended. Check the applicable place of supply. The channel label alone cannot establish a tax treatment, settlement or commission. Only record directly collected cash or an identified receivable. Do not treat a platform payout as a new sale.

## Orders, printing and corrections

- **New pre-order** or “Prepare a pre-order” requires a consenting buyer and a future ready time in IST. Review available outlet stock, quantities and terms. A reservation keeps eligible stock separate from other carts. A pre-order carries no journal or collected payment. “Show open pre-orders” lists pending work. Use “Fulfil pre-order 2” with the actual B number to review current menu prices, the agreed terms, tax and stock before issuing. “Cancel pre-order 2” requires a reason and releases the reservation. A made-to-order recipe is consumed on issue.
- The B number identifies an entry in the register. Use **View document B3** or “Reprint billing document 3” with the correct entry number. Review the saved A4 or thermal copy and choose the system printer. A reprint keeps the fiscal number, company, site, brand, tax and totals. It creates no new revenue or physical movement. Keep printed copies private.
- Use **Add credit note** or “Prepare credit note for billing document 3 line 1 amount ₹10”. Enter a reason without personal details. Enter the adjustment before tax. Credit is limited to the original line base after earlier credits. Against a credit sale this reduces the receivable. Against cash it records a refund due. A debit note increases the debt on a named credit sale. Notes use the original line tax treatment. Keep physical returns and refunds separate.
- After an interrupted approval select **Retry approval** with the same proposal. If the data changed, reload and review again. After a restart inspect the register and original receipt before issuing anything new. For a restore, stop writes, take a verified copy and compare the original register, receipts, debt, batches, journal and activity in isolation. Preserve newer work and reapply the [privacy recovery steps](../26-customers/privacy.md).

## Limits before live use

Only a separate, affirmative billing permission allows named buyer details. P07 history and marketing permissions do not transfer. A business record may require retention after an optional customer profile is erased. Verify statutory retention and permitted use. Never include personal details in prompts, adjustment reasons or support logs.

P09 covers collections, advance receipts, settlement, gateways, splits and actual refunds. Cost of goods, valuation and return disposition remain with [P12](../../16-tasks/foundation/P12.md). Have the Owner and a qualified adviser validate registrations, activity, place of supply, pricing, account links, effective rates, scheme, document particulars, series, regulatory identifiers, e-invoicing, e-way bills, access and retention before any real use. No submission, certification, live provider transaction or hardware test is implied.
