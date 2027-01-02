# Sales and billing · Owner practice guide

[Release checks](../../18-progress/p08-evidence.md) · [Scope and responsibilities](../../16-tasks/foundation/P08.md) · [Privacy gates](../26-customers/privacy.md)

Sign in as Owner and open **Workspaces → Books → Billing** or ask “Open billing”. Ordinary anonymous checkout stays available to counter staff. These are practice records. Keep real customer data, actual GSTINs and live invoice numbers out of this exercise.

## Prepare an isolated counter

1. Follow [company setup](../01-master-data/company.md) and the [GST exercise](gst.md). Choose a selling site with the activities you need. The example uses CAF in Maharashtra (27), with café, retail and wholesale enabled and a fictional registration covering the day of issue. If staff positions have been mapped, select the mapped outlet.
2. Open a [Books period](books.md) covering today. Review any opening balances before the first journal. Set up dated **sale** rules under **Books → GST & tax**. Use the menu name as the item, the appropriate site, activity, supply type, code and evidence. Purchase rules and material prices cannot determine a sales rate.
3. For the examples below the [fixture](../../../tests/billingFixture.ts) uses fictitious 5% rules for Cappuccino as a café restaurant service and Sourdough Loaf as wholesale goods. It explicitly exempts Iced Latte. Use these only to reproduce the calculation. Ensure enough bread has been received at the outlet and the coffee recipe has ingredients.
4. Select **Set up billing** or ask “Configure billing terms”. Review the counter cash, receivable, refund liability, sales income and five output tax accounts. Match existing chart codes carefully. For example use the same counter cash account when that balance is already tracked. Review proposed additions and approve once. The saved mapping stays fixed. Choose an advance timing and 0–365 days to balance due. Change the timing later under **Billing terms**. A booking keeps its agreed terms.
5. Use **Review changes** before **Confirm changes**. Inspect the source, stock, document and debits and credits. **Edit draft** or **Cancel** before approval. A direct cash sale requires physical cash in hand.

## Automatic POS billing

The Owner approves the formats and item rules once. **Confirm cash** or **Confirm payment received** completes the covered dine-in or takeaway order and issues its document in one step. [Configure clearing accounts](counter-payments.md) before taking digital payments with automatic billing. Staff can continue serving customers without waiting for the Owner or an AI response. [Practice results](../../18-progress/p08a-evidence.md) cover both layouts.

1. Finish steps 1–4 above. Choose the logo, business contact and receipt message in Settings. Open **Books → Billing → POS billing → Configure POS billing** or ask “Configure POS billing”.
2. Check the selling site, supplier address and optional 14-digit FSSAI number. Choose a dated sale rule for each item the outlet will sell. **Select single matches** selects only unambiguous candidates. Check the activity, supply type, HSN or SAC, rate and effective dates. Resolve missing rules in **Books → GST & tax**. This practice form checks the number format only.
3. Choose **Review formats**. Inspect both **Thermal** and **A4**, including the legal name, GSTIN, taxes and excluded menu items. Switch sample items to compare a taxable invoice with a bill of supply. Samples use one unit at the current inclusive menu price. They create no sales. **Approve POS billing** activates the version. “Show POS billing status” displays the active version and coverage.
4. Switch to a cashier. Add a Cappuccino on screen or review and apply an order draft. Choose **Charge**, collect the displayed amount, then **Confirm cash** once. At the illustrative rate below, the ₹120 total already includes ₹5.71 tax. The cashier receives the numbered document and the Owner can see the same sale in Billing and Books. Reprints use the original details. No second conversion is needed.

**If checkout stops**, keep the basket and follow the message. Split taxable and exempt or nil-rated items into separate bills. Each bill supports up to 30 distinct products. Ask the Owner to correct missing coverage, a changed rule, registration or a closed period. Reconcile any payment already collected before retrying. An uncertain checkout uses **Retry checkout** with the original order.

**Changes and recovery.** Settings edits do not replace the approved logo, contact or footer on automatic bills. Review a replacement in POS billing. A new version applies to future orders. “Pause automatic billing” opens a separate Owner review. Only **Confirm pause** switches new sales back to same-day manual billing. On first installation and upgrade the feature stays off until approved. Manual wholesale, credit, pre-orders and corrections retain their own review.

## Compare the figures

| Action | What to check |
| --- | --- |
| In manual mode, sell one ₹120 Cappuccino in the POS. In Billing choose **Bill a receipt** or ask “Show unbilled counter receipts”. Select that number. | Choose restaurant service, café activity and performance in Maharashtra. With the example inclusive price, ₹114.29 in revenue plus ₹2.86 CGST and ₹2.85 SGST gives ₹120. The journal debits cash once. Conversion preserves the paid receipt and its material movement. |
| Ask “Prepare this wholesale invoice” or choose **New sale → Wholesale**. Use Delivery and On credit. | With permission, enter a fictional Karnataka buyer and matching test GSTIN. Select two ₹60 loaves, wholesale goods, exclusive pricing, ₹20 line discount and delivery ending in Karnataka (29). ₹100 revenue plus ₹5 IGST gives ₹105 due. A 14-day term from 21 December 2026 ends on 4 January 2027. Cash stays unchanged. |
| Ask “Prepare a retail invoice” and choose the explicitly exempt item. | Review the bill of supply with no output tax. Missing, conflicting or expired rules block issue. Split taxable and exempt supplies into separate orders. Reverse charge and non-GST supplies need further review. |
| Ask “Show customer receivables”. | Review each open source document, due date, overdue total, credit adjustments and refund liabilities. Cross-check the referenced journal in **Books → Entries**. The register omits buyer identifiers. Opening the specific document is a separate audited step. |

