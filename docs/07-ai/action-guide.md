# Ask AI · Examples and permissions

Use **Ask AI → Browse prompts by workspace**. Select an example and adapt the product, dates and quantities. This reference uses 20 December 2026 for relative dates. A sample can require an existing record or an enabled model.

A read shows an answer or opens the matching records. A review prepares a change for checking. A manual entry opens the relevant controls. File selection, evidence, payments, signatures and final approval stay with the operator. The server rechecks permissions and the current data.

The access column identifies roles that can start this request. The selected record can impose further restrictions. [Operating notes](operation-coverage.md) · [Verification](../18-progress/p02a-evidence.md)

## Reports

Try “Show details” after a summary. Ask “Next page”, “Previous page” or “Refresh” to recheck current figures. Only the dashboard offers optional model ranking when multiple issues are present.

| Ask | Access |
| --- | --- |
| Summarize dashboard | All signed-in staff |
| Summarize batches | All signed-in staff |
| Summarize transfers | All signed-in staff |
| Summarize expiry | All signed-in staff |
| Summarize waste | All signed-in staff |
| Summarize purchased products | All signed-in staff |
| Summarize sales | Owner, Café, Barista |
| Summarize orders | Owner, Café, Barista |
| Summarize held orders | Owner, Café, Barista |
| Summarize night close | Owner, Café, Barista |
| Summarize shortages | Owner, Café, Barista |
| Summarize recipes | Owner, Executive Chef, Bakery |
| Summarize materials | Owner, Executive Chef, Bakery |
| Summarize inventory | Owner, Executive Chef, Bakery |
| Summarize suppliers | Owner, Executive Chef, Bakery |
| Summarize procurement | Owner, Executive Chef, Bakery |
| Summarize purchase bills | Owner, Executive Chef, Bakery |
| Summarize payables | Owner, Executive Chef, Bakery |
| Summarize supplier settlements | Owner, Executive Chef, Bakery |
| Summarize planning calendar | Owner, Executive Chef, Bakery |
| Summarize forecast | Owner, Executive Chef, Bakery |
| Summarize books | Owner |
| Summarize company | Owner |
| Summarize sites | Owner |
| Summarize registrations | Owner |
| Summarize menu | Owner |
| Summarize staff | Owner |
| Summarize activity | Owner |
| Summarize general settings | Owner |
| Summarize receipt settings | Owner |
| Summarize branding | Owner |
| Summarize ai settings | Owner |

## Counter · membership

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Find a member for this order. | local | read | Owner, Café, Barista | `counter.member` |
| Verify membership for this order. | local | read | Owner, Café, Barista | `counter.member` |
| Show this order’s member discount. | local | read | Owner, Café, Barista | `counter.member.discount` |

## Counter · pickups

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Start a pickup booking for two loaves | local | review | Owner, Café, Barista | `pickups.book` |
| Review this pickup booking | local | review | Owner, Café, Barista | `pickups.review` |
| Did my last pickup booking save? | local | read | Owner, Café, Barista | `pickups.recover` |
| Fulfil pickup B12 | local | review | Owner, Café, Barista | `pickups.fulfil` |
| Cancel pickup B12 | local | review | Owner, Café, Barista | `pickups.cancel` |
| Can I hand over pre-order 12? | local | read | Authorize pickup at the assigned outlet | `pickups.pickup` |
| Record handover for pre-order B12 | local | review | Authorize pickup at the assigned outlet | `pickups.handover` |

## Settings · preorderSettings

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Show pre-order settings for my outlet | local | read | Owner | `preorderSettings.open` |
| Make postal PIN optional for pickup bookings | local | review | Owner | `preorderSettings.field` |
| Prepare a change to allow Barista final billing at this outlet | local | review | Owner | `preorderSettings.grant` |

## Settings · otp

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Open OTP settings | local | read | Owner | `otp.open` |
| Enable customer OTP | local | review | Owner | `otp.enable` |
| Configure OTP gateway | local | manual | Owner | `otp.configure` |
| Disable customer OTP | local | review | Owner | `otp.disable` |

## Settings · upiSandbox

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Open sandbox UPI simulator | local | review | Owner | `upiSandbox.open` |

## Settings · paymentSettings

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Open payment settings | local | read | Owner | `paymentSettings.open` |
| Enable demand drafts | local | review | Owner | `paymentSettings.drafts` |
| Test simulated payment gateway | local | review | Owner | `paymentSettings.test` |

## Books · demandDrafts

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Show demand drafts | local | read | Owner | `demandDrafts.list` |
| Record demand draft for invoice TI/26/000001 | local | review | Owner | `demandDrafts.receive` |
| Review demand draft clearance | local | review | Owner | `demandDrafts.clear` |
| Review demand draft return | local | review | Owner | `demandDrafts.return` |

## Counter · saleReturns

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Show sale returns | local | read | Owner, Café, Barista | `saleReturns.list` |
| Show sale return for receipt 12 | local | read | Owner, Café, Barista | `saleReturns.lookup` |
| Review the reversal for receipt 12 | local | review | Owner | `saleReturns.approve` |
| Record refund for receipt 12 | local | review | Owner, Café, Barista | `saleReturns.record` |

## Counter · refunds

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Show pre-order refunds | local | read | Owner, Executive Chef, Café, Barista | `refunds.list` |
| Approve advance refund for pre-order B12 | local | review | Owner, Executive Chef | `refunds.approve` |
| Record advance refund for pre-order B12 | local | review | Owner, Café, Barista | `refunds.record` |

## Counter · advances

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Show pre-order advances | local | read | Owner, Café, Barista | `advances.list` |
| Record a ₹200 advance for pre-order 12 | local | review | Owner, Café, Barista | `advances.receive` |

## Books · billing

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Check whether I can issue this order. | local | review | Owner | `billing.readiness` |
| Open billing | local | read | Owner | `billing.overview` |
| Show open pre-orders | local | read | Owner | `billing.preorders` |
| Show customer receivables | local | read | Owner | `billing.receivables` |
| Configure billing terms | local | review | Owner | `billing.setup` |
| Configure POS billing | local | review | Owner | `billing.setup` |
| Show POS billing status | local | read | Owner | `billing.setup` |
| Pause automatic billing | local | review | Owner | `billing.setup` |
| Prepare this wholesale invoice | local | review | Owner | `billing.issue` |
| Prepare a retail invoice for 2 Cappuccino | local | review | Owner | `billing.issue` |
| Show unbilled counter receipts | local | review | Owner | `billing.receipt` |
| Prepare invoice for receipt 1 | local | review | Owner | `billing.receipt` |
| Prepare a pre-order | local | review | Owner | `billing.preorder` |
| Fulfil pre-order 2 | local | review | Owner | `billing.fulfil` |
| Cancel pre-order 2 | local | review | Owner | `billing.cancel` |
| Prepare credit note for billing document 3 line 1 amount ₹10 | local | review | Owner | `billing.credit` |
| Prepare debit note for billing document 3 | local | review | Owner | `billing.debit` |
| Reprint billing document 3 | local | read | Owner | `billing.reprint` |

## Counter · customers

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Find this consenting customer | local | read | Owner, Café, Barista | `customers.find` |
| Add a customer | local | review | Owner, Café, Barista | `customers.create` |
| Edit customer | local | review | Owner, Café, Barista | `customers.edit` |
| Review customer permissions | local | review | Owner, Café, Barista | `customers.permissions` |
| Show customer order history | local | read | Owner, Café, Barista | `customers.history` |
| Verify customer phone | local | manual | Owner, Café, Barista | `customers.verify` |
| Review customer erasure | local | manual | Owner | `customers.erase` |
| Link customer to this order | local | review | Owner, Café, Barista | `customers.link` |
| Continue as walk-in | local | review | Owner, Café, Barista | `customers.unlink` |

