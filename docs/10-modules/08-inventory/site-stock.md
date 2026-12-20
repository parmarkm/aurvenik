# Site stock · v0.1.87 practice guide

[Purchasing](../09-purchasing/material-purchases.md) · [Employee duties](../../00-index/employees.md) · [P05](../../16-tasks/foundation/P05.md) · [Evidence](../../18-progress/p05-evidence.md)

## Before the first delivery

Use `pnpm dev:demo` with fictional records. As Owner, record the company and its bakery and café under **Settings → General**. Confirm which site supplies production and which supplies the counter in **Staff → Employees**. Use BAK and CAF for the examples, or replace them with the codes you chose.

Open **Workspaces → Inventory management → Site stock** and choose BAK. The Owner can select any company site. A production account can use the mapped bakery. A linked employee must have the receiving duty and an active assignment. The barista still accepts finished products separately. Account changes discard open reviews.

Use **Site stock** when you need to trace goods to a physical delivery. **Material stock** shows the bakery and the existing shared pool for operational use. The older **Receive materials** and immediate **Purchase bills** still create shared stock. Keep unassigned legacy receipts in the shared pool. Never use either shortcut to bill an existing site delivery.

| You have | Choose | Result |
| --- | --- | --- |
| A purchase order | **Receive delivery**, then select the PO | Each accepted quantity reduces the open delivery amount. Outstanding invoices remain visible. |
| Goods without a PO | **Receive delivery** without an order | Accepted stock can be used before billing. |
| A bill for previously received goods | **Match invoice** | Find the delivery by supplier, reference and lot. Only the outstanding billable quantity changes. |
| A prepared recipe requirement | **Estimate purchase** | Read the gross amount and shortfall using the selected site's lots and dated defaults. |
| A physical trial | **Issue for trial**, then **Reconcile trial** | Keep the trial reference, lot, quantities and evidence together. |

## Practice a 10 kg delivery

1. Select **Purchase defaults** for ING-0001, Wheat flour. Enter an effective date, grade, condition, 90% recovery, 5% allowance, a 2 g reserve, 50 g per pack and ₹5.05 per pack. Optional allergen notes, substitute code, HSN and expected tax are purchase references. Review and confirm. A new effective date creates a new version. Existing deliveries keep their original reference.
2. Before receiving stock, ask “Calculate gross pick for 111 g of ING-0001 at BAK”. At the example recovery, 111 g prepared requires 123.334 g gross. The extra 6.167 g and the 2 g reserve bring the requirement to 131.501 g. Order three packs if you have none. The ₹15.15 estimate creates no PO. Substitutes require a separate material choice.
3. Ask “Receive 10 kg of ING-0001 delivery DN-1 at BAK”. Check the supplier, date, lot and expiry. If another 100 g arrived damaged, enter that amount separately and give the reason. Attach a fictional delivery note if useful. Review and confirm. Expect **10,000 g on hand** and **10,000 g unbilled**. A fully rejected delivery creates no lot.
4. Ask “Match invoice CM-01 to delivery DN-1 at BAK”. Select 6 kg. Enter the actual pre-discount line amount, discount, freight and tax components in rupees. Base less discount plus freight is the net. Add CGST and SGST or IGST, plus applicable cess. Use the supplier document. The app compares the PO or dated defaults. Explain price or tax differences. Confirm and inspect history. Expect **4,000 g unbilled** and **10,000 g on hand**.
5. Match CM-02 for the other 4 kg. Before any consumption, expect **zero unbilled** and **10,000 g on hand**. You can combine lots from one PO on one invoice, or combine independent deliveries from the same supplier and site. A receipt can appear only once per invoice. Consuming or expiring stock leaves its billable quantity unchanged.
6. Open **View evidence** or ask “Show invoice evidence CM-01 at BAK”. Download a saved original only from an authorized account. Each entry accepts one optional PDF, PNG or JPEG of up to 4 MiB. Images may contain up to 25 megapixels. Evidence is retained locally. Attaching a file does not read or approve its figures. Keep downloaded copies and backups private. File validation checks format and size. Only open documents from trusted sources.

## Issue and reconcile one trial

Use “Issue 1 g of ING-0001 for trial RUN-1 at BAK”. Choose an available lot, give a reason and confirm. For the delivery above there are now 9,999 g left. Weight accepts g, kg or mg down to 1 mg. Packaging uses whole units only. No volume-to-mass conversion is assumed.

Ask “Reconcile trial RUN-1 at BAK”. Verify 0.25 g is safe to return. Enter 0.15 g discarded and a reason. Confirm once. The same lot now has 9,999.25 g. Usage is 0.75 g, including the discarded portion. For an abandoned run mark it cancelled and still account for the physical material. Expired returns remain unavailable. The history shows the trial reference and both actions. No sale, finished batch, production demand or valuation is created. The future [P05-A trial workspace](../../16-tasks/foundation/P05-A.md) will own recipe versions and SOP publication.

## Count a small remainder

**Material stock** on the mapped bakery accepts ingredient counts and disposal requests in grams down to 0.001 g. Ask “Dispose 501 mg of Wheat flour because contaminated”, inspect 0.501 g, and select the affected site lot. Confirm the report. Keep the material aside while the Owner or Executive Chef checks the quantity and reason. Approval deducts once. Rejection releases the hold. A positive count difference stays unassigned. Never use a count to simulate a supplier receipt or to change a trial.

## Stock and review boundaries

- Available stock excludes expired units and pending holds. Production uses the mapped bakery plus shared stock. Made-to-order settlement uses the mapped outlet plus shared stock. Neither can consume the other site's lots. The supplier bill date does not reset a physical lot's age. A bakery shortage override is visible until covered. A new café delivery cannot settle the bakery's deficit.
- The stock register and estimate use the selected site's figures. The purchasing forecast can see demand and supply across the business. Check the local availability before acting. Current estimates use today's available lots even when the selected defaults date differs.
- A stale review needs a reload and fresh approval. If a reply is lost, choose **Retry save** on the open review. If the screen has already closed, check site history before creating a new entry. A second intentional issue with a new request is a separate withdrawal.
- Invoice matching has no automatic accounting, payment or tax credit effect. The Owner can [post the invoice in Books → Payables](../30-finance/payables.md). Unposted invoices retain their earlier operational register. After posting, record settlement and returns through Payables. Return only unheld quantities on the selected invoice and original receipt line. The credit includes the associated tax and reduces the supplier balance once. Trial returns only restore the original lot. [P12](../../16-tasks/foundation/P12.md) owns the later costing policy and financial reconciliation.

## Managed trial issues · v0.1.89

After the first managed trial at a site, open **Recipes → Trials** and select **Issue or reconcile materials** on the exact batch. Follow the [practice guide](../06-recipes/trials.md). The frozen recipe needs a verified material code and compatible measurement. The operator must be the assigned chef with both duties. A free-text label cannot issue more stock at that site. Old confirmation IDs remain retryable. The Owner can review a previous unlinked issue individually while the batch is eligible. A link moves no quantity. Close every issue before positive safety clearance. Subsequent returns and disposal stay in the Inventory history, including on abandoned runs.
