# 010 · Keep café and bakery accounts inside Aurvenik

**19 December 2026 · Planning decision**
This records the owner’s direction and the proposed controls for [P01–P15](../15-roadmap/development.md). The [v0.1.59 review](../18-progress/v0.1.59-baseline.md) describes the running product. No tax rate, filing obligation, ledger opening or live rollout is approved by this record.

[Decision 011](011-company-profile.md) extends F01, F03 and F07 with P01-A before P02. The [phase crosswalk](../15-roadmap/development.md#phase-numbering-after-p09) records the insertion of P10 and the later phase numbers used below.

## Owner direction

| ID | Business requirement | Delivery |
| --- | --- | --- |
| F01 | Nu’Ark operates within a private limited company in India. Keep the company, trading brand, bakery, café and applicable registrations distinct. Support changes over time in one shared installation. | P01 |
| F02 | Maintain the business’s books in Aurvenik. A Tally export or an accountant’s review can be useful. Routine operation must work independently of external accounting software. | P02, P06, P08–P14 |
| F03 | Review compliance by activity, premises, applicable law, date and registration. Cover independent retail and wholesale sales, purchases and movements both within and across states. | P01, P03, P05, P08, P10, P14 |
| F04 | Account for the actual tax on each supplier invoice line. Follow it through inventory, eligible input tax credit (ITC), cost, returns and settlement. | P03, P05, P06, P13 |
| F05 | Give customers the correct invoice or receipt and account for customer identity, collection, advances, refunds, outstanding balances and payment gateways. Preserve quick walk-in service. | P07–P10 |
| F06 | Extend named staff permissions for the bakery and café. Connect attendance and salary to cost and productivity per person. Exclude the Owner from staff productivity. | P04, P11–P13 |
| F07 | Keep operational AI and manual access equivalent. Explain financial results using reconciled records, approved cost assumptions and permissions. Build on existing forecasts. | Every phase, financial analysis in P15 |

## Proposed controls to test before activation

### Who trades and which rules apply

- Attribute each transaction to a company, operating site, registration status, business activity and date. Keep the applicable registration, trading name, rule version and document details with the record. Preserve the history when any of them change.
- Record the actual supplier, recipient, ship-from, delivery and place-of-supply facts. Determine place of supply under the relevant goods or services rule. A customer phone number, billing state or shipping distance alone cannot decide the tax.
- Assess restaurant service, separately sold bakery goods, packaged resale, wholesale and mixed orders by their facts. Keep a product’s HSN or service’s SAC and tax category as effective-dated defaults. Validate the purchase and sale separately. Never copy a supplier’s tax rate onto a menu item.
- Allow the applicable CGST and SGST or UTGST pair, or IGST, with explicit treatment for cess, discounts, inclusive pricing, rounding, exempt or non-taxable supplies and reverse charge where relevant. Missing or conflicting classification stops the affected fiscal document for review. Never silently substitute zero.
- A physical movement under one registration needs stock evidence. Transfers between distinct registrations of the same company require a separate supply, valuation and document assessment even without customer payment. Keep dispatch, receipt, tax and accounting linked. Eliminate internal amounts appropriately in company results.
- Each approved rule needs its authority and source, jurisdiction, conditions, effective interval, reviewer, recorded date, test examples and replacement history. Check the [CBIC tax portal](https://taxinformation.cbic.gov.in/), [GST portal](https://www.gst.gov.in/), relevant state authorities, [MCA](https://www.mca.gov.in/) and [FSSAI](https://www.fssai.gov.in/) when making a rule. These are starting points for review. Company form alone cannot establish applicability.

### How a transaction reaches the books

| Event | Record once | Check |
| --- | --- | --- |
| Indent, quote or PO | Commitment and supplier terms | No stock, payable or claimed credit from a proposal. |
| Receive goods before the bill | Accepted lots, quantities and provisional value under the approved policy, with goods received but unbilled tracked separately | Match subsequent bills to receipt lines, including partial quantities. A combined receipt and bill still works. Clear the accrual and record differences without receiving those lots twice. |
| Accept supplier bill | Link supplier, registrations, document type, year, number, evidence and lines. Recognize payable, inventory or expense and separate tax accounts. | Compare ordered, accepted and billed quantities, charges and tax. Flag duplicate or disputed amounts. Retain the original and link corrections, returns and notes. |
| Review input credit | Identify intended use, eligibility, blocked or shared input, apportionment, evidence, reversals and reclaim history per line. | Reconcile applicable records with GSTR-2B and IMS. Pending, eligible, claimed and reversed amounts remain distinguishable. A matched document alone cannot authorize a claim. Track exceptions by supplier, amount, due date and responsible reviewer. |
| Produce, transfer and sell | Trace ingredients and packaging through work in progress, output, transfers, waste and cost of goods sold. A made-to-order drink consumes its recipe at settlement. | A loaf already produced consumes no more flour at POS. Selling or transferring it cannot create a second material cost. |
| Issue sale and collect | Record revenue, output tax and receivable or tender. Track advances separately until application. Reduce receivables on collection. | Reconcile cash, provider clearing, fees, deductions, bank credits and outstanding balances. A receipt reprint, payout or repeated callback cannot create revenue again. |
| Correct or close | Link credit or debit notes, authorized reversals, actor and reason to originals. Keep financial periods and trading days distinct. | Trial balance agrees, subledgers reconcile and closed periods reject unauthorized changes. Preserve edit history and evidence across backup and restore. |

**Worked purchase check.** Assume an accepted supplier bill shows ₹1,000 before tax and ₹180 actual tax, with no other charges. The ₹180 is sample data. It does not set a rate. The payable is ₹1,180 in all three reviewed cases.

| Example determination | Recoverable tax | Inventory cost before use |
| --- | ---: | ---: |
| Fully recoverable | ₹180 | ₹1,000 |
| ₹108 determined recoverable | ₹108 | ₹1,072 |
| Fully blocked | ₹0 | ₹1,180 |

While eligibility is unresolved, keep the amount under review and out of claims. If the goods have already been used, route later adjustments to the affected inventory, production or expense under the approved policy. Preserve the original bill and the reasoning.

## Facts to collect once, at the point of need

| Before | Who provides or confirms | What must be recorded |
| --- | --- | --- |
| Real company and location setup | Owner in Settings | Exact registered name, brand, premises, activities, addresses, states, registrations and effective dates. Do not infer a company or GSTIN from the logo. |
| Opening the books | Owner and chartered accountant (CA) | Cutover date, periods, opening cash, bank, stock value, assets, loans, advances, payables, receivables and tax balances. Agree valuation, rounding, cost allocation and correction policies. |
| Applying tax or issuing real documents | CA and responsible business reviewer | Registration scheme, turnover history, supply classifications, service versus goods cases, credit restrictions, numbering and document types. Record applicability of e-invoicing, e-way bills, food licence disclosures, corporate audit trail, retention and filing duties. Recheck changes by effective date. |
| Using customer, payment or payroll integrations | Owner and relevant advisers | Required data, permissions and retention, provider terms, settlement reports, wage rules, benefits, statutory deductions, labour allocation and treatment of any owner remuneration. Keep credentials out of documents. |
| Live close or filing | Owner and CA | Reconciled sample periods, signed exceptions, applicable return formats, responsibility for submission and evidence of acceptance. |

Practice development can use fictitious data throughout. Unknown business facts remain unknown until supplied. Record any later change with the affected requirement ID, reason, effective date, replacement decision and tests under the [release checklist](../13-testing/release-checklist.md).