## Books · tax

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Show GST rules | local | read | Owner | `tax.rules` |
| Add GST rule | local | review | Owner | `tax.add` |
| Add sale GST rule for BREAD at CAF retail HSN 1905 5% from 2026-04-01 through 2027-03-31 | local | review | Owner | `tax.add` |
| Add sale GST rule for Coffee at CAF cafe restaurant SAC 996331 5% from 2026-04-01 through 2027-03-31 | local | review | Owner | `tax.add` |
| Replace GST rule #1 from 2026-07-01 at 8% | local | review | Owner | `tax.replace` |
| Explain the tax on this order | local | read | Owner | `tax.order` |
| Check sale GST at CAF retail on 2026-05-01 for BREAD ₹105 inclusive goods delivery 27 | local | review | Owner | `tax.check` |
| Check sale GST at CAF cafe on 2026-05-01 for Coffee ₹100 exclusive restaurant performance 27 + BREAD ₹105 inclusive goods delivery 27 activity retail | local | review | Owner | `tax.check` |
| Check purchase GST | local | review | Owner | `tax.check` |
| Check purchase GST at BAK bakery on 2026-05-01 for ING-0001 ₹1000 exclusive goods delivery 27 | local | review | Owner | `tax.check` |
| Check transfer GST from BAK to CAF on 2026-05-01 | local | review | Owner | `tax.check` |
| Show GST history | local | read | Owner | `tax.history` |
| Explain GST check #2 | local | read | Owner | `tax.explain` |

## Books · books

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Show chart of accounts | local | read | Owner | `books.chart` |
| Add asset account 1100 Bank | local | review | Owner | `books.account` |
| Add equity account 3000 Capital | local | review | Owner | `books.account` |
| Show accounting periods | local | read | Owner | `books.periods` |
| Open accounting period from 2026-04-01 to 2026-04-30 | local | review | Owner | `books.period` |
| Show books history | local | read | Owner | `books.history` |
| Show book entries | local | read | Owner | `books.entries` |
| Open balances on 2026-04-01 debit 1100 1000 credit 3000 1000 | local | review | Owner | `books.opening` |
| Create journal on 2026-04-06 debit 5000 125.50 credit 1100 125.50 | local | review | Owner | `books.journal` |
| Reverse entry 6 | local | review | Owner | `books.reverse` |
| Lock accounting period starting 2026-04-01 | local | review | Owner | `books.lock` |
| Show the opening trial balance | local | read | Owner | `books.trial` |
| Show trial balance for period starting 2026-04-01 | local | read | Owner | `books.trial` |
| Explain ledger account 1100 for period starting 2026-04-01 | local | read | Owner | `books.trial` |
| Create journal on 2026-04-06 debit 5000 125.50 debit 5010 25 credit 1100 150.50 narration Supplies | local | review | Owner | `books.journal` |
| Reverse entry 6 on 2026-04-07 reason Duplicate | local | review | Owner | `books.reverse` |
| Lock accounting period starting 2026-04-01 reason Checked | local | review | Owner | `books.lock` |

## Books · payables

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Open payables | local | read | Owner | `payables.overview` |
| Show payables and ITC | local | read | Owner | `payables.overview` |
| How much do we owe this supplier and how much tax is pending? | local | read | Owner | `payables.statement` |
| How much do we owe City Mill and how much tax is pending? | local | read | Owner | `payables.statement` |
| Show supplier statement for City Mill | local | read | Owner | `payables.statement` |
| Show unbilled deliveries | local | read | Owner | `payables.unbilled` |
| Show pending ITC | local | read | Owner | `payables.itc` |
| Show payables history | local | read | Owner | `payables.history` |
| Set up payable accounts | local | review | Owner | `payables.setup` |
| Accrue delivery DN-01 | local | review | Owner | `payables.accrue` |
| Post supplier invoice CM-01 | local | review | Owner | `payables.postBill` |
| Record payment for invoice CM-01 amount ₹200 | local | review | Owner | `payables.payment` |
| Record payment for invoice CM-01 amount ₹200 on 2026-12-20 | local | review | Owner | `payables.payment` |
| Record supplier advance for City Mill amount ₹100 | local | review | Owner | `payables.advance` |
| Apply supplier advance to invoice CM-01 | local | review | Owner | `payables.applyAdvance` |
| Record credit note for invoice CM-01 | local | review | Owner | `payables.credit` |
| Record debit note for invoice CM-01 | local | review | Owner | `payables.debit` |
| Return goods for invoice CM-01 line 1 | local | review | Owner | `payables.return` |
| Review ITC for invoice CM-01 line 1 | local | review | Owner | `payables.reviewITC` |
| Claim ITC for invoice CM-01 line 1 | local | review | Owner | `payables.claimITC` |
| Reverse ITC for invoice CM-01 line 1 | local | review | Owner | `payables.reverseITC` |
| Reclaim ITC for invoice CM-01 line 1 | local | review | Owner | `payables.reclaimITC` |

## Settings · profile

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Show company profile | local | read | Owner | `profile.show.details` |
| Set company abbreviation to EFP | local | review | Owner | `profile.details` |
| Set company financial year start to April | local | review | Owner | `profile.details` |
| Show company contacts | local | read | Owner | `profile.show.contacts` |
| Set company phone to 9876543210 | local | review | Owner | `profile.contacts` |
| Add director Asha Rao | local | review | Owner | `profile.directors` |
| Show directors | local | read | Owner | `profile.show.directors` |
| Edit director | local | read | Owner | `profile.show.directors` |
| Show authorised signatories | local | read | Owner | `profile.show.directors` |
| Show all company registrations | local | read | Owner | `profile.show.licences` |
| Show company licences | local | read | Owner | `profile.show.licences` |
| Add licence | local | review | Owner | `profile.licences` |
| Add FSSAI licence | local | review | Owner | `profile.licences` |
| Which GSTIN applies to the bakery? | local | read | Owner | `profile.show.licences` |
| Which licences are expiring in the next 60 days? | local | read | Owner | `profile.show.licences` |
| Identify missing statutory information in our company profile | local | read | Owner | `profile.show.licences` |
| Add bank account | local | review | Owner | `profile.banks` |
| Show company bank accounts | local | read | Owner | `profile.show.banks` |
| Show company documents | local | read | Owner | `profile.show.documents` |
| Add company document | local | review | Owner | `profile.documents` |
| Extract the company details from this incorporation certificate | local | read | Owner | `profile.extract` |
| Add director signature | local | review | Owner | `profile.documents` |
| Add payment QR | local | review | Owner | `profile.documents` |
| Add company logo | local | review | Owner | `profile.documents` |
| Add company seal | local | review | Owner | `profile.documents` |
| Add EPFO licence | local | review | Owner | `profile.licences` |
| Add company document Board resolution | local | review | Owner | `profile.documents` |
| Clear company alternate phone | local | review | Owner | `profile.contacts` |

