# Supplier payables and input tax credit

[Practice Books](books.md) · [Site stock](../08-inventory/site-stock.md) · [Purchase GST checks](gst.md) · [Acceptance results](../../18-progress/p06-evidence.md)

Run `pnpm dev:demo`. Sign in as Owner and open **Workspaces → Books → Payables**, or ask “Open payables”. Use fictional data. A supplier payment records an accounting event. It sends no money. An ITC decision updates the practice ledger. It makes no submission to a GST portal.

## Set up once

1. Record the company, receiving site and registration status for the invoice date under **Settings → General**. Create an accounting period under **Books → Periods** covering the posting date. If opening balances are needed, post them before the first journal. Review existing liabilities and payments so that they will not be counted twice.
2. Save a practice supplier such as City Mill with its credit days under Purchasing. For an advance use an active supplier. Receive stock in Inventory management. A quotation, indent or PO alone creates no payable.
3. Choose **Set up payable accounts**. Verify the eleven codes against the existing chart, including the one cash or bank asset used for supplier disbursements. Reuse existing codes of the right category or select unused codes to add accounts. All roles need distinct codes. Review the new accounts and confirm. This mapping is fixed for the practice company. No historical bills are posted by setup.

## Follow one delivery into Books

| Where | Action | What to check |
| --- | --- | --- |
| Inventory management → Site stock | Receive 10 kg of flour on delivery DN-01. | One accepted lot. No cost or liability from a PO. |
| Payables → Unbilled | Ask “Accrue delivery DN-01”. Enter an approved provisional value of ₹950 for the 10 kg. | Debit material inventory ₹950 and credit goods received but unbilled ₹950. Skip this step if there is no provisional posting. |
| Site stock | Match CM-01 for 6 kg, net ₹600 and actual tax ₹108. Match CM-02 for 4 kg, net ₹400 and actual tax ₹72. | The delivery is fully billed. Before either invoice posts, Books shows 10 kg unposted. Stock remains 10 kg. These tax amounts illustrate a calculation only. |
| Payables → Overview | Ask “Post supplier invoice CM-01”. Check the saved lines, recipient, GSTIN, due date, evidence reference, posting date, reason and cost destination. Choose the matching purchase GST check if available. Review and confirm. | Clear ₹570 of provisional liability, add ₹30 to inventory and separate ₹108 pending tax. The supplier is owed ₹708. |
| Payables → Overview | Post CM-02 against inventory. | Clear the remaining ₹380, add ₹20 to inventory and ₹72 to pending tax. Across both invoices the supplier is owed ₹1,180. No quantity moved. |

Use **Refresh payables** after another staff member records a delivery or match. **Unbilled** is a physical quantity still needing an invoice. **Unposted** is the quantity without an approved journal. The provisional amount applies to an accepted lot's remaining unposted quantity, once. The final posting clears any residual paisa.

For a combined receipt and invoice, use the existing Inventory bill once. Check any earlier operational payments, price credits and returns before approving. Posting recognizes these amounts in the same transaction. An old payment reduces the mapped cash or bank asset at recognition. Check the cutover and earlier entries first. A disputed invoice can remain under **Awaiting posting**. After posting, use Payables for further settlements. The Inventory record remains available.

## Reconcile an invoice

Choose **Statement** and filter by supplier. “How much do we owe City Mill and how much tax is pending?” opens the same view. Reconcile gross, payments, net credits, outstanding, overdue and any supplier credit. Outstanding and supplier credit appear separately. Advances stay separate until applied. Use **Overview** to check unposted amounts. Use **History** to inspect the approver, change, date, evidence, approval ID and any linked Books entry.

- **Record advance** creates a prepayment. **Apply advance** uses the remainder on a posted invoice from that supplier. It creates no second cash movement. Enter a separate reference for each application.
- **Record payment** accepts a positive amount up to the remaining balance. Try “Record payment for invoice CM-01 amount ₹200”. Verify the payment outside the application first. Use a unique supplier reference each time.
- **Credit note** decreases the supplier balance and cost. **Debit note** increases both. These are price-only adjustments. They leave tax and stock unchanged. Keep tax-changing commercial documents for separate review.
- **Return goods** selects the original invoice line. Enter a weight in mg, g or kg, or a whole packaging count, and the supplier credit reference. The return is limited by both the remaining billed quantity and the unheld lot. Review the tax-inclusive credit and reduction of related cost and ITC. A paid invoice can leave a supplier credit. Do not enter the same return as a second credit note.
- Choose inventory for goods on hand, production for work in progress or expense for amounts already used, according to the approved policy. One destination applies per decision. Stop for review if the facts require a split between destinations.

## Review input tax

Open **Input tax** or ask “Review ITC for invoice CM-01 line 1”. Pending amounts appear first. Compare the invoice with the actual GSTR-2B entry and Invoice Management System (IMS) status manually. Record the responsible reviewer, due date, evidence reference, use and reason. Leave a missing or disputed claim under review. A recoverable amount needs registered recipient evidence, supplier GSTIN, actual tax components, matched statement and accepted IMS. A match alone leaves the claim at zero.

| Example for ₹1,000 net and ₹180 tax | Pending | Eligible before claim | Blocked | Cost | Supplier due |
| --- | ---: | ---: | ---: | ---: | ---: |
| Awaiting review | ₹180 | ₹0 | ₹0 | ₹1,000 | ₹1,180 |
| Fully recoverable | ₹0 | ₹180 | ₹0 | ₹1,000 | ₹1,180 |
| Shared use with ₹108 approved | ₹0 | ₹108 | ₹72 | ₹1,072 | ₹1,180 |
| Fully blocked | ₹0 | ₹0 | ₹180 | ₹1,180 | ₹1,180 |

A shared receipt may lack components. Supply the matching saved purchase check during posting or line review. Use the same invoice date, supplier, site, registration, reference, material codes, line order, net values and actual heads. A later check preserves the original posting and allows for previous returns. Do not guess a territory component. Leave unsupported amounts pending or blocked. A missing supplier GSTIN at posting prevents recovery in this version. A conflicting rounded total, unresolved reverse-charge liability or incorrect component match needs separate review.

Use **Claim ITC** to record a supported amount from eligible credit. **Reverse ITC** moves a claimed amount to reversed. **Reclaim ITC** moves a supported reversed amount back to claimed. Confirm each separately with its evidence and reason. Before a claim, a new review can replace the decision while preserving earlier evidence. Subsequent claims and reversals retain their own history. Check **Books → Trial balance** for the same period.

## Safe retry and scope

Ask AI prepares these local forms even when the model is offline. A person reviews the journal and confirms. Use **Edit draft** or **Cancel** before confirmation. A changed source requires a reload and fresh review. If the response is lost, use **Retry save** for that same approval. After restarting, check History and the original source before creating a new approval. Linked journals cannot be reversed in isolation. Do not recreate a payment or change the stock manually to compensate for an uncertain save.

The practice version supports the reviewed supplier transactions above. It has no bank connection, return filing, automated government statement download, automatic supplier refunds, automatic cost allocation or statutory approval. Agree live dates, mapping, tax treatment, corrections and cutover with the Owner and qualified reviewer. Follow the [release checklist](../../13-testing/release-checklist.md) for backup and recovery.
