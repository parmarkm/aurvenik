# PUR-001 · From a request to stock

Open **Workspaces → Inventory management**. A purchase indent is an internal request. A quotation records an offer. An issued purchase order (PO) records what the business agreed to buy. Stock and the supplier balance change together only when someone checks and posts a delivery against an invoice.

[Purchasing on desktop](../../05-ux-design/counter/purchasing.png) · [Purchasing on a phone](../../05-ux-design/counter/purchasing-mobile.png) · [Price movement chart](../../05-ux-design/counter/price-movement.png)

## Goods received before the bill

Use [Site stock](../08-inventory/site-stock.md) to record the delivery against its order and match the bill later. Order status follows physical acceptance. The unbilled amount remains open even when the order was fully delivered. The immediate bill exercise below assumes the delivery has never been entered. Use one route per delivery.

## Try the bundled PDFs

On a practice counter, open **Purchasing → Read document**. Select the matching document type and choose a file from `docs/10-modules/09-purchasing/examples`.

| File | Expected result |
| --- | --- |
| [Indent](examples/indent.pdf) | Wheat flour 2,000 g and Bread bag 20 units |
| [Quotation](examples/quote.pdf) | City Mill, CM-Q100, ₹250 before tax and ₹10 tax |
| [Purchase order](examples/order.pdf) | The same two lines and ₹260 total, with the original reference in Notes |
| [Supplier invoice](examples/invoice.pdf) | City Mill, CM-TEST, ₹260 including tax |

You can open and cancel all four drafts without changing stock. If practising the full chain, register City Mill, link the quotation to the indent, link the order to the quotation, then select the open PO on the invoice. Issue one PO only. Each confirmed indent and PO receives a new internal number. The PDFs are a separate example from the partial delivery exercise below.

## Run a practice purchase

Use `pnpm dev:demo` with a practice account. Keep live supplier paperwork and real payments outside this exercise. Enter amounts in rupees for the **whole line** before tax, then the tax for that line. Use the document numbers shown on your counter in prompts.

| Step | Screen path | Example inventory prompt | Check before proceeding |
| --- | --- | --- | --- |
| Register a supplier | Suppliers → Add supplier | Add supplier City Mill | Check the name, phone, email, address and optional GSTIN. Review and confirm. |
| Request supplies | Purchasing → Indents → New indent | Create indent for 2 kg of Wheat flour | Confirm 2,000 g. Record the date needed if known. |
| Compare offers | Open the indent → Add quotation | New quotation from City Mill for IND-2 | Enter the supplier's quote number and date, optional validity, ₹200 net and ₹10 tax. Add a second supplier’s offer to the same indent to compare totals including tax. |
| Issue a PO | View quotation → Create PO | Create PO from Q-3 | Review supplier, exact agreed lines, notes and delivery date. Issue and print if needed. Send it to the supplier separately. |
| Receive part | Purchase orders → open PO → Receive invoice | Receive invoice for PO-4 | Change to 750 g, ₹75 net, ₹3.75 tax. Enter invoice CM-01, date, lot and expiry as applicable. Review and post the bill after checking the goods. |
| Receive the balance | Purchase bills → Read invoice | Read invoice | Import or type CM-02 for 1,250 g. Match the open PO. Check ₹150 net and ₹7.50 tax. This exceeds the agreed rate, so confirm the difference only if correct. |
| Investigate costs | Price movement → Wheat flour | Show prices for Wheat flour from City Mill | Compare ₹100/kg and ₹120/kg on the two invoices. Use different dates to see two chart points. Open an invoice from the table and follow its PO. |
| Check the supplier | Suppliers → City Mill | Show supplier City Mill | See both deliveries, ₹236.25 due before payments and credits, and the PO marked received. |

The two deliveries add 2,000 g in all. Use **Material stock → Wheat flour** to verify the lots and subsequent [production or recipe usage](../08-inventory/materials-workspace.md). The same flow supports packaging in whole units. For a finished item bought for resale, use **Receive products → Receive resale product** at the outlet. The owner can use **Batches → Receive resale product**.

## Day-to-day rules