## Inventory management · procurement

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Show suppliers | local | read | Owner, Executive Chef, Bakery | `procurement.suppliers` |
| Add supplier City Mill | local | review | Owner, Executive Chef | `procurement.supplier` |
| Show supplier City Mill | local | read | Owner, Executive Chef, Bakery | `procurement.suppliers` |
| Open purchasing | local | read | Owner, Executive Chef, Bakery | `procurement.purchasing` |
| Create indent for 2 kg of Wheat flour | local | review | Owner, Executive Chef, Bakery | `procurement.indent` |
| Create indent for 2 kg of Wheat flour, 5 units of Bread bag | local | review | Owner, Executive Chef, Bakery | `procurement.indent` |
| Create indent for low stock | local | review | Owner, Executive Chef, Bakery | `procurement.low` |
| New quotation from City Mill for IND-2 | local | review | Owner, Executive Chef, Bakery | `procurement.quote` |
| Show purchase orders | local | read | Owner, Executive Chef, Bakery | `procurement.purchasing` |
| Show quotations | local | read | Owner, Executive Chef, Bakery | `procurement.purchasing` |
| Create PO from Q-3 | local | review | Owner, Executive Chef | `procurement.order` |
| Show PO-4 | local | read | Owner, Executive Chef, Bakery | `procurement.show` |
| Receive invoice for PO-4 | local | review | Owner, Executive Chef, Bakery | `procurement.receive` |
| Read invoice | local | manual | Owner, Executive Chef, Bakery | `procurement.document` |
| Show prices for Wheat flour | local | read | Owner, Executive Chef, Bakery | `prices` |
| Edit supplier City Mill | local | review | Owner, Executive Chef | `procurement.supplier` |
| Edit supplier City Mill with GSTIN 29ABCDE1234F1Z1 | local | review | Owner, Executive Chef | `procurement.supplier` |
| Show indents | local | read | Owner, Executive Chef, Bakery | `procurement.purchasing` |
| Add supplier City Mill with contact Priya, lead 2 days, credit 30 days | local | review | Owner, Executive Chef | `procurement.supplier` |
| Record quote from City Mill for 2 kg of Wheat flour at ₹60/kg, 1 kg of Sugar at ₹50/kg | local | review | Owner, Executive Chef, Bakery | `procurement.quote` |
| Create PO to City Mill for 2 kg of Wheat flour at ₹60/kg | local | review | Owner, Executive Chef | `procurement.order` |
| Close PO-1 because supplier cancelled | local | review | Owner, Executive Chef | `procurement.close` |
| Print PO-4 | local | manual | Owner, Executive Chef, Bakery | `procurement.print` |
| Close PO-4 | local | review | Owner, Executive Chef | `procurement.close` |
| Read quotation | local | manual | Owner, Executive Chef, Bakery | `procurement.document` |
| Read indent | local | manual | Owner, Executive Chef, Bakery | `procurement.document` |
| Read purchase order | local | manual | Owner, Executive Chef | `procurement.document` |

## Counter · pricing

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Explain this bill. | local | read | Owner, Café, Barista | `counter.total` |
| Show the GST breakdown. | local | read | Owner, Café, Barista | `counter.total` |

## Settings · company

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Set the legal company to Example Foods Private Limited, a private limited company. | local | review | Owner | `company.create` |
| Link the current trading brand to my company | local | review | Owner | `company.linkBrand` |
| Show which company runs this café | local | read | Owner | `company.showBrand` |
| Add site BAK at Basement in Maharashtra for bakery production | local | review | Owner | `company.addSite` |
| Add site CAF at Ground floor in Maharashtra for café service and retail | local | review | Owner | `company.addSite` |
| Record site BAK as unregistered from 2026-04-01 through 2027-03-31 | local | review | Owner | `company.recordRegistration` |
| Record site BAK as registered with GSTIN 27ABCDE1234F1Z5 from 2026-04-01 through 2027-03-31 | local | review | Owner | `company.recordRegistration` |
| Preview existing record mapping | local | read | Owner | `company.previewMapping` |
| Show existing record mapping | local | read | Owner | `company.previewMapping` |

## Dashboard · dashboard

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Show background intelligence | local | read | Owner, Executive Chef, Bakery | `intelligence` |
| Show dashboard | local | read | All signed-in staff | `dashboard` |
| Show stock in transit | local | read | All signed-in staff | `dashboard` |
| Show requests for bread | local | read | All signed-in staff | `dashboard` |
| Show expiry alerts | local | read | All signed-in staff | `dashboard` |
| Show production status | local | read | All signed-in staff | `dashboard` |

## Dashboard · kitchen

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Show kitchen queue | local | read | Owner, Executive Chef, Bakery, Café, Barista | `kitchen.queue` |
| Show kitchen ticket 12 | local | read | Owner, Executive Chef, Bakery, Café, Barista | `kitchen.ticket` |
| Start preparing kitchen ticket 12 | local | review | Owner, Executive Chef, Bakery | `kitchen.start` |
| Mark kitchen ticket 12 ready | local | review | Owner, Executive Chef, Bakery | `kitchen.ready` |
| Hand off kitchen ticket 12 | local | review | Owner, Café, Barista | `kitchen.handoff` |

## Production · production

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Show forecast accuracy for Cappuccino | local | read | Owner, Executive Chef, Bakery | `productionAdvice` |
| What should I bake today? | local | read | Owner, Executive Chef, Bakery | `productionAdvice` |
| Show production advice for Butter Croissant | local | read | Owner, Executive Chef, Bakery | `productionAdvice` |
| Show production advice for Butter Croissant with a sales target of 14 | local | read | Owner, Executive Chef, Bakery | `productionAdvice` |
| Set batch #1 stage to proofing | local | review | Owner, Executive Chef, Bakery | `production.stage` |
| Record 8 units completed for batch #1, expiry +3 days | local | review | Owner, Executive Chef, Bakery | `production.output` |
| Start batch #1 for 8 units, ready 2026-12-21 16:30 IST | local | review | Owner, Executive Chef, Bakery | `schedule` |
| Print batch label #1 | local | manual | All signed-in staff | `production.label` |
| Start batch 1 for 6 units ready 2026-12-21 08:00 IST, stage Baking because Delivery expected | local | review | Owner, Executive Chef, Bakery | `schedule` |
| Update batch 1 ready 2026-12-21 08:00 IST | local | review | Owner, Executive Chef, Bakery | `schedule` |
| Record 6 units produced for batch 1 expiry +3 days because Delivery expected | local | review | Owner, Executive Chef, Bakery | `production.output` |
| Plan 10 tart packets, mfg today, exp +7 days | model | review | Owner, Executive Chef, Bakery | `batch` |
| Show batch plan #1 | model | read | All signed-in staff | `batch` |
| Print batch plan #1 | model | manual | All signed-in staff | `batch` |

## Transfers · transfers

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Record 8 units completed for batch 1 | local | review | Owner, Executive Chef, Bakery | `transfer.output` |
| Receive products | local | read | Owner, Café, Barista, Receiving helper | `receiving.open` |
| Receive resale product | local | review | Owner, Café, Barista, Receiving helper | `purchase` |
| Receive 6 of item Lime Soda | local | review | Owner, Café, Barista, Receiving helper | `purchase` |
| Receive 6 of barcode 00123456 | local | review | Owner, Café, Barista, Receiving helper | `purchase` |
| Dispatch 7 units from batch 1 | local | review | Owner, Executive Chef, Bakery, Dispatch helper | `transfer.dispatch` |
| Receive 7 units from batch 1 | local | review | Owner, Café, Barista, Receiving helper | `transfer.receive` |
| Request 2 units from bakery batch 1 | local | review | Owner, Café, Barista, Receiving helper | `transfer.request` |
| Show dispatches for batch 1 | local | read | All signed-in staff | `shipment.history` |
| Dispatch pieces 1, 2, 3 from batch 1 | local | review | Owner, Executive Chef, Bakery, Dispatch helper | `shipment.send` |
| Print piece labels for dispatch 1 of batch 1 | local | manual | All signed-in staff | `shipment.labels` |
| Receive pieces 1, 3 from dispatch 1 of batch 1 | local | review | Owner, Café, Barista, Receiving helper | `shipment.receive` |
| Receive 2 units from dispatch 2 of batch 1 | local | review | Owner, Café, Barista, Receiving helper | `shipment.receive` |
| Receive expired piece 2 from dispatch 1 of batch 1 | local | review | Owner, Café, Barista, Receiving helper | `shipment.expired` |
| Return expired piece 2 from dispatch 1 of batch 1 | local | review | Owner, Executive Chef, Bakery, Dispatch helper | `shipment.expired` |
| Receive 4 expired units from batch 1 at outlet | local | review | Owner, Café, Barista, Receiving helper | `stock.expiredTransfer` |
| Return 3 expired units from batch 1 to bakery | local | review | Owner, Executive Chef, Bakery, Dispatch helper | `stock.expiredTransfer` |
| Cancel remaining request #1 for batch 1 | local | review | Owner, Café, Barista, Receiving helper | `stock.cancel` |
| Report 1 unit as bakery waste from batch 1 | local | review | Owner, Executive Chef, Bakery, Dispatch helper | `stock.report` |
| Report 1 unit as outlet waste from batch 1 | local | review | Owner, Café, Barista, Receiving helper | `stock.report` |
| Show pending waste | local | read | All signed-in staff | `stock.pending` |
| Approve waste report #1 for batch 1 | local | review | Owner, Executive Chef | `stock.approve` |
| Reject waste report #1 for batch 1 | local | review | Owner, Executive Chef | `stock.reject` |
| Report 1 unit as waste from batch 1 | local | review | All signed-in staff | `transfer.waste` |
| Report 1 unit as outlet waste from batch 1 because Torn packet | local | review | Owner, Café, Barista, Receiving helper | `stock.report` |
| Receive 6 of item Lime Soda, lot LS-72, mfg 2026-12-01, exp 2027-03-01 | local | review | Owner, Café, Barista, Receiving helper | `purchase` |

