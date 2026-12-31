# ASK-004 · Find a workflow and review the same operation

**Outcome** — A staff member can use **Ask AI → Browse prompts by workspace** to prepare an operation available to their role. Selecting a sample only fills the request. Edit the sample to identify a real record, then ask. A review can be corrected or cancelled. The owning screen remains available during an outage.

The [roadmap prompts](../15-roadmap/development.md) describe acceptance examples for planned work. Add an example to the supported list only when its permission, review and equivalent manual outcome have been tested.

## OB-03C · Read a member discount in v0.1.113

**Member → Review discount** and “Show this order’s member discount.” reach the same [private read](../../server/counterReviews/member.ts) for Owner, Café and Barista. The [local action](../../shared/actions/membership.ts) needs no model. Without prior verification the private form opens. Only a human may confirm permission and compare the presented card. [Prompt privacy tests](../../shared/memberPrompt.test.ts) reject pasted codes, quoted percentages and payment instructions. [Desktop and phone comparisons](../../tests/counter-member-discount.spec.ts) cover both directions, a lost refresh and cancellation. No checkout, points or allowance changes.

## OB-03B · Check membership in v0.1.112

**Member**, “Find a member for this order” and “Verify membership for this order” open one [private review](../15-roadmap/ordering-and-billing.md#v01111-practice-review) for Owner, Café and Barista. The [local action](../../shared/actions/membership.ts) works with the model disabled. The prompt opens an empty form even when it says “verify”. Only the operator may attest permission, enter the identifier, compare the card, confirm or end the check. Pasted IDs and combined requests stay out of the model. [Product name checks](../15-roadmap/ordering-and-billing.md#ob-03b-prompt-compatibility-correction) also protect production advice for “Nu’Ark Café 2.0”. Review the [role checks](../../server/staff-policy.test.ts) and [screen and prompt comparison](../../tests/counter-member.spec.ts).

## OB-03A · Explain this bill in v0.1.110

**Review total**, “Explain this bill” and “Show the GST breakdown” use one [counter read](../15-roadmap/ordering-and-billing.md#ob-03a--review-the-payable-amount) for Owner, Café and Barista. The selected order stays editable after closing. The local parser works with the model disabled. A prompt cannot supply a discount, change the order, issue an invoice or take payment. “Explain the tax on this order” remains the separate Owner operation in Books.

## OB-02D · Configurable pre-order access in v0.1.109

[Revised brief](../16-tasks/foundation/OB-02D.md) · [Owner and operator examples](../10-modules/18-pos/preorder-permissions.md). An Owner can ask “Show pre-order settings for my outlet” or prepare a permission or field change. Settings and the local assistant use the same role and outlet policy review. Only the Owner confirms a change on screen. Staff actions and recovery use the latest server decision, including final billing and pickup separately. Keep private data out of prompts. Check denial and switching in both directions, including after revocation or model failure. The [local catalogue](../../shared/actions/pickups.ts) covers the private draft, review, recovery, final billing, cancellation and handover check. Existing advance and refund examples apply only with the corresponding grant after activation. [Browser tests](../../tests/pickup-access.spec.ts) compare the seven roles with working permissions and after revocation. See [evidence](../18-progress/ob02d-evidence.md).

## OB-02C · Recipe decisions and payment review

**Implemented for practice.** [Sale clearance](../10-modules/06-recipes/sale-clearance.md#local-ai-access) supports `saleRecipe.review` for production users, `saleRecipe.approve` and `saleRecipe.withdraw` for the Owner. Both the local parser and the manual screen use `readSaleRecipeApproval`. The Owner must confirm before `setSaleRecipeApproval`. No external model is needed. See [the cases](../18-progress/ob02cp-evidence.md).

**Counter.** “Can I charge this order?”, “Check this basket again.” and “Recheck the order for Table 4.” start a local review of the selected order. `counter.readiness` uses [the same read](../../server/readiness.ts) as Charge. A label cannot select another ticket. The cashier sees corrections and retains the unpaid order. An AI request cannot claim an order, collect payment or reprint.

**Billing.** “Check whether I can issue this order.” previews the current draft under Billing permissions. Switching to **Edit draft** and **Review changes** preserves the human confirmation. The [screen and local prompt matrix](../10-modules/18-pos/sale-readiness.md#screen-and-local-ai-use-the-same-operation) and [browser checks](../../tests/sale-readiness.spec.ts) cover both directions, the unavailable model and recovery. Website W02 adds no POS action.

## SMS-01 · Proposed Owner reads

**Pending Owner review. These commands are unavailable.** The [SMS-01 brief](../16-tasks/foundation/SMS-01.md) pairs **Administration → Integration → Nu’Ark → SMS** with two local requests. “Show Nu’Ark SMS health” opens **Service status** through `readSmsHealth`. “Check Nu’Ark SMS delivery” opens **Delivery status** through `readSmsDelivery` after the Owner selects a reference privately. Require the same Owner and outlet checks on both paths. Show dated evidence or unknown status. Manual use must work without a model.

Keep the [existing P07 controls](#p07--customers) independent. Neither proposed read can send a message, fetch a code, approve verification or change a gateway. Exclude both commands from the generated action guide until implemented and tested.

## P10 OB-02A · Review kitchen amendment

With Table 4 resumed and a quantity changed, “Review kitchen amendment for Table 4” uses the [local counter command](../../shared/counterPrompt.ts) and the [same review](../../web/holds/Amendment.tsx) as the cart. The active counter operator confirms. The prompt cannot save, print, alter another hold or collect a payment. [Screen and prompt walkthrough](../10-modules/18-pos/kitchen-amendments.md) · [practice evidence](../18-progress/ob02a-evidence.md).

## P08-A · Automatic POS billing

The Owner can ask “Configure POS billing”, “Show POS billing status” or “Pause automatic billing”. These [local actions](../../shared/actions/billing.ts) open the [same Owner screens](../10-modules/30-finance/billing.md#automatic-pos-billing) as Books. Approval and pause require explicit confirmation. Unauthorised staff cannot use a prompt to reach the configuration.

A cashier can tap the menu or use **Order with AI** and review “One cappuccino to take away” with a configured provider. Applying a draft leaves the order unpaid. **Charge → Confirm cash** uses the same verified basket, approved format and posting operation in either case. Neither validation nor issue calls a model. Reprinting a paid receipt opens the saved document and waits for the cashier. See the [practice results](../18-progress/p08a-evidence.md).

## P08 · Sales and billing

[Owner operations](../10-modules/30-finance/billing.md) use [local routing](../../shared/actions/billing.ts) to select the Billing register, terms, receipt, order, receivables, reprint or correction form. “Prepare this wholesale invoice” opens a wholesale sale. “Show unbilled counter receipts” opens the receipt selector. “Prepare credit note for billing document 3 line 1 amount ₹10” fills a proposed adjustment. A B number selects a register entry. A receipt number selects a paid POS order. The two numbers serve different purposes.

The screen displays the masked register or private review and computes amounts through the same service regardless of entry method. Reprinting from the private Billing register requires the Owner to open one specific document. Type buyer details, consent, tax and movement facts and reasons privately. The assistant cannot approve a sale, invent a classification, collect money, return stock or send an invoice. [Checks](../18-progress/p08-evidence.md) cover both provider modes, all roles and unsupported or combined requests.

## P07 · Customers

Owner-only [OTP settings](../10-modules/26-customers/customers.md#owner-setup) use [four local operations](../../shared/actions/otp.ts). “Open OTP settings” displays status. “Enable customer OTP”, “Configure OTP gateway” and “Disable customer OTP” prepare the same form as the switch. Credentials must be entered privately and saved manually. [Role and routing checks](../../modules/operations/otp.test.ts) and [browser tests](../../tests/otp-settings.spec.ts) cover denied access, mixed commands, interrupted saves and stale drafts. Customer verification is a separate counter action.

Owner, Café and Barista use **Customer**, **Ask AI** or **Order with AI**. [Eight counter prompts](../10-modules/26-customers/customers.md#screen-and-prompt-pairs) and [their registered operations](../../shared/actions/customers.ts) open local reviews. Try “Find this consenting customer”, “Review customer permissions” and “Show customer order history”. Enter the phone in the dedicated form. Confirm search and save separately. Neither a prompt nor a provider can grant permission, claim verification or confirm cash.

Only an Owner can ask “Review customer erasure”. The [erasure command](../../modules/operations/customerPrivacy.test.ts) reaches the same [private review](../../tests/customer-privacy.spec.ts) as **Customer → Review erasure**. A person must verify authority, check retention and explicitly confirm. Lookup, details, history and linking each have a separate approval. [Settings access](../../tests/settings-access.spec.ts) applies equally to commands, the prompt list and the menu.

[Routing tests](../../modules/operations/customers.test.ts) cover role denials, mixed or unsupported requests and configured or unavailable models. [Profile](../../tests/customers.spec.ts), [verification](../../tests/customer-otp.spec.ts) and [checkout](../../tests/customer-checkout.spec.ts) tests switch between the manual and prompt paths. A code belongs only in the private verification field. Keep private data out of free-form prompts.

## P06 · Payables and input tax

Open [Books → Payables](../10-modules/30-finance/payables.md) as Owner. [All eighteen operations](../../shared/actions/payables.ts) have local examples in the [action guide](action-guide.md). The [operation checks](../../modules/operations/payables.test.ts) exercise parsing, private routing, permission denial and model independence. Try “How much do we owe City Mill and how much tax is pending?” to open the filtered statement. “Review ITC for invoice CM-01 line 1” opens the same decision as **Input tax → Review ITC**. “Return goods for invoice CM-01 line 1” still requires the quantity, reason, credit reference, destination, review and confirmation. Supplier balances in Inventory continue to describe the operational register.

## P05 · Site stock

Use [Inventory management → Site stock](../10-modules/08-inventory/site-stock.md). Replace the sample site, codes and references with practice records. All eight commands are local. Choose a permitted site before review. Authorization is checked again on submission. A person selects the original, enters observed quantities and approves differences.

| Screen | Try in Ask AI | Compare |
| --- | --- | --- |
| Site stock | Show site stock for ING-0001 at BAK | Physical balance and amount unbilled by lot |
| Purchase defaults | Set purchase defaults for ING-0001 | Effective date, recovery, pack basis, grade and candidate alternative |
| Estimate purchase | Calculate gross pick for 111 g of ING-0001 at BAK | Gross, allowance, reserve, site availability, packs and estimate without an order |
| Receive delivery | Receive 10 kg of ING-0001 delivery DN-1 at BAK | PO, reference, accepted and damaged amounts, location and expiry |
| Match invoice | Match invoice CM-01 to delivery DN-1 at BAK | Supplier, lots, taxable components, price differences, reason and unchanged stock |
| View evidence | Show delivery evidence DN-1 at BAK | Authorized list of originals. The operator chooses whether to download. |
| Issue for trial | Issue 0.5 g of ING-0001 for trial RUN-1 at BAK | Issue from the selected eligible lot after confirmation |
| Reconcile trial | Reconcile trial RUN-1 at BAK | Safe return, discard and total usage, including cancelled work |
| Material stock → Report disposal | Dispose 501 mg of Wheat flour because contaminated | Check 0.501 g and lot. Hold until independent review. |

## P04 · Employees and site duties

Use the [employee walkthrough](../00-index/employees.md) for the setup. Change the practice codes to match the current company. Employee requests stay on the counter. The same review and role checks apply with the model off. Keep passwords in the account form.

| Screen | Try in Ask AI | What to compare |
| --- | --- | --- |
| Staff → Employees | Show employees · Show access for employee E01 · Show employee history | Owner sees the register, current account duties or prior revisions. |
| Set up sites | Map bakery BAK and outlet CAF | Check activity and location before confirming permanent positions. |
| Add employee | Add employee E01 named Asha Rao as Pastry chef | Review the code, name and job. No login is created. |
| Edit employee | Edit employee E01 named Asha Rao as Head baker · Link employee E01 to chef | Check the change and the permanent account link. |
| Edit employee → Duties | Set duties for employee E01 to bakery review and dispatch · Set duties for employee E01 to none | Review the full replacement. Confirm and sign in again as that employee. |
| Active employee | Retire employee E01 · Restore employee E01 | Disable the linked login before retirement. Restoration preserves a disabled login. |
| Stock shortages | Review stock shortages · Review shortage 12 | An authorized Executive Chef sees assigned reports without cash. A missing report and a report outside the assignment give the same response. |
| Mark found or Confirm missing | Mark 1 unit of shortage #1 as found because Shelf check · Confirm shortage #1 as missing because Second count | Check the location, reason, available decisions and remaining hold. Switch accounts before approval to discard the draft. |

For linked accounts the duty also applies to existing material, invoice, dispatch, resale and product receipt prompts. Reporting an expired transfer requires the matching physical movement duty. Ordinary waste reporting continues under the existing role.

## P03 · GST practice in Books

The [Owner walkthrough](../10-modules/30-finance/gst.md) uses fictional data. These prompts run locally with the model off. The same site, date, evidence and confirmation checks apply on both paths. Enter any remaining facts in the draft. Private tax information stays out of provider requests.

| Screen | Try in Ask AI | What to compare |
| --- | --- | --- |
| Books → GST & tax → Rules | Show GST rules | Read the active intervals and expand the evidence for earlier versions. |
| Add GST rule | Add sale GST rule for BREAD at CAF retail HSN 1905 5% from 2026-04-01 through 2027-03-31 | Check the illustrative rate and classification. Enter review evidence before approval. |
| Replace rule | Replace GST rule #1 from 2026-07-01 at 8% | Use the displayed number and fresh evidence. Compare checks for the two dates. |
| Use current order | Explain the tax on this order | Check the item values, choose pricing and supply facts, then preview. Cancel and choose Point of sale to return to the unchanged cart. |
| Check tax → Sale | Check sale GST at CAF retail on 2026-05-01 for BREAD ₹105 inclusive goods delivery 27 | Finish the buyer and dispatch facts. Explain the ₹100 base and component split at the sample 5%. |
| Sale → Line activity | Check sale GST at CAF cafe on 2026-05-01 for Coffee ₹100 exclusive restaurant performance 27 + BREAD ₹105 inclusive goods delivery 27 activity retail | Use the café rule for Coffee and the retail rule for BREAD. See the [exercise](../10-modules/30-finance/gst.md) for the required practice rates. |
| Check tax → Purchase | Check purchase GST | Enter the supplier and actual components. Review a discrepancy before saving. |
| Check tax → Transfer | Check transfer GST from BAK to CAF on 2026-05-01 | Check the registrations, valuation when applicable and supporting documents. |
| Check history | Show GST history | Find the saved number and reference. |
| Explain check | Explain GST check #2 | Show the original approved calculation. No fresh approval is created. |

See the [generated examples](action-guide.md), [local command checks](../../modules/operations/tax.test.ts) and [release results](../18-progress/p03-evidence.md).

## P02-A · Guided changes and answers

See the [current catalogue by role](action-guide.md) for supported examples, including the separate service coverage table. It supersedes earlier availability notes. Ask AI stays accessible when the model is disabled. Local commands use [feature registrations](../../shared/actions/index.ts) and the same review screens. The configured model handles the examples marked **model**. When it cannot answer, keep working manually. No model is selected by brand or installed automatically.

| Try in a practice account | What to compare |
| --- | --- |
| “Summarize menu”, “Show details”, “Next page”, “Previous page” | Compare the active product count and rows with Menu items. Each request reads current records. Close Ask AI to discard this context. |
| “Summarize dashboard” | If there are multiple issues and a configured model, try “Prioritize with AI”. Only issue categories and counts are sent for ranking. Reject missing, duplicate or invented choices and retain the local findings. |
| “Summarize payables” then “Show details” | Compare supplier balances with the purchase bill register, including credits. This reflects recorded settlements in practice. It does not post entries. |
| “Record supplier invoice from Grain Mill number CM-01 dated 2026-12-18 for 2 kg of Wheat flour at ₹60/kg plus ₹5 tax lot A1 expiry 2026-12-31” | Review 2,000 g, ₹120 net and ₹5 entered tax. No rates are inferred. Check supplier, lot, dates and amounts. Only an authorized confirmation can receive stock. |
| “Record payment for purchase bill CM-01 from Grain Mill amount ₹100 on 2026-12-19 reference PAY-1” | An Owner can edit the amount before review. For a duplicate reference across suppliers, name the supplier. A retry resumes the saved command. |
| “Create journal on 2026-04-06 debit 5000 125.50 debit 5010 25 credit 1100 150.50 narration Supplies” | Set up the three practice accounts and an open period first. Compare the individual lines and balanced totals. Cancel or confirm in Books. |
| “Add festival Diwali from 2026-11-08 to 2026-11-12” | Check the period in Stock alerts. Review and save with stock review permission. |
| “Mark 1 unit of shortage #1 as found because Shelf check” | Compare the remaining shortage. Review evidence and confirm using the authorized account. |

Model example tests use scripted responses. A supported example describes an intended workflow. The actual provider and the operator’s records determine what can be proposed. General conversation, arbitrary instructions and autonomous financial or physical actions are outside the contract.

## What to try

With model access off, try “Show archived menu items”, “Set recipe yield for Sourdough Loaf to 10 units” or “Receive 500 g of Wheat flour” as the Owner. Inspect a draft, edit it, then cancel. These commands use local parsing. The [offline browser checks](../../tests/local-assistant.spec.ts) cover the handoff from Ask AI into the ordinary editor. The [catalogue](action-guide.md) distinguishes these shortcuts from requests that require a configured model. Exact dates, quantities, names and record numbers come from the operator. A supported read can open a screen or filter an existing list. For other wording the existing classifier and model-backed proposals cover orders, saved orders, sales, menu edits, recipe changes, batch planning and branding. Recognition depends on the configured API and model. No prompt runs SQL.

| Screen or control | Example prompt | What still needs a person |
| --- | --- | --- |
| [Stock alerts](../10-modules/08-inventory/stock-alerts.md) | What should I order today? · Show forecast for Coffee beans · Show suppliers with credit · Show festival risks | Verify the trend, shelf life, timing and credit against current business records. |
| Inventory calendar | Open festival calendar | Owner or Executive Chef enters dates and reviews changes before saving. |
| Forecast to purchasing | Draft indent from forecast | Choose a delivery date if needed, edit quantities and confirm the indent. A PO and receipt require separate actions. |
| Dispatch by piece | Dispatch pieces 1, 2, 3 from batch 1 · Print piece labels for dispatch 1 of batch 1 | Check outgoing pieces, confirm dispatch, then review labels before printing. |
| Match arrivals | Receive pieces 1, 3 from dispatch 1 of batch 1 · Receive 4 units from dispatch 2 of batch 1 · Show dispatches for batch 1 | Confirm each delivery against its original dispatch. For expired arrivals, document the destination and attach evidence for admin review. |
| Production stage and output | Set batch #1 stage to proofing · Record 8 units completed for batch #1, expiry +3 days | Check the ready time, quantity and actual dates. Confirm each change. |
| Finished batch label | Print batch label #1 | Check the batch and choose Print. Verify paper before requesting a reprint. |
| Activity log | Show activity for batch 1 · Show activity for receipt 1 · Show activity by barista | Signed-in admin only. Follow related records to check the timeline. This read never edits a record. |
| Point of sale → Add a product | Add barcode P000001 | Check the proposed batch and quantity, then apply |
| Current order → Clear | Clear current order | Confirm discarding the cart or cancel |
| Held orders → Discard | Review kitchen cancellation for Table 4 · Discard Table 4 | Local review of the last saved KOT at this outlet. Only Confirm cancellation submits. Back leaves the order open. |
| Held orders → Cancellations | Show kitchen cancellation for ticket 42 | Retrieve the saved notice locally. A human checks the reference and chooses Print cancellation. |
| Held orders → Open carts | Show open carts | Check for an existing cart before starting over |
| Open carts → Recover | Recover cart AB12CD34 | Check the matching code, operator, reserved batches and total before confirming |
| Open carts → Release | Release cart AB12CD34 | A signed-in admin checks for outstanding promises, enters a reason and confirms |
| Held orders → Put back | Put back resumed order | Confirm restoring the original hold |
| Point of sale → Charge | Review cash checkout | Charge, check prices and confirm the physical cash |
| Sales → Receipts | List today’s receipts | Choose a receipt or ask for a specific one |
| Sales → Average order | Show average order value today | Review the trading day and sales |
| Dashboard → In transit | Show stock in transit | Compare units in transit with received units |
| Menu items → Edit item | Edit item Cappuccino or Edit barcode 00123456 | An administrator checks the item, edits the code if needed and saves |
| Menu items → Stock rule | Set stock rule for item Lime Soda to bought for resale | Admin reviews the [rule](../10-modules/14-barcodes/stock-rules.md) before the first plan or purchase and saves |
| Receive products | Receive products · Receive 7 units from batch 1 | Outlet staff check dispatched quantities and confirm the amount received. The owner uses Batches. |
| Receive products → Receive resale product | Receive resale product · Receive 6 of item Lime Soda or Receive 6 of barcode 00123456 | Cashier, receiving helper or admin checks the lot, quantity and dates before confirming receipt |
| Menu items → Archived | Show archived menu items | Choose an item to edit or restore |
| Dashboard → Background intelligence | Show background intelligence · Show shift priorities | Open the [local report](../10-modules/12-batches/background-intelligence.md). Follow a product or material to a current review. |
| Batches → Production advice → Forecast accuracy | Show forecast accuracy for Cappuccino | Open [forecast history](../10-modules/12-batches/forecast-learning.md) locally. Compare original forecasts and actual sales on completed days. |
| Batches → Production advice | What should I bake today? | Open the [local forecast](../10-modules/12-batches/production-advice.md). **Ask AI to prioritise** sends selected metrics to the configured model. Review all checks locally. |
| Batches → Production advice → Sales target today | Show production advice for Butter Croissant with a sales target of 14 | Recalculate a temporary full-day target. **Draft batch** carries feasible whole mixes to the planner. Confirm shelf life and review before saving. |
| Recipes → Create recipe | Generate a recipe for Butter Croissant for 6 units | Model proposes ingredient totals. Verify inventory names, weights and the six-unit yield before saving the [recipe](../10-modules/06-recipes/recipe-quantities.md). |
| Recipes → Set recipe yield | Set recipe yield for Sourdough Loaf to 8 units | Local shortcut. Confirm that the existing total weights make eight units. |
| Recipes → Plan batch | Plan 16 bread packets, mfg today, exp +7 days | A plan for an eight-unit yield uses two recipes. Review and save. Stock changes at production. |
| Recipes → Saved recipe | Show recipe for Pineapple Cake | Check the current weights and yield |
| Recipes → Packaging | Set packaging for Sourdough Loaf to 1 Bread bag per unit | Review the full list and save the revision |
| Inventory management → Suppliers | Add supplier City Mill · Edit supplier City Mill · Show suppliers | Owner or Executive Chef confirms profile changes |
| Inventory management → Purchasing | Create indent for low stock · Show indents · New quotation from City Mill for IND-2 · Create PO from Q-3 · Show PO-4 · Print PO-4 · Close PO-4 | Review quantities and offers. Owner or Executive Chef confirms issue or closure. Print manually. |
| Inventory management → Read document | Read quotation · Read indent · Read purchase order · Read invoice | Pick a file, take a photo or paste text. Confirm every extracted field in the regular editor. |
| Inventory management → Purchase bills | Receive invoice for PO-4 | Check received quantities and lots, acknowledge differences, then post once |
| Inventory management → Price movement | Show prices for Wheat flour from City Mill between 2025-01-01 and 2025-03-31 | Check invoice dates, units and net prices |
| Inventory management → Material stock | Open inventory management · Show material catalogue · Show ingredients · Show low stock materials · Show expired materials | Check the filter and choose an item |
| Inventory management → Add material | Add ingredient Malted flour · Add packaging Pastry sleeve | Choose a category, check the optional item code, reorder level and supplier details, then confirm |
| Inventory management → Edit material | Edit material ING-0001 | Check HSN, supplier GTIN and reorder level. Confirm changes. |
| Inventory management → Item details | Show stock of Wheat flour · Trace material ING-0001 | Review balances and expand a batch to see outlet stock and sales |
| Inventory management → Purchase bills | New purchase bill from City Mill invoice CM-01 | Check the date, enter the delivery lines, review and post once |
| Inventory management → Search purchase bills | Show purchase bills from City Mill · Print purchase bill CM-01 | Choose an exact invoice, inspect the saved copy and press Print bill |
| Inventory management → Receive materials | Receive materials · Receive 10 units of Bread bag · Receive 2 kg of ING-0001 | Confirm the unpriced delivery only if it was not posted by bill |
| Inventory management → Issue stock | Issue 5 g of Coffee beans because grinder calibration | Production staff verify quantity and reason, then confirm |
| Inventory management → Purchase bills → Supplier balances | Show supplier balances | Inspect amounts due and credits |
| Purchase bills → Record payment | Record payment for purchase bill CM-01 | Owner enters the payment reference, date and amount, reviews and confirms |
| Purchase bills → Add credit note | Record credit note for purchase bill CM-01 | Owner reviews a price credit that leaves quantity unchanged |
| Purchase bills → Return stock | Return stock for purchase bill CM-01 | Owner or Executive Chef checks the lot and credit, then confirms |
| Inventory management → History | Show material history | Check movements, allocations and reviewed reports |
| Inventory management → Count stock | Count 500 g of Wheat flour because shift check | Check the variance and submit it for review |
| Inventory management → Report disposal | Dispose 1 unit of Bread bag because torn | Choose a supplier lot if applicable, set aside the stock and submit the report |
| Inventory management → Pending reports | Approve packaging Bread bag | Owner or Executive Chef checks the reason and confirms |
| Batches → Start | Start batch #1 for 8 units, ready 2026-12-15 16:30 IST | Choose a future time and review any shortage |
| Batches → Requests | Cancel remaining request #1 for batch 1 | Check the remaining quantity before cancelling |
| Batches → Transfers → Arrived at outlet | Receive 4 expired units from batch 1 at outlet | Outlet staff verify the actual count, enter a reason, attach evidence and confirm |
| Batches → Transfers → Returned to bakery | Return 3 expired units from batch 1 to bakery | Bakery staff check the [expired transfer](../10-modules/12-batches/expired-transfers.md), give a reason, attach a photo and confirm |
| Batches → Waste | Report 1 unit as outlet waste from batch 1 | Supply a reason and photo before submitting |
| Batches → Waste awaiting review | Approve waste report #1 for batch 1 | An administrator reviews the photo and decides |
| Night close → Trading period | Show previous night close | Check the period before editing counts |
| Night close → Counts and cash | Set outlet count for batch 1 to 2 | Complete the physical count and cash, then submit |
| Night close → Close settings | Set trading day cutoff to 02:00 | Admin reviews the time, saves and checks the [effective date](../10-modules/32-shifts/trading-cutoff.md) |
| Night close → Close settings | Set second signer to owner | An administrator selects a valid account and saves |
| Counter → Charge | Review UPI checkout · Review card checkout | Verify the received amount on the payment device. Confirm once in the [checkout review](../10-modules/30-finance/counter-payments.md). |
| Counter → Charge → Split | Review split checkout with ₹100 cash and ₹200 UPI | Review or edit the proposed amounts. The cashier confirms after collecting each portion. |
| Pre-order refunds | Approve advance refund for pre-order B12 | The Executive Chef or Owner reviews the original receipt and payout method and confirms the approval. “Record advance refund for pre-order B12” opens the counter review after approval. [Walkthrough](../10-modules/30-finance/preorder-refunds.md) |
| Checkout → UPI | Review sandbox UPI checkout | The cashier explicitly requests a practice QR, checks the verified status and finishes checkout. [Walkthrough](../10-modules/30-finance/sandbox-upi.md) |
| Settings → Payments → Sandbox UPI | Open sandbox UPI simulator | The Owner chooses a bill reference and simulates its outcome. The server validates it against the original bill. [Walkthrough](../10-modules/30-finance/sandbox-upi.md) |
| Settings → Payments | Open payment settings | The Owner reviews the current outlet policy. “Enable demand drafts” prepares the same private draft. “Test simulated payment gateway” opens the fictional gateway test. [Walkthrough](../10-modules/30-finance/payment-settings.md) |
| Books → Demand drafts | Show demand drafts | The Owner selects the invoice or instrument, enters private details and confirms receipt, clearance or return. [Walkthrough](../10-modules/30-finance/payment-settings.md#accept-a-demand-draft) |
| Sales → Pre-order advances | Record a ₹200 advance for pre-order 12 | Enter the booking number and review the received amount and method. The cashier confirms once. [Walkthrough](../10-modules/30-finance/preorder-advances.md) |
| Night close → Current trading day | Reconcile today's collections | [Review the same cash, UPI and card totals](../10-modules/32-shifts/collections.md) with counter access |
| Night close → Refresh | Recount night close | [Review late receipts](../10-modules/32-shifts/late-sales.md), count again and submit for a separate signature |
| Night close → Sign off | Sign night close | Only the designated second account can sign |
| Night close → Stock shortages | Show stock shortages | Check the original count, location and any reservation conflict |
| Night close → Mark found | Mark shortage #1 as found | Owner or assigned Executive Chef verifies the units located, enters a reason and confirms. Any remainder stays on hold. |
| Night close → Confirm missing | Confirm shortage #1 as missing | Owner or assigned Executive Chef checks the [shortage](../10-modules/32-shifts/stock-shortages.md), resolves conflicts, gives a reason and confirms the loss |
| Staff → Add account | Create barista sam · Create executive chef ravi | The owner supplies a password in the form and confirms |
| Settings → General → [Legal company](../10-modules/01-master-data/company.md) | Set the legal company to Example Foods Private Limited, a private limited company. | Owner only. Review the name and explicit type. Confirm once. A name alone leaves type unselected. |
| Settings → General → Trading brand | Link the current trading brand to my company | Owner reviews both names. Ask “Show which company runs this café” to reopen. |
| Settings → General → Operating sites | Add site BAK at Basement in Maharashtra for bakery production | Owner reviews the exact site and activities. One confirmation adds one site. |
| Settings → General → Registrations | Record site BAK as unregistered from 2026-04-01 through 2027-03-31 | Owner reviews site and dates. A registered site also needs its GSTIN. |
| Settings → Company profile → Company information | Set company abbreviation to EFP | Review corporate identifiers and the financial year start. |
| Settings → Company profile → Addresses and contacts | Set company phone to 9876543210 | Review the private company contacts and three office addresses. |
| Settings → Company profile → Directors and signatories | Add director Asha Rao | Review one term and authority. Ask “Show authorised signatories” for current signers. |
| Settings → Company profile → Tax and licences | Show all company registrations | Check P01 GST records, missing details, site licences and expiry reminders. |
| Settings → Company profile → Bank accounts | Add bank account | Review bank details and default uses. No payment is initiated. |
| Settings → Company profile → Documents | Add director signature | Choose a director and image. Confirm the linked file. |
| Settings → Company profile → Documents | Add payment QR | Check the account and image before uploading. No payment occurs. |
| Settings → Company profile → Documents | Show company documents | Select a version to download as Owner. |
| Settings → Company profile → Tax and licences | Which GSTIN applies to the bakery? | Check current coverage and resolve any ambiguous sites. |
| Settings → Company profile → Tax and licences | Which licences are expiring in the next 60 days? | Review validity dates before arranging renewals. |
| Settings → Company profile → Tax and licences | Identify missing statutory information in our company profile | Confirm legal applicability manually. |
| Settings → Company profile → Documents | Extract the company details from this incorporation certificate | Choose a local file, check extracted details and explicitly confirm any change. |
| Books → Entries | Show book entries | Review dated postings and their confirmed lines. |
| Books → Trial balance | Show trial balance for period starting 2026-04-01 | Read that date range, compare both sides and expand an account to trace posted entries. |
| Books → History | Show books history | Read the company record, actor and time. |
| Books → Accounts | Show chart of accounts | Read the chart without creating accounts. |
| Books → Periods | Show accounting periods | Inspect explicit posting intervals. |
| Books → Accounts → Add account | Add asset account 1100 Bank | Review the code, name and class. Confirm. Repeat with “Add equity account 3000 Capital”. |
| Books → Periods → Add period | Open accounting period from 2026-04-01 to 2026-04-30 | Review both dates, confirm and inspect the open period. Add May separately. |
| Books → Entries → Opening balances | Open balances on 2026-04-01 debit 1100 1000 credit 3000 1000 | Review the two accounts and ₹1,000 on each side. Add a narration. Confirm the opening once. |
| Books → Entries → New journal | Create journal on 2026-04-06 debit 5000 125.50 credit 1100 125.50 | First add expense account 5000 Packaging. Check the date and lines. Enter a narration, review and confirm. |
| Books → Entries → Reverse entry | Reverse entry 6 | Find the original by its displayed number. Choose a date and explain why. Check the opposite lines and confirm. |
| Books → Periods → Lock period | Lock accounting period starting 2026-04-01 | Review the period and reason, then confirm the permanent lock. Check its history. |
| Books → Trial balance | Show the opening trial balance | Check the original opening. Select a period to compare carried balances, movements and closing balances against entries. |
| Settings → General → Record mapping | Preview existing record mapping | Owner only. Inspect proposed matches and unresolved records. No migration is performed. |
| Settings → General | Set default order type to Takeaway | Check the draft and save |
| Settings → Receipt | Set receipt footer to Thank you | Check the text and save |
| Settings → Branding | Upload secondary logo | Choose the file locally, inspect the preview and save |
| Settings → AI | Open AI settings | Configure the URL, key and connection in Settings only |

For more examples see the [original model-backed workflows](ask-aurvenik.md), [reviewed counter actions](../10-modules/18-pos/counter-prompts.md) and [inventory trial](../10-modules/08-inventory/production-inputs.md). A prompt cannot attach a file, take a photo, supply credentials, sign for another user, trigger a physical print or declare a payment complete.

## How the architecture holds

- **Scope** — The [operations package](../../modules/operations/index.ts) defines task permissions, input parsers, destination handlers and review policies. [Local registrations](../../shared/operations.ts) pair each feature parser with its task and operation-level permission. Both the server and the examples use these registrations. Model-backed tools keep their existing strict output schemas and tests.
- **Contract** — Resolve a single typed destination. Check access before opening it. Send the original prompt to the destination once. Resolve records locally and reject ambiguity. Recheck authorization in the business API on confirmation. Passwords, contact settings, connection details and sensitive account prompts stay outside inference. Keep all credentials out of prompts.
- **Repetition** — Asking twice can show another draft. No prompt records a business change by itself. The same screen handles review and retries, including exact batch reservations and signed material variances. A shortage override is bound to the inventory revision the chef saw. A change in stock requires fresh review.
- **Stop and evidence** — Run the [registry tests](../../modules/operations/index.test.ts), [permission checks](../../server/assistant/promptAccess.test.ts) and the browser tests for prompt-library, counter-prompts, browse-prompts, stock-prompts, closing-prompts, settings-prompts and inventory. Check role filtering, retained manual drafts, stale results and no writes before confirmation.

## v0.1.40 · Prompt safety checks

**ASK-005 · Protect staff credentials.** “Reset password for sam” may open the local staff form. Enter credentials only in the form. Requests containing recognizable PIN or passcode details must stop before model inference, including direct proposal calls. Repeated requests must make zero model calls and leave staff records unchanged. Check the [local guard](../../shared/staffPrompt.ts) and [API tests](../../server/directory.test.ts). Phrase matching cannot identify every secret.

**ASK-006 · Match the sales report.** Compare “Tell me the total sales today” with Sales and “Give me the product by sales for today” with Sales → Products. The [sales scope check](../../server/assistant/salesScope.ts) rejects a mismatched classification or a recognized unsupported period before reading today's data. The operator can rephrase or open Sales. The [routing tests](../../tests/assistant-routing.test.ts) cover correct classifications, conflicting answers, dates and time ranges. Repeating a question never changes a sale. This check does not add historical reporting.

## Limits to keep visible

Account creation on first launch, sign-in and switching accounts require the credential forms. A prompted order and a manual order use the same recipe deduction at checkout. The global prompt box supports local examples and reports during an inference outage or with the model disabled. Unsupported wording can require a clearer request or manual entry. Closing drafts persist while the workspace remains open. Finish, cancel or hold an unpaid order before closing the tab or changing its staff account. This release does not recover another user's abandoned tab. Long-term forecasting, supplier costing and marketing campaigns are separate work.

## P10 OB-02B · Cancel an unpaid ticket

“Review kitchen cancellation for Table 4” and “Discard Table 4” open the same review as **Held orders → Discard**. “Show kitchen cancellation for ticket 42” and **Cancellations** read the saved notice at the mapped outlet. The [local parser](../../shared/counterPrompt.ts) runs without a model. Only an authorized counter operator can confirm or print. [Operator steps](../10-modules/18-pos/kitchen-cancellation.md) · [practice results](../18-progress/ob02b-evidence.md).