- **Bakery, Executive Chef and Owner** can read purchasing information, raise indents, capture quotations, accept invoices and review price reports. **Executive Chef and Owner** can also manage suppliers, issue POs and close documents with a reason. Only the **Owner** records payments and price credits. Supplier returns require an Executive Chef or Owner. The activity log identifies the operator.
- **Suppliers** includes historical bill names. Register an existing name to keep the link. The name is fixed after registration. Deactivate instead of deleting. A deactivated supplier remains in history and cannot supply a new invoice until reactivated. Direct bills for unregistered suppliers remain available.
- **From low stock** suggests the measured shortfall to each reorder threshold, subtracting pending indent and PO quantities. Check the quantities before confirming. Use a new indent if an existing order is no longer sufficient. There is no automatic buying.
- A linked quote covers the full indent. A linked PO uses the agreed quote terms. An indent can result in one order. Closed or already ordered requests cannot be used twice. Expired offers are ineligible. Direct quotations and POs are available. **Close PO** cancels only undelivered quantities. A return does not reopen the PO.
- For a partial delivery remove missing lines and correct the amounts for the quantities delivered. Each posted supplier invoice needs a unique number for that supplier. Combine multiple lots under the same invoice. Unmatched codes, expired goods and excess quantities on linked orders block posting. The system records acknowledgement of price and tax changes. Direct purchases do not consume a PO balance. Avoid recording the same goods as both a quick receipt and an invoice.
- A lost response leaves the confirmed request available for retry in the same account and tab. Reuse **Retry** to avoid duplicating the transaction. After closing a tab check history before starting again.
- The chart uses daily, quantity-weighted pre-tax rates from posted invoices. It shows rupees per kg for ingredients and per unit for packaging. Quoted rates, unpriced receipts, tax, returns and later credits are excluded. Daily prices are distinct from inventory valuation.

## Read a document locally

Choose **Purchasing → Read document** or **Purchase bills → Read invoice**. Select the document type. Upload a PDF, JPEG or PNG, take a photo on a supported phone, or paste text. PDFs with selectable text use PDF.js. Image pages and photographs use the bundled English Tesseract reader. Use an unlocked file up to 12 MB, up to 10 PDF pages, or a photo up to 25 megapixels. Convert HEIC to JPEG first.

Check the extracted text against the original before opening the editable draft. Correct unmatched names, quantity units, dates, missing rows and tax amounts. Clear text with one material per row works best. For example, paste this invoice and use **Match purchase order** to assign an outstanding order.

```text
Supplier: City Mill
Invoice: CM-02
Date: 03/01/2025
Wheat flour 1.25 kg Amount 150 Tax 7.50
Grand Total: 157.50
```

Dates use day/month/year or ISO format. The parser matches catalogue names, material codes or supplier GTINs. Weigh liquids in grams. Scans, handwriting and unusual tables can produce wrong or missing fields. Check the original even when there are no warnings. Original files and raw text are processed locally and are not archived. Only the reviewed business fields are posted. No supplier message or payment is sent.

## Engineering handoff

| Task | Owned contract and scope | Retry and stop condition |
| --- | --- | --- |
| PUR-001A | Supplier profiles in `shared/procurement.ts` and `web/materials/suppliers`. The previous profile ID guards edits. | Stale edits conflict. History and existing bill links survive deactivation. |
| PUR-001B | Indent, quote, order and close commands via `PUT /api/materials/procurement` and `server/store/procurement`. | Replaying an actor and identical operation ID returns the saved result. Concurrent issuance leaves one order and zero stock entries. |
| PUR-001C | Optional PO ID and variance acknowledgement on the existing `PUT /api/materials/bills`. Posting, stock, audit and duplicate checks share one transaction. | Repeated acceptance adds stock once. Two lots cannot exceed the remaining balance. |
| PUR-001D | Read-only `web/materials/prices`, using the bills in the material book. | A repeat read with the same filters returns the same table and chart. |
| PUR-001E | `web/materials/documents` and `shared/purchaseDocument.ts` extract editable proposals only. | Retry, cancellation, a failed file or a repeated prompt leaves stock unchanged. Manual work remains available. |

Run `pnpm exec vitest run procurement purchaseDocument web/materials`, then `pnpm build` and `pnpm exec playwright test tests/procurement.spec.ts tests/document-reader.spec.ts tests/material-ledger.spec.ts`. Verify a local supplier layout, camera and printer before a live rollout.