## Management · menu

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Edit item Cappuccino | local | review | Owner | `menuStock` |
| Set stock rule for item Lime Soda to bought for resale | local | review | Owner | `menuStock` |
| Edit barcode 200000000002 | local | review | Owner | `menuStock` |
| Set stock rule for barcode 00123456 to bought for resale | local | review | Owner | `menuStock` |
| Show menu items | local | read | Owner | `browse.menu` |
| Show archived menu items | local | read | Owner | `browse.archived` |
| Add Mango Tart in Desserts for ₹95.50 | model | review | Owner | `menu` |
| Set Tea to ₹50 | model | review | Owner | `menu` |
| Rename Tea to Masala Tea | model | review | Owner | `menu` |
| Move Tea to category Drinks | model | review | Owner | `menu` |
| Archive Tea | model | review | Owner | `menu` |
| Restore Tea | model | review | Owner | `menu` |
| Assign barcode 00123456 to Tea | model | review | Owner | `menu` |
| Remove barcode from Tea | model | review | Owner | `menu` |

## Settings · settings

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Open AI settings | local | manual | Owner | `settings.open` |
| Set business name to Nu’Ark | local | review | Owner | `settings.businessName` |
| Set business address to 3 Main Road | local | review | Owner | `settings.address` |
| Set default order type to Takeaway | local | review | Owner | `settings.defaultService` |
| Set receipt footer to Thank you | local | review | Owner | `settings.footer` |
| Hide contact details on receipts | local | review | Owner | `settings.showContact` |
| Preview A4 invoice | local | read | Owner | `settings.preview` |
| Upload secondary logo | local | manual | Owner | `settings.uploadLogo` |
| Remove primary logo | local | review | Owner | `settings.removeLogo` |
| Open general settings | local | read | Owner | `settings.open` |
| Open POS settings | local | read | Owner | `settings.open` |
| Open receipt settings | local | read | Owner | `settings.open` |
| Open branding settings | local | read | Owner | `settings.open` |
| Set business phone to 123456 | local | review | Owner | `settings.phone` |
| Preview thermal receipt | local | read | Owner | `settings.preview` |
| Disable AI | local | manual | Owner | `settings.open` |
| Test AI connection | local | manual | Owner | `settings.open` |
| Test AI model | local | manual | Owner | `settings.open` |
| Test AI workflows | local | manual | Owner | `settings.open` |
| Use the NuArk preset | model | review | Owner | `branding` |
| Preview the stationery invoice template | model | review | Owner | `branding` |
| Set print font to DM Sans | model | review | Owner | `branding` |
| Set invoice accent to #A7B89A | model | review | Owner | `branding` |

## Management · staff

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Show activity log | local | read | Owner | `activity` |
| Show activity for batch 1 | local | read | Owner | `activity` |
| Show activity for receipt 1 | local | read | Owner | `activity` |
| Show activity by sam | local | read | Owner | `activity` |
| Show staff | local | read | Owner | `staff.open` |
| Create barista sam | local | review | Owner | `staff.create` |
| Change role of sam to Bakery | local | review | Owner | `staff.role` |
| Disable staff sam | local | review | Owner | `staff.disable` |
| Reset password for sam | local | review | Owner | `staff.reset` |
| Enable staff sam | local | review | Owner | `staff.enable` |
| Show staff permissions for sam | local | read | Owner | `staff.open` |
| Deactivate staff sam | local | review | Owner | `staff.disable` |
| Reactivate staff sam | local | review | Owner | `staff.enable` |

## Management · workforce

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Show employees | local | read | Owner | `workforce.list` |
| Show access for employee E01 | local | read | Owner | `workforce.access` |
| Show employee history | local | read | Owner | `workforce.history` |
| Map bakery BAK and outlet CAF | local | review | Owner | `workforce.mapping` |
| Add employee E01 named Asha Rao as Pastry chef | local | review | Owner | `workforce.add` |
| Edit employee E01 | local | review | Owner | `workforce.edit` |
| Link employee E01 to chef | local | review | Owner | `workforce.link` |
| Set duties for employee E01 to bakery review and dispatch | local | review | Owner | `workforce.assign` |
| Enable recipe trials for employee E01 | local | review | Owner | `workforce.assign` |
| Disable recipe trials for employee E01 | local | review | Owner | `workforce.assign` |
| Set duties for employee E01 to none | local | review | Owner | `workforce.assign` |
| Retire employee E01 | local | review | Owner | `workforce.retire` |
| Restore employee E01 | local | review | Owner | `workforce.restore` |

## Inventory management · planning

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Show stock alerts | local | read | Owner, Executive Chef, Bakery | `alerts` |
| What will run out? | local | read | Owner, Executive Chef, Bakery | `alerts` |
| What should I order today? | local | read | Owner, Executive Chef, Bakery | `alerts` |
| Show forecast for Wheat flour | local | read | Owner, Executive Chef, Bakery | `alerts` |
| Show expiring materials | local | read | Owner, Executive Chef, Bakery | `alerts` |
| Show expensive materials | local | read | Owner, Executive Chef, Bakery | `alerts` |
| Show suppliers with credit | local | read | Owner, Executive Chef, Bakery | `alerts` |
| Show festival risks | local | read | Owner, Executive Chef, Bakery | `alerts` |
| Open festival calendar | local | read | Owner, Executive Chef, Bakery | `alerts` |
| Create indent from forecast | local | review | Owner, Executive Chef, Bakery | `alerts` |
| Add festival Diwali from 2026-11-08 to 2026-11-12 | local | review | Owner, Executive Chef | `alerts` |
| Change season Monsoon starting 2026-06-01 to 2026-06-03 through 2026-09-01 | local | review | Owner, Executive Chef | `alerts` |
| Remove festival Diwali starting 2026-11-08 | local | review | Owner, Executive Chef | `alerts` |
| Create indent from forecast for 2026-12-21 | local | review | Owner, Executive Chef, Bakery | `alerts` |