Use **New sale** only for an order that has not already been paid at the POS. When automatic billing is off or paused, checkout creates a demo receipt without a journal. Reconcile today's eligible receipts before midnight IST. The selection lists the number, time and amount. After billing, that receipt disappears from the list. The sale keeps its original products, quantities, recorded service and inclusive total. A direct Billing sale already has its own fiscal record. No historical backfill occurs. The trading-day cutoff continues to control the counter report and drawer reconciliation.

Choose the actual order channel, including phone, delivery, Swiggy or Zomato when appropriate. Tell the form where a service was performed, goods were handed over or delivery ended. Check the applicable place of supply. The channel label alone cannot establish a tax treatment, settlement or commission. For a direct Billing order record collected cash or an identified receivable. For a converted POS receipt the original allocations govern the journal. Do not treat a platform payout as a new sale.

## Orders, printing and corrections

- **New pre-order** or “Prepare a pre-order” requires a consenting buyer and a future ready time in IST. Review available outlet stock, quantities and terms. A reservation keeps eligible stock separate from other carts. A reservation carries no journal. For eligible terms, a cashier records a separate [advance receipt](preorder-advances.md). “Show open pre-orders” lists pending work. Use “Fulfil pre-order 2” with the actual B number to review current menu prices, the agreed terms, tax and stock before issuing. “Cancel pre-order 2” requires a reason and releases the reservation. A made-to-order recipe is consumed on issue.
- The B number identifies an entry in the register. Use **View document B3** or “Reprint billing document 3” with the correct entry number. Review the saved A4 or thermal copy and choose the system printer. A reprint keeps the fiscal number, company, site, brand, tax and totals. It creates no new revenue or physical movement. Keep printed copies private.
- Use **Add credit note** or “Prepare credit note for billing document 3 line 1 amount ₹10”. Enter a reason without personal details. Enter the adjustment before tax. Credit is limited to the original line base after earlier credits. Against a credit sale this reduces the receivable. Against a paid sale it records a refund due. A debit note increases the debt on a named credit sale. Notes use the original line tax treatment. Keep physical returns and refunds separate.
- After an interrupted approval select **Retry approval** with the same proposal. If the data changed, reload and review again. After a restart inspect the register and original receipt before issuing anything new. For a restore, stop writes, take a verified copy and compare the original register, receipts, debt, batches, journal and activity in isolation. Preserve newer work and reapply the [privacy recovery steps](../26-customers/privacy.md).

## Limits before live use

Only a separate, affirmative billing permission allows named buyer details. P07 history and marketing permissions do not transfer. A business record may require retention after an optional customer profile is erased. Verify statutory retention and permitted use. Never include personal details in prompts, adjustment reasons or support logs.

P09 covers collections, advance receipts, settlement, gateways, splits and actual refunds. Cost of goods, valuation and return disposition remain with [P13](../../16-tasks/foundation/P13.md). Have the Owner and a qualified adviser validate registrations, activity, place of supply, pricing, account links, effective rates, scheme, document particulars, series, regulatory identifiers, e-invoicing, e-way bills, access and retention before any real use. No submission, certification, live provider transaction or hardware test is implied.

## Completed-sale returns

[OB-03G brief](../../15-roadmap/ordering-and-billing.md#ob-03g--completed-sale-refunds-and-returns) · [v0.1.117 practice workflow](../../18-progress/current-status.md#p10--ob-03g--v01117) for fully paid, non-member retail bills. Use fictional payments.

1. In **Workspaces → Sales → Sale returns**, check the exact receipt number or ask “Review the reversal for receipt 12”. Confirm the outlet, original bill, items, paid amount and payment methods. If it is still unbilled, use **Bill a receipt** first where eligible. Do not create a new sale. Refer older unbilled receipts and partial adjustments to the Owner.
2. As Owner, choose a reason and record whether the full order was returned and put aside or no goods were returned. Check the quantities and batch references. Stop any outstanding preparation directly with kitchen staff. Use the separate waste procedure for disposal. Never place a food return back on sale.
3. Review the full credit and confirm the decision. Check the linked notes in Billing. Existing full credits must not be entered again. The approved amount stays payable until the separate payout. No funds have moved in the application.
4. As the designated counter operator, check the approved return in Sales or ask “Record refund for receipt 12”. Check payment evidence and coordinate with the Owner so only one person returns the money. Use the displayed original payment split. Record the digital reference when required. Only confirm after the exchange. Aurvenik does not send money.
5. If the connection fails, check the same receipt with the same account and retry the saved confirmation. Never pay again to recover a lost reply. Check the recorded payout, the cleared balance in Billing and the payment day in Night Close. Recount and sign again if a previous count changed.
