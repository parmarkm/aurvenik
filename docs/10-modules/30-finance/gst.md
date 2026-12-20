# GST & tax · Practice walkthrough

**Owner · P03 · v0.1.83** · [Decision and legal limits](../../17-decisions/014-practice-gst.md) · [Acceptance evidence](../../18-progress/p03-evidence.md)

Use **Workspaces → Books → GST & tax** to answer “How did we arrive at this amount?” before changing prices or issuing documents. The examples below use invented classifications and percentages for arithmetic. No approved government rate table is installed. Use fictional data in a separate practice counter.

## Try one sale

1. In [Settings → General](../01-master-data/company.md), record the legal company, link the trading name and add a Maharashtra site with code `CAF` and retail and café activities. For a fresh counter the [test fixture](../../../tests/tax-rules.spec.ts) uses “Record site CAF as registered with GSTIN 27ABCDE1234F1Z5 from 2026-04-01 through 2027-03-31”. This synthetic value is for practice only. If your existing site has an overlapping unregistered period, use a separate practice site or a later registered period and adapt all codes and dates below. No journal or opening entry is needed.
2. Choose **Rules → Add GST rule**. Select CAF, retail, sale and goods. Use item `BREAD`, HSN `1905`, taxable, 5% GST and no cess or reverse charge. Enter both dates. Ask AI can start the same draft with “Add sale GST rule for BREAD at CAF retail HSN 1905 5% from 2026-04-01 through 2027-03-31”.
3. Enter the authority, source reference, jurisdiction, conditions, worked example and reviewer. Mark the evidence as a training example. Review each field and choose **Confirm GST rule**. The app records the approving account and time separately. The Owner must evaluate the conditions and source. The app does not verify their legal validity.
4. Choose **Check tax** or ask “Check sale GST at CAF retail on 2026-05-01 for BREAD ₹105 inclusive goods delivery 27”. Use reference `S-1`, a registered buyer, Maharashtra for recipient, dispatch and delivery, and no discount. Choose **Explain tax**. Expect ₹100 before tax, ₹2.50 CGST and ₹2.50 SGST. Changing delivery to Karnataka for an ordinary interstate delivery gives ₹5 IGST instead. Use **Edit** for corrections.
5. **Cancel** discards the draft. **Save practice check** preserves the evidence, line breakdown, supplier and recipient amounts and document checklist. Open **Check history** to explain the original result later. Rules and checks share a sequence. If this was the first rule and first saved check, try “Explain GST check #2”.
6. Use **Replace rule** or “Replace GST rule #1 from 2026-07-01 at 8%”. Use the actual displayed number. Enter fresh evidence. Keep the scope and original end date. On ₹100 before tax, a fresh check for 30 June gives ₹105 and one for 1 July gives ₹108. The first saved check still shows its original figures.

## Which facts matter?

| Exercise | Enter and review |
| --- | --- |
| Current cart | Choose **Use current order** or ask “Explain the tax on this order”. This copies up to 30 active priced lines at quantity × menu price. Use the exact menu name as the rule item, or adjust the reference in the draft. Choose the price basis and supply facts yourself. The order and charge stay unchanged. |
| Goods and restaurant service | Identify each separately priced line. Goods need dispatch plus delivery or handover. For an unregistered buyer record the invoice address state or explicitly choose no address. The exercise then uses that address state or the supplier location respectively. Restaurant service uses the place of performance and a six-digit SAC. |
| Supplier invoice | Ask “Check purchase GST”. Enter the receiving site, supplier and location, reference and lines with purchase rules. Copy every component, including zeros. A one-paisa mismatch stops the check. For reverse charge use a before-tax value. The supplier charges zero tax and the recipient amount appears separately. No input credit is claimed. |
| Ordinary goods transfer | Ask “Check transfer GST from BAK to CAF on 2026-05-01”. Choose the sending activity. Identify each line with an exclusive value. The same GSTIN gives movement evidence without fiscal totals. Different GSTINs require a valuation basis and dated transfer rules. Check both registrations and the movement documents. Stock stays where it was. |

For several separately priced activities at one site, set the main activity and select an activity on any sale line that differs. For example, try “Check sale GST at CAF cafe on 2026-05-01 for Coffee ₹100 exclusive restaurant performance 27 + BREAD ₹105 inclusive goods delivery 27 activity retail”. This needs a café restaurant rule for Coffee and a retail goods rule for BREAD. At an illustrative 10% for Coffee and 5% for BREAD the total is ₹215. Verify both activities in the breakdown. A missing match blocks the entire check. The app does not decide the legal treatment of a bundle.

Switching the transaction type clears the parties, reference and lines so an inclusive sale price cannot become a transfer valuation. Only the site, activity and date carry over.

Rules match one company, site, activity, transaction type, item, supply type and date. A rule must fit inside one registered period. Both dates count. A gap or overlap stops the calculation. Record an explicit exempt, nil or non-GST rule where appropriate. A missing rule cannot imply zero.

The practice calculation subtracts the line discount before tax. It adds tax to an exclusive price or extracts it from an inclusive price. Combined GST and ad valorem cess round half up to paise once per line, then split in proportion to their rates. Local GST splits between CGST and SGST or UTGST, with an odd paisa assigned to CGST. Interstate supplies use IGST. Optional whole-rupee rounding shows the final adjustment separately.

## Recovery and limits

If the network reply is lost, stay on the review and select **Retry approval**. If a previous review is stale, choose **Reload GST** and check the facts again. After a restart inspect **Rules** or **Check history** before starting a new approval.

[Payables](payables.md) can reference a saved purchase check by site, date, registration, supplier and reference. The Owner must approve posting and review each line separately. Recipient-paid reverse charge requires a separate accounting review. Its assessment remains available here.

These [local prompts](../../07-ai/operation-coverage.md) work with the model off. Keep private evidence on the review screen. The system cannot issue an invoice, change a supplier bill, post to Books, report GST or make a payment from this workspace. Document reminders, including e-invoice and e-way bill reviews, require separate applicability checks. Refer unusual supplies, exceptions and live rates to the qualified reviewer listed in the rollout process.