## Inventory management · inventory

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Open inventory management | local | read | Owner, Executive Chef, Bakery | `inventory.show` |
| Receive materials | local | review | Owner, Executive Chef, Bakery | `materials.receive` |
| Show material catalogue | local | read | Owner, Executive Chef, Bakery | `materials.catalog` |
| Add ingredient Malted flour | local | review | Owner, Executive Chef, Bakery | `materials.add` |
| Add packaging Pastry sleeve | local | review | Owner, Executive Chef, Bakery | `materials.add` |
| Show stock of Wheat flour | local | read | Owner, Executive Chef, Bakery | `materials.view` |
| Trace material ING-0001 | local | read | Owner, Executive Chef, Bakery | `materials.view` |
| Edit material ING-0001 | local | review | Owner, Executive Chef, Bakery | `materials.edit` |
| Show low stock materials | local | read | Owner, Executive Chef, Bakery | `materials.low` |
| Show expired materials | local | read | Owner, Executive Chef, Bakery | `materials.expired` |
| New purchase bill from City Mill invoice CM-01 | local | review | Owner, Executive Chef, Bakery | `materials.bills` |
| Show purchase bills | local | read | Owner, Executive Chef, Bakery | `materials.bills` |
| Print purchase bill CM-01 | local | manual | Owner, Executive Chef, Bakery | `materials.bills` |
| Receive 2 kg of Wheat flour | local | review | Owner, Executive Chef, Bakery | `receipt` |
| Issue 50 g of Wheat flour because test bake | local | review | Owner, Executive Chef, Bakery | `materials.issue` |
| Show supplier balances | local | read | Owner, Executive Chef, Bakery | `materials.bills` |
| Record payment for purchase bill CM-01 | local | review | Owner | `materials.bills` |
| Record credit note for purchase bill CM-01 | local | review | Owner | `materials.bills` |
| Return stock for purchase bill CM-01 | local | review | Owner, Executive Chef | `materials.bills` |
| Receive 500 g of Wheat flour | local | review | Owner, Executive Chef, Bakery | `receipt` |
| Receive 10 units of Bread bag | local | review | Owner, Executive Chef, Bakery | `receipt` |
| Show material stock | local | read | Owner, Executive Chef, Bakery | `inventory.show` |
| Show material history | local | read | Owner, Executive Chef, Bakery | `inventory.show` |
| Count 100 g of Wheat flour because shift check | local | review | Owner, Executive Chef, Bakery | `inventory.count` |
| Dispose 1 unit of Bread bag because torn | local | review | Owner, Executive Chef, Bakery | `inventory.dispose` |
| Dispose 501 mg of Wheat flour because expired | local | review | Owner, Executive Chef, Bakery | `inventory.dispose` |
| Approve packaging Bread bag | local | review | Owner, Executive Chef | `inventory.approve` |
| Reject ingredient Wheat flour | local | review | Owner, Executive Chef | `inventory.reject` |
| Record supplier invoice from Grain Mill number CM-01 dated 2026-12-18 for 2 kg of Wheat flour at ₹60/kg plus ₹5 tax lot A1 expiry 2026-12-31 | local | review | Owner, Executive Chef, Bakery | `materials.bills` |
| Record payment for purchase bill CM-01 from Grain Mill amount ₹100 on 2026-12-19 reference PAY-1 | local | review | Owner | `materials.bills` |
| Record credit note for purchase bill CM-01 amount ₹5 on 2026-12-19 reference CN-1 because price correction | local | review | Owner | `materials.bills` |
| Return stock for purchase bill CM-01 lot A1 quantity 100 on 2026-12-19 reference RET-1 because damaged | local | review | Owner, Executive Chef | `materials.bills` |
| Add ingredient Malted flour, category Flours, code ING-MALT, HSN 1101, GTIN 4006381333931, reorder 500 g, lead 2 days, shelf life 30 days, cover 7 days, safety 1 day | local | review | Owner, Executive Chef, Bakery | `materials.add` |
| Edit material ING-0001, reorder 500 g, lead 2 days, clear safety | local | review | Owner, Executive Chef, Bakery | `materials.edit` |
| Add packaging Pastry sleeve, category Wraps, reorder 50 units | local | review | Owner, Executive Chef, Bakery | `materials.add` |

## Inventory management · supply

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Show site stock | local | read | Owner, Executive Chef, Bakery | `supply.stock` |
| Show site stock for ING-0001 at BAK | local | read | Owner, Executive Chef, Bakery | `supply.stock` |
| Set purchase defaults for ING-0001 | local | review | Owner, Executive Chef, Bakery | `supply.spec` |
| Calculate gross pick for 111 g of ING-0001 at BAK | local | read | Owner, Executive Chef, Bakery | `supply.pick` |
| Receive a delivery | local | review | Owner, Executive Chef, Bakery | `supply.delivery` |
| Receive 10 kg of ING-0001 delivery DN-1 at BAK | local | review | Owner, Executive Chef, Bakery | `supply.delivery` |
| Match a supplier invoice | local | review | Owner, Executive Chef, Bakery | `supply.invoice` |
| Match invoice CM-01 to delivery DN-1 at BAK | local | review | Owner, Executive Chef, Bakery | `supply.invoice` |
| Show delivery evidence DN-1 at BAK | local | manual | Owner, Executive Chef, Bakery | `supply.file` |
| Show invoice evidence CM-01 at BAK | local | manual | Owner, Executive Chef, Bakery | `supply.file` |
| Issue materials for trial | local | review | Owner, Executive Chef, Bakery | `supply.issue` |
| Issue 0.5 g of ING-0001 for trial RUN-1 at BAK | local | review | Owner, Executive Chef, Bakery | `supply.issue` |
| Reconcile a trial | local | review | Owner, Executive Chef, Bakery | `supply.reconcile` |
| Reconcile trial RUN-1 at BAK | local | review | Owner, Executive Chef, Bakery | `supply.reconcile` |

## Production · recipes

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Show the sale review for Cappuccino | local | read | Owner, Executive Chef, Bakery | `saleRecipe.review` |
| Prepare Cappuccino for sale approval | local | review | Owner | `saleRecipe.approve` |
| Review withdrawing Cappuccino from sale | local | review | Owner | `saleRecipe.withdraw` |
| Show recipe for Pineapple Cake | local | read | Owner, Executive Chef, Bakery | `browse.recipe` |
| Set recipe yield for Sourdough Loaf to 10 units | local | review | Owner, Executive Chef, Bakery | `yield` |
| Set packaging for Sourdough Loaf to 1 Bread bag per unit | local | review | Owner, Executive Chef, Bakery | `packaging.set` |
| Remove packaging for Sourdough Loaf | local | review | Owner, Executive Chef, Bakery | `packaging.clear` |
| Remove Bread bag from packaging for Sourdough Loaf | local | review | Owner, Executive Chef, Bakery | `packaging.remove` |
| Generate a recipe for Butter Croissant for 6 units | model | review | Owner, Executive Chef, Bakery | `recipe` |
| Change egg from 250 g to 300 g in Pineapple Cake recipe | model | review | Owner, Executive Chef, Bakery | `recipe` |

## Production · trials

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Check my R04 upload | local | manual | Owner, Executive Chef, Bakery | `trials.previewReference` |
| Prepare F01 for import | local | review | Owner, Executive Chef | `trials.commitReference` |
| Open the F01 cream instructions | local | read | Owner, Executive Chef, Bakery | `trials.getReference` |
| Start an eggless 500 g draft | local | review | Owner, Executive Chef, Bakery | `trials.saveDraft` |
| Show raw requirements for NAF01V5 | local | read | Owner, Executive Chef, Bakery | `trials.previewPick` |
| Review the L01 equipment programme | local | review | Owner, Executive Chef, Bakery | `trials.saveProgramme` |
| Add a picture to this step | local | manual | Owner, Executive Chef, Bakery | `trials.attachEvidence` |
| Prepare a T01 control for NAF01V5 | local | review | Owner, Executive Chef, Bakery | `trials.startTrial` |
| Open trial materials for V005 | local | read | Owner, Executive Chef, Bakery | `trials.linkTrialIssue` |
| Match a prior trial issue | local | review | Owner | `trials.linkTrialIssue` |
| Open the timed cream check | local | manual | Owner, Executive Chef, Bakery | `trials.recordObservation` |
| Open trial worksheets | local | manual | Owner, Executive Chef, Bakery | `trials.recordObservation` |
| Open safety clearance for this trial | local | manual | Owner, Executive Chef | `trials.recordObservation` |
| Open trial costs | local | manual | Owner, Executive Chef, Bakery | `trials.recordObservation` |
| Record a failed check and propose a correction | local | review | Owner, Executive Chef, Bakery | `trials.recordDecision` |
| Repeat V005 at full load | local | review | Owner, Executive Chef, Bakery | `trials.forkTrial` |
| Explain whether B qualifies for a repeat | local | read | Owner, Executive Chef | `trials.evaluatePanel` |
| Review paired votes for A and B | local | manual | Owner, Executive Chef | `trials.evaluatePanel` |
| Compare both C02 sizes | local | read | Owner, Executive Chef | `trials.comparePortions` |
| Review C02 portion comparison | local | manual | Owner, Executive Chef | `trials.comparePortions` |
| What blocks kitchen approval? | local | review | Owner, Executive Chef | `trials.prepareSop` |
| Open quality review for this version | local | manual | Owner, Executive Chef | `trials.signReview` |
| Prepare V005 for production approval | local | review | Owner | `trials.promoteTrial` |
| Show the current SOP for NAF01V5 | local | read | Owner, Executive Chef, Bakery | `trials.renderSop` |
| Prepare withdrawal of this SOP | local | review | Owner | `trials.withdrawSop` |
| Which trial produced P001? | local | read | Owner, Executive Chef, Bakery | `trials.getProductionHistory` |
| Report a defect in this SOP | local | review | Owner, Executive Chef, Bakery | `trials.reportDefect` |
| Compare R04 with my sample | local | manual | Owner, Executive Chef, Bakery | `trials.previewReference` |

## Counter · counter

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Can I charge this order? | local | read | Owner, Café, Barista | `counter.readiness` |
| Check this basket again. | local | read | Owner, Café, Barista | `counter.readiness` |
| Recheck the order for Table 4. | local | read | Owner, Café, Barista | `counter.readiness` |
| Show current order | local | read | Owner, Café, Barista | `counter.current` |
| Add barcode P000001 | local | review | Owner, Café, Barista | `counter.scan` |
| Show held orders | local | read | Owner, Café, Barista | `counter.list` |
| Review kitchen cancellation for Table 4 | local | review | Owner, Café, Barista | `counter.cancellation` |
| Discard Table 4 | local | review | Owner, Café, Barista | `counter.cancellation` |
| Show kitchen cancellation for ticket 42 | local | read | Owner, Café, Barista | `counter.cancellation` |
| Review kitchen amendment for Table 4 | local | review | Owner, Café, Barista | `counter.amend` |
| Put back resumed order | local | review | Owner, Café, Barista | `counter.return` |
| Show open carts | local | read | Owner, Café, Barista | `cart.list` |
| Recover cart AB12CD34 | local | review | Owner, Café, Barista | `cart.recover` |
| Release cart AB12CD34 | local | review | Owner | `cart.release` |
| Clear current order | local | review | Owner, Café, Barista | `counter.clear` |
| Review cash checkout | local | review | Owner, Café, Barista | `counter.cash` |
| Review UPI checkout | local | review | Owner, Café, Barista | `counter.payment` |
| Review sandbox UPI checkout | local | review | Owner, Café, Barista | `counter.payment` |
| Review card checkout | local | review | Owner, Café, Barista | `counter.payment` |
| Review split checkout | local | review | Owner, Café, Barista | `counter.payment` |
| Review split checkout with ₹100 cash and ₹200 UPI | local | review | Owner, Café, Barista | `counter.payment` |
| List today’s receipts | local | read | Owner, Café, Barista | `browse.receipts` |
| Show average order value today | local | read | Owner, Café, Barista | `browse.average` |
| Two teas, takeaway | model | review | Owner, Café, Barista | `order` |
| Make that one tea | model | review | Owner, Café, Barista | `order` |
| Remove the loaf | model | review | Owner, Café, Barista | `order` |
| Add barcode 00123456 | model | review | Owner, Café, Barista | `order` |
| Hold this order as Table 4 | model | review | Owner, Café, Barista | `hold` |
| Resume Table 4 | model | review | Owner, Café, Barista | `hold` |
| Reprint KOT for Table 4 | model | manual | Owner, Café, Barista | `hold` |
| How much did we sell today? | model | read | Owner, Café, Barista | `sales.today` |
| Give me the product by sales for today | model | read | Owner, Café, Barista | `sales.products.today` |
| Show receipt 1 | model | read | Owner, Café, Barista | `sales.receipt.today` |
| Print latest invoice | model | manual | Owner, Café, Barista | `sales.receipt.today` |

## Night close · closing

| Example | Source | Result | Access | Operation |
| --- | --- | --- | --- | --- |
| Open night close | local | read | Owner, Café, Barista | `closing.current` |
| Reconcile today's collections | local | read | Owner, Café, Barista | `closing.current` |
| Show previous night close | local | read | Owner, Café, Barista | `closing.previous` |
| Open saved close for 2026-12-19 | local | read | Owner, Café, Barista | `closing.saved` |
| Recount night close | local | read | Owner, Café, Barista | `closing.refresh` |
| Show stock shortages | local | read | Owner, Café, Barista | `closing.shortages` |
| Review stock shortages | local | read | Owner, Executive Chef | `closing.report` |
| Review shortage 12 | local | read | Owner, Executive Chef | `closing.report` |
| Mark shortage #1 as found | local | review | Owner, Executive Chef | `closing.shortage` |
| Confirm shortage #1 as missing | local | review | Owner, Executive Chef | `closing.shortage` |
| Set counted cash to ₹300.50 | local | review | Owner, Café, Barista | `closing.cash` |
| Set bakery count for batch 1 to 3 | local | review | Owner, Café, Barista | `closing.count` |
| Set outlet count for batch 1 to 2 | local | review | Owner, Café, Barista | `closing.count` |
| Set trading day cutoff to 02:00 | local | review | Owner | `closing.cutoff` |
| Set second signer to owner | local | review | Owner | `closing.signer` |
| Review night close | local | review | Owner, Café, Barista | `closing.submit` |
| Sign night close | local | review | Owner, Café, Barista | `closing.sign` |
| Open night close settings | local | read | Owner | `closing.settings` |
| Mark 1 unit of shortage #1 as found because Shelf check | local | review | Owner, Executive Chef | `closing.shortage` |
| Confirm shortage #1 as missing because Second count | local | review | Owner, Executive Chef | `closing.shortage` |

## Service coverage

The workflow check compares these entries with the methods and paths registered on a complete installation. Several actions can use one endpoint. Some endpoints support authentication or transport only.

| Method and path | Operations | Operator or system boundary |
| --- | --- | --- |
| `GET /api/settings/preorders` | preorderSettings.open | — |
| `POST /api/settings/preorders/review` | preorderSettings.grant, preorderSettings.field | — |
| `PUT /api/settings/preorders` | preorderSettings.grant, preorderSettings.field | The Owner alone confirms reviewed permissions and buyer field choices. |
| `GET /api/company/demand-drafts` | demandDrafts.list | — |
| `PUT /api/company/demand-drafts` | demandDrafts.receive, demandDrafts.clear, demandDrafts.return | The Owner confirms receipt, bank clearance or return in the private register. |
| `GET /api/settings/upi-sandbox` | upiSandbox.open | — |
| `PUT /api/settings/upi-sandbox` | upiSandbox.open | The Owner chooses an outcome for a fictional pending sandbox bill. |
| `GET /api/settings/payments` | paymentSettings.open | — |
| `PUT /api/settings/payments` | paymentSettings.drafts | The Owner reviews the outlet payment methods before saving. |
| `POST /api/settings/payments/simulate` | paymentSettings.test | The Owner runs a fictional test payment and reads its result. |
| `GET /api/payment-modes` | — | Counter staff see the permitted methods for checkout and split payment. |
| `GET /api/company/billing/pos` | billing.setup | — |
| `POST /api/company/billing/pos/preview` | billing.setup | Owner reviews the receipt and selected rules or confirms suspension. |
| `PUT /api/company/billing/pos` | billing.setup | Owner confirms the reviewed change once. |
| `GET /api/company/billing` | billing.overview, billing.preorders, billing.receivables, billing.receipt | — |
| `POST /api/company/billing/preview` | billing.setup, billing.issue, billing.receipt, billing.preorder, billing.fulfil, billing.cancel, billing.credit, billing.debit, billing.readiness | The Owner provides private facts and checks the calculated proposal. |
| `PUT /api/company/billing` | billing.setup, billing.issue, billing.receipt, billing.preorder, billing.fulfil, billing.cancel, billing.credit, billing.debit | Only the Owner confirms the reviewed terms, quantities and posting. |
| `POST /api/company/billing/document` | billing.reprint | Select the private document and print manually. |
| `GET /staff/session` | — | Session verification is tied to the current browser cookie. |
| `GET /staff/switch-options` | — | Account selection is part of interactive authentication. |
| `POST /staff/setup` | — | First-owner creation requires local human identity and credential entry. |
| `POST /staff/sign-in` | — | The operator enters credentials directly into the sign-in form. |
| `POST /staff/switch` | — | The incoming operator must verify their identity. |
| `POST /staff/sign-out` | — | Only the operator can end their own browser session. |
| `GET /api/staff/employees` | workforce.list, workforce.history, workforce.access | — |
| `PUT /api/staff/employees` | workforce.mapping, workforce.add, workforce.edit, workforce.link, workforce.assign, workforce.retire, workforce.restore | The Owner approves a reviewed record or assignment. |
| `GET /api/staff` | staff.open | — |
| `PUT /api/staff` | staff.create, staff.role, staff.disable, staff.reset, staff.enable | Passwords stay in the protected fields. The owner confirms access changes. |
| `GET /api/company/documents` | profile.show.documents, profile.extract | — |
| `GET /api/company/documents/:revision` | profile.show.documents | The owner selects a private attachment revision. |
| `GET /api/company/profile` | profile.show.details, profile.show.directors, profile.show.contacts, profile.show.licences, profile.show.banks | — |
| `PUT /api/company/profile` | profile.details, profile.directors, profile.contacts, profile.licences, profile.banks, profile.documents | The owner selects private records and local evidence. |
| `GET /api/company/mapping` | company.previewMapping | — |
| `GET /api/company/registrations` | Summarize registrations | — |
| `PUT /api/company/registrations` | company.recordRegistration | — |
| `GET /api/company/sites` | Summarize sites | — |
| `PUT /api/company/sites` | company.addSite | — |
| `GET /api/company/brand` | company.showBrand | — |
| `PUT /api/company/brand` | company.linkBrand | — |
| `GET /api/company` | profile.show.details | — |
| `PUT /api/company` | company.create | — |
| `GET /api/company/books` | books.chart, books.periods, books.history, books.entries, books.trial | — |
| `PUT /api/company/books` | books.account, books.period, books.opening, books.journal, books.reverse, books.lock | — |
| `GET /api/company/payables` | payables.overview, payables.statement, payables.unbilled, payables.itc, payables.history | — |
| `PUT /api/company/payables` | payables.setup, payables.accrue, payables.postBill, payables.advance, payables.applyAdvance, payables.payment, payables.credit, payables.debit, payables.return, payables.reviewITC, payables.claimITC, payables.reverseITC, payables.reclaimITC | The Owner reviews sources, evidence, accounts and amounts and confirms once. No bank or portal call. |
| `GET /api/company/tax` | tax.rules, tax.history, tax.explain, tax.order | — |
| `PUT /api/company/tax/rules` | tax.add, tax.replace | The Owner verifies evidence and confirms a practice rule. |
| `PUT /api/company/tax/checks` | tax.check | The Owner checks each fact and confirms a practice record. No tax document is issued. |
| `GET /api/activity` | activity | — |
| `GET /api/dashboard` | dashboard | — |
| `GET /api/dashboard/events` | — | Event stream transports refresh notifications to signed-in screens. |
| `POST /api/branding/logos` | settings.uploadLogo | The operator selects a local image file. |
| `GET /api/branding/logos/:id` | settings.preview | — |
| `GET /api/counter/preferences` | — | Authenticated screens load only the preferences needed to operate the counter. |
| `GET /api/customers/otp` | customers.verify | Counter staff can check availability without seeing gateway details. |
| `GET /api/settings/otp` | otp.open | — |
| `PUT /api/settings/otp` | otp.configure, otp.enable, otp.disable | The Owner enters credentials privately and approves changes before saving. |
| `GET /api/settings/pos` | settings.open | — |
| `GET /api/settings` | settings.open | — |
| `PUT /api/settings/:section` | settings.businessName, settings.address, settings.phone, settings.defaultService, settings.footer, settings.showContact, settings.removeLogo, branding, settings.open | — |
| `POST /api/settings/ai/test` | settings.open | The operator approves a connection to the configured endpoint. |
| `POST /api/settings/ai/test-model` | settings.open | The operator approves sending the sample request. |
| `GET /api/status` | — | Client boot reads assistant availability before exposing the composer. |
| `POST /api/carts/claim` | order | The current browser claims the live cart during reservation. |
| `POST /api/carts/unclaim` | — | The browser releases its lease on a session transition. |
| `GET /api/carts` | cart.list | — |
| `POST /api/carts/recover` | cart.recover | — |
| `POST /api/carts/release` | cart.release | — |
| `PUT /api/stock/reservation` | order, counter.scan, counter.clear, counter.current | — |
| `GET /api/menu` | browse.menu, browse.archived | — |
| `PUT /api/menu` | menu, menuStock | — |
| `GET /api/sales/today` | browse.receipts, browse.average, sales.today, sales.products.today, sales.receipt.today | — |
| `POST /api/customers/lookup` | customers.find, customers.history, customers.create, customers.edit, customers.permissions, customers.link, customers.verify, customers.erase | Ask before searching by exact phone. Every match still requires operator selection. |
| `POST /api/customers/details` | customers.edit | Ask before disclosing private details for the selected revision. |
| `POST /api/customers/permissions` | customers.permissions | Review only the contact and marketing choices. Never fetch the full profile. |
| `POST /api/customers/history` | customers.history | Check permission to show paid history for this selected revision. |
| `POST /api/customers/erase` | customers.erase | The Owner must check identity, retention and final approval in the private form. |
| `PUT /api/customers` | customers.create, customers.edit | Review the profile and each separate permission before saving. |
| `POST /api/customers/otp` | customers.verify | The operator obtains permission before each delivery. |
| `POST /api/customers/verify` | customers.verify | Only the private code field accepts a verification code. |
| `GET /api/pickups` | pickups.book | — |
| `POST /api/pickups/lookup` | pickups.recover, pickups.pickup, pickups.fulfil, pickups.cancel, pickups.handover | — |
| `PUT /api/pickups/handover` | pickups.handover | The assigned operator checks the collector and confirms the physical exchange. |
| `POST /api/pickups/review` | pickups.review, pickups.fulfil, pickups.cancel | — |
| `PUT /api/pickups` | pickups.review, pickups.fulfil, pickups.cancel | The authorized operator confirms the current private review. |
| `GET /api/sale-returns` | saleReturns.list | — |
| `GET /api/sale-returns/:receipt` | saleReturns.lookup, saleReturns.approve, saleReturns.record | — |
| `POST /api/sale-returns/review` | saleReturns.approve, saleReturns.record | — |
| `PUT /api/sale-returns` | saleReturns.approve, saleReturns.record | The Owner confirms the full return. Counter staff separately verify payout before recording it. |
| `GET /api/preorder-refunds` | refunds.list | — |
| `PUT /api/preorder-refunds/approve` | refunds.approve | The assigned approver confirms the reviewed advance refund. |
| `PUT /api/preorder-refunds/record` | refunds.record | Authorized staff verify the actual refund and confirm the recorded payout. |
| `GET /api/preorder-advances` | advances.list | — |
| `POST /api/preorder-advances/preview` | advances.receive | — |
| `PUT /api/preorder-advances` | advances.receive | The cashier checks funds received and confirms the reviewed advance. |
| `GET /api/upi-sandbox` | — | Counter shows the sandbox option when enabled in the practice installation. |
| `POST /api/upi-sandbox` | counter.payment | The cashier requests a QR for the reviewed bill. |
| `GET /api/upi-sandbox/:id` | counter.payment | The cashier checks the server-verified status of their bill. |
| `POST /api/upi-sandbox/:id/cancel` | counter.payment | The cashier explicitly cancels a pending sandbox attempt. |
| `POST /api/upi-sandbox/:id/finish` | counter.payment | The cashier finishes the verified practice bill from the checkout review. |
| `GET /api/checkout/member-setup` | counter.member | — |
| `POST /api/checkout/member` | counter.member | Ask permission in the private form. Only the operator can compare, verify or end the check. |
| `POST /api/checkout/member-discount` | counter.member.discount | Verify the member privately first. Review only. Regular checkout still charges the original price. |
| `POST /api/checkout/total` | counter.total | — |
| `POST /api/checkout/readiness` | counter.readiness | — |
| `POST /api/checkout/validate` | counter.cash, counter.payment | Check the current order and reviewed amount before accepting payment. |
| `POST /api/checkout` | counter.cash, counter.payment, customers.link, customers.unlink | Review the customer or walk-in choice. The cashier confirms the reviewed payment before posting. |
| `POST /api/holds/amend` | counter.amend | A cashier confirms an existing line change after review. |
| `POST /api/holds/claim` | hold | — |
| `POST /api/holds/release` | counter.return | — |
| `GET /api/holds/kitchen` | kitchen.queue | — |
| `GET /api/holds/kitchen/:number` | kitchen.ticket, kitchen.start, kitchen.ready, kitchen.handoff | — |
| `PUT /api/holds/kitchen` | kitchen.start, kitchen.ready, kitchen.handoff | An authorized operator confirms the reviewed ticket and checks the physical exchange at handoff. |
| `GET /api/holds/:operationId/ticket` | hold | The operator approves physical ticket delivery. |
| `GET /api/holds` | counter.list | — |
| `POST /api/holds` | hold | — |
| `POST /api/holds/discard` | — | Compatibility only. The counter confirms through the reviewed cancellation route. |
| `GET /api/holds/:operationId/cancellation-review` | counter.cancellation | — |
| `POST /api/holds/cancel` | counter.cancellation | Only the operator can confirm the reviewed revision. |
| `GET /api/holds/cancellations/:key` | counter.cancellation | — |
| `GET /api/closing/shortages` | closing.shortages, closing.report | — |
| `PUT /api/closing/shortages` | closing.shortage | — |
| `GET /api/closing` | closing.current, closing.previous, closing.saved, closing.refresh, closing.settings | — |
| `PUT /api/closing/settings` | closing.cutoff, closing.signer | — |
| `PUT /api/closing/submit` | closing.cash, closing.count, closing.submit | — |
| `PUT /api/closing/sign` | closing.sign | Only the designated second signer can attest the count. |
| `GET /api/intelligence` | intelligence | — |
| `POST /api/production-advice` | productionAdvice | — |
| `POST /api/production-advice/review` | productionAdvice | The operator requests model review of the selected forecast. |
| `POST /api/recipes/sale-review` | saleRecipe.review | — |
| `PUT /api/recipes/sale-approval` | saleRecipe.approve, saleRecipe.withdraw | The Owner confirms packaging or enters a withdrawal reason and confirms. |
| `GET /api/recipes` | browse.recipe | — |
| `PUT /api/recipes` | recipe, yield, packaging.set, packaging.remove, packaging.clear | — |
| `GET /api/batches` | batch, receiving.open, shipment.history, stock.pending | — |
| `PUT /api/batches/:number/output` | production.output, transfer.output | — |
| `PUT /api/batches/:number/production` | production.stage, schedule | — |
| `PUT /api/batches/:number/label` | production.label | The operator triggers label printing. |
| `PUT /api/batches/:number/receipts` | transfer.receive, shipment.receive, shipment.expired, stock.expiredTransfer | — |
| `PUT /api/batches/:number/dispatches` | transfer.dispatch, shipment.send, shipment.labels | — |
| `PUT /api/batches` | batch | — |
| `PUT /api/purchases` | purchase | — |
| `PUT /api/batches/:number/waste/:location` | stock.report, transfer.waste | Reporting staff provide photo evidence. |
| `PUT /api/batches/:number/waste/:id/decision` | stock.approve, stock.reject | — |
| `GET /api/waste/photos/:id` | stock.pending | A reviewer inspects the selected waste report photo. |
| `PUT /api/batches/:number/replenishments` | transfer.request | — |
| `PUT /api/batches/:number/replenishments/cancel` | stock.cancel | — |
| `GET /api/materials/supply` | supply.stock, supply.pick, trials.linkTrialIssue | Use stock, eligible lots and dated defaults for the selected authorized site. |
| `PUT /api/materials/supply` | supply.spec, supply.delivery, supply.invoice, supply.issue, supply.reconcile | The operator checks physical quantities, selects evidence and confirms one change. |
| `GET /api/materials/supply/:id/file` | supply.file | The operator selects an authorized original document to open. |
| `GET /api/inventory` | inventory.show | — |
| `PUT /api/inventory` | inventory.count, inventory.dispose, inventory.approve, inventory.reject | — |
| `GET /api/materials/calendar` | alerts | — |
| `PUT /api/materials/calendar` | alerts | — |
| `GET /api/materials/procurement` | procurement.suppliers, procurement.purchasing, procurement.show, prices, procurement.print | — |
| `PUT /api/materials/procurement` | procurement.supplier, procurement.indent, procurement.low, procurement.quote, procurement.order, procurement.close, alerts | — |
| `GET /api/materials` | materials.view | — |
| `PUT /api/materials/receipts` | materials.receive, receipt | — |
| `PUT /api/materials/issues` | materials.issue | — |
| `GET /api/materials/settlements` | materials.bills | — |
| `PUT /api/materials/settlements` | materials.bills | — |
| `GET /api/materials/book` | materials.view, materials.expired, materials.low, alerts | — |
| `PUT /api/materials/profile` | materials.edit | — |
| `GET /api/materials/catalog` | materials.catalog | — |
| `PUT /api/materials/catalog` | materials.add | — |
| `GET /api/materials/bills` | materials.bills | — |
| `PUT /api/materials/bills` | materials.bills, procurement.receive, procurement.document | The operator chooses any local invoice file and reviews extracted fields. |
| `GET /api/materials/trace` | materials.view | — |
| `GET /api/studio` | trials.getReference, trials.renderSop, trials.getProductionHistory, trials.previewPick, trials.evaluatePanel, trials.comparePortions | Choose a site and resolve any ambiguous variant, batch or release before review. |
| `GET /api/studio/files/:id` | trials.getReference, trials.attachEvidence, trials.renderSop, trials.getProductionHistory | The operator opens a private file or prints a selected kitchen copy. |
| `GET /api/studio/reference/:id` | trials.getReference | Open the selected guide and its original page map. |
| `POST /api/studio/preview` | trials.previewReference | The operator chooses the local file. Review counts and differences before import. |
| `DELETE /api/studio/preview/:token` | trials.previewReference | Cancel the private preview without importing any references. |
| `PUT /api/studio` | trials.attachEvidence, trials.recordObservation, trials.signReview, trials.evaluatePanel, trials.comparePortions, trials.commitReference, trials.saveDraft, trials.saveProgramme, trials.startTrial, trials.recordDecision, trials.forkTrial, trials.prepareSop, trials.promoteTrial, trials.withdrawSop, trials.reportDefect, trials.linkTrialIssue | A person supplies files, measurements and attestations and confirms each reviewed change. |
| `POST /api/assistant/check` | settings.open | The operator chooses which isolated sample checks to send. |
| `POST /api/assistant` | — | Common authorized dispatch for every action in the catalogue. |
| `POST /api/assistant/batch` | batch | — |
| `POST /api/assistant/recipe` | recipe, yield, packaging.set, packaging.remove, packaging.clear | — |
| `POST /api/assistant/hold` | hold | — |
| `POST /api/assistant/order` | order | — |
| `POST /api/assistant/menu` | menu | — |
| `POST /api/assistant/insight` | All reports | — |

Generated from the installed action catalogue and route coverage. Use `pnpm docs:actions` after reviewing changes.
