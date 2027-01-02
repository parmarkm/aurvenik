# Aurvenik · v0.1.118 counter demo

Practice a cash sale, reopen the receipt and check today's takings. The counter uses an editable sample menu and stores sales on the machine running Aurvenik. No payment provider, printer or AI model is needed.

[Current release and next task](docs/18-progress/current-status.md) · [What works and what is pending](docs/18-progress/v0.1.59-baseline.md) · [Development roadmap](docs/15-roadmap/development.md)

**Sales and billing** — As Owner, open **Workspaces → Books → Billing** or ask “Prepare this wholesale invoice”. [Set up practice accounts and dated sale rules](docs/10-modules/30-finance/billing.md) before issuing. Open **POS billing** or ask “Configure POS billing” to [approve both receipt formats and item rules once](docs/10-modules/30-finance/billing.md#automatic-pos-billing). Once active, confirming payment issues the bill and posts the sale. While off or paused, use **Bill a receipt** for an unbilled paid sale. Use **New sale** for a fresh cash or credit order. Review pre-orders, receivables, linked notes and A4 or thermal copies here. Continue with fictional data only.

**Sale returns** — At a mapped outlet, use **Workspaces → Sales → Sale returns** or ask “Review the reversal for receipt 12”. The Owner can [approve a full billed non-member retail return](docs/10-modules/30-finance/billing.md#completed-sale-returns). After the simulated exchange, the Owner, Café or Barista can record the original cash, UPI or card split. This records the refund without transferring money or putting returned food back on sale.

**Check a bill before payment** — Add items and select **Review total** or ask “Explain this bill.” Owner, Café and Barista can check prices and included GST locally. With automatic billing off, the review shows menu prices and **GST unavailable**. [OB-03A](docs/15-roadmap/ordering-and-billing.md#ob-03a--review-the-payable-amount) exercises discounts with fictional test decisions only. **Back to basket** returns to ordinary checkout.

**Check the outlet first** — On the **Point of sale** screen select **Member** in **Current order**. The app checks local setup before showing the private form. If setup is incomplete, the Owner can choose **Open POS settings** or go to **Workspaces → Settings → POS**. See [how to assign the outlet](docs/00-index/employees.md#check-the-counter-outlet). Staff can continue at regular prices. The demo and connected practice counter have separate settings and accounts.

**Walk-in or ARK** — Start with **Non-member** for regular prices. For a member, choose **Member** before the first item or ask “Find a member for this order.” For the demo, use sample cards only. Obtain permission, then scan a QR or Code 128 barcode with a keyboard scanner in the private form, or enter a full ID or verified mobile. Compare the masked card with the presenter and select **Verify member**. Check the name, rate and any shared preferences. Select **Back to basket** and add items. Scans before the first item last up to five minutes. After scanning a populated basket, repeat the check if it changes. Choose **Non-member** explicitly to drop a check.

**Practice discounts** — Use `pnpm dev:demo` without device credentials. Try fictional family card `NUARK-A7K92P` or primary `NUARK-P4M8CX`. Select **Review discount** or ask “Show this order’s member discount.” On a fresh practice counter the ₹180 cappuccino and loaf cost ₹153 after ₹18 lifetime saving and ₹9 extra on the coffee. Check the amount before confirming **Charge**. One paid order records one local request. No points move.

**Connected laptop** — Run `pnpm dev:ark` with the provisioned device file `.aurvenik/device/counter.env` (owner-only, excluded from Git). It binds to loopback and stores practice data under `.aurvenik/connected/practice-counter` by default. Open `http://127.0.0.1:3001`. Sign in as the Owner for this counter. Check for **Nu’Ark · Read-only** in **Member** before entering any private details. That label identifies the configured reader. Only a successful lookup confirms the connection. The [protected reader](docs/11-integrations/ark-counter.md) replaces the sample directory. Use the full QR, barcode or ID, including all 16 hexadecimal characters on older cards, or the verified Indian mobile (+91). A website match shows **Profile only**. It cannot authorize a payment. Use a consenting adult's card and end the check without recording a sale. To disconnect, stop the process. Revoke the device secret on the private API if the laptop is retired or compromised.

**Counter payments** — Choose **Charge** and select Cash, UPI, Card or Split. Confirm the amount received to record one sale. The Owner can [set up separate clearing accounts](docs/10-modules/30-finance/counter-payments.md) for digital payments.

**Kitchen queue** — At a mapped outlet, hold an order and open **Workspaces → Dashboard → Kitchen queue** or ask “Show kitchen queue”. Production staff confirm preparation and readiness. Counter staff can confirm handoff once the order is ready and paid. Look up the KOT number before repeating any physical step. [Roles, prompts and recovery](docs/10-modules/21-kitchen/held-ticket.md#preparation-and-handoff)

**Pre-order collection** — After final billing, use **Sales or Pre-orders → Check pickup** or ask “Record handover for pre-order B12”. Check the receipt, quantities and collector privately. Choose **Confirm handover** at the exchange. If a time is already recorded, stop. [Pickup permissions and recovery](docs/10-modules/18-pos/preorder-permissions.md#record-a-handover)

**Pre-order advances** — After setting a customer advance account and booking terms, open **Sales → Pre-order advances**. The cashier records the receipt. The Owner applies it on the pickup invoice. [Practice walkthrough](docs/10-modules/30-finance/preorder-advances.md)

**Collections by payment method** — Open **Workspaces → Night close** or ask “Reconcile today's collections”. Compare the physical count with expected cash. The [collection summary](docs/10-modules/32-shifts/collections.md) shows recorded UPI and card separately. Submit to the designated second signer.

**Customers at the counter** — Walk-in stays selected by default. After recording a company, add an item and choose **Customer** in the basket or ask “Find this consenting customer”. Share the [privacy notice](docs/10-modules/26-customers/privacy.md) with a fictional adult, ask before searching or saving, then confirm separate permission to link the purchase. Confirm cash and check **Order history** with their permission. Only an Owner can open Settings or review customer erasure. Phone verification is optional and delivery is off by default. Follow the [customer walkthrough](docs/10-modules/26-customers/customers.md) for permissions, verification and recovery.

**Company setup** — Run `pnpm dev:demo` and sign in as Owner. Open **Workspaces → Settings → General**. Follow the [practice guide](docs/10-modules/01-master-data/company.md) to record a fictional legal company, link the saved trading name, add the bakery and café, and record each site’s reviewed registration periods. Check carefully before confirming. The legal company, sites and periods are read-only once saved.

Choose **Preview mapping** or ask “Preview existing record mapping”. Review proposed matches and unresolved sales, bills and batches without changing any records. See the [P01 test results and limits](docs/18-progress/p01-evidence.md).

**Private company profile** — As Owner, open **Settings → Company profile** after recording the legal company in General. **Company information** holds CIN, PAN and TAN. **Tax and licences → Add registration** records a site GSTIN using the same history as General. Add private contacts, director terms, signing authority, bank defaults and supporting documents in the other sections. Try “Show authorised signatories” or “Which GSTIN applies to the bakery?”

Use [the walkthrough](docs/10-modules/01-master-data/profile.md) with fictional values. [Practice evidence](docs/18-progress/p01a-evidence.md) covers the checks and rollout limits. Protect the local data directory, backups and downloaded documents. No official registry checks or bank transactions run in the demo.

**Practice books** — Sign in as Owner, record the legal company in General, then open **Workspaces → Books**. Use fictional figures. Try “Add asset account 1100 Bank” and inspect the review before confirming. See the [walkthrough](docs/10-modules/30-finance/books.md) and [test evidence](docs/18-progress/p02-evidence.md). Add accounting periods, enter opening balances and record manual journals. Review corrections and permanent locks in date order. Choose **Trial balance** or ask “Show the opening trial balance.” Existing sales, bank profiles and supplier bills do not create ledger entries.

**Employees and access** — Sign in as Owner and open **Workspaces → Staff → Employees**, or ask “Show employees”. Follow the [practice walkthrough](docs/00-index/employees.md) to record a person, link an account and assign bakery or outlet duties. Existing unlinked accounts keep their previous permissions. Only the Owner or an Executive Chef assigned to the location can decide a stock shortage.

**Practice GST** — As Owner, open **Workspaces → Books → GST & tax** or ask “Show GST rules”. After setting up a registered site and a dated practice rule, add a menu item to the cart and ask “Explain the tax on this order”. Follow the [sale, purchase and transfer walkthrough](docs/10-modules/30-finance/gst.md) for sample inputs. These checks leave the checkout, receipts and ledger unchanged. Rates require independent review before live use.

**Supplier payables and ITC** — Sign in as Owner and open **Workspaces → Books → Payables** or ask “Open payables”. Use [the practice walkthrough](docs/10-modules/30-finance/payables.md) to post existing invoices, match deliveries, record supplier advances and payments, return stock and review line-level credit. No bank transfer or GST filing is sent.

## Run locally

Use Node.js 24 and pnpm 11.25.0. From the repository root, install once and start the counter.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the address printed in the terminal. The default is loopback on port 3000. Stop with Ctrl+C. Run `pnpm dev` again after source changes. It builds the UI and starts Fastify. To reuse an existing build, run `pnpm start`.

**First launch** — Create your owner account on the counter computer. An existing installation with staff accounts asks you to sign in. Use **Workspaces → Staff** to add named staff and review permissions. **Switch account** verifies the next person's password without signing out first. Both start commands require accounts. See [staff access](docs/00-index/staff-accounts.md).

**Recipe development** — Open **Workspaces → Recipes** after confirming the bakery site under **Staff → Employees**. Start with **Import** or ask “Check my R04 upload”. Use the [recipe trials walkthrough](docs/10-modules/06-recipes/trials.md) for reference matches, ingredient picks, trial safety and kitchen SOPs. The [practice checks](docs/18-progress/p05a-evidence.md) distinguish the private F01 rehearsal from synthetic full-scope data. The practice build includes no private recipes. After the first managed trial at a site, open its run to issue materials.

**Site stock** — Open **Workspaces → Inventory management → Site stock**. Select a company site. Follow the [practice guide](docs/10-modules/08-inventory/site-stock.md) to receive 10 kg once, match separate 6 kg and 4 kg invoices, estimate purchases and record trial issues and safe returns. “Show site stock” and “Match a supplier invoice” open the same workspace with the model off. [Verification and limits](docs/18-progress/p05-evidence.md).

**Materials** — Open **Workspaces → Inventory management** as Owner, Executive Chef or Bakery. Search 870 starter items, add a missing ingredient or open **Purchase bills** to receive a delivery with prices, lot numbers and expiry. The [materials guide](docs/10-modules/08-inventory/materials-workspace.md) follows two flour lots and bread bags through a production run, transfer and sale. Existing balances carry over. Starter entries add no stock.

**Background intelligence** — Leave the local server running. Open **Workspaces → Dashboard → Background intelligence** as Owner, Executive Chef or Bakery. The [shift guide](docs/10-modules/12-batches/background-intelligence.md) shows how to review production and material risks and follow them into the relevant workspace. No model or browser session is needed for the checks.

**Forecast learning** — Choose a product in **Production advice → Forecast accuracy**, or ask “Show forecast accuracy for Cappuccino”. Compare the previous 28 days with paid sales and see when a correction is justified. See the [learning guide](docs/10-modules/12-batches/forecast-learning.md).

**Production advice** — In **Workspaces → Batches**, choose **Production advice** or ask “What should I bake today?” Compare sales forecasts with finished stock, work underway and ingredient shortages. Try the [14-croissant exercise](docs/10-modules/12-batches/production-advice.md) to see what you can bake and what it would cost. Forecasts work offline. **Ask AI to prioritise** uses the configured model on request.

**Recipes and production** — In **Workspaces → Recipes**, save the finished quantity and total weights together. A recipe for six croissants can make 6, 12 or 18 at a time. A four-serving latte recipe can be sold one cup at a time. Try the [bakery and café walkthrough](docs/10-modules/06-recipes/recipe-quantities.md) or see the [stock preview](docs/05-ux-design/counter/recipe-stock.png).

**Stock alerts** — In **Inventory management → Stock alerts**, check which materials may run out and when to request a delivery. See the [planning guide](docs/10-modules/08-inventory/stock-alerts.md) for shelf life, waste, supplier credit and festival dates. Try “What should I order today?” or “Show forecast for Coffee beans”. Review the proposed indent before saving.

**Outlet deliveries** — As Barista, Café or Receiving helper, open **Workspaces → [Receive products](docs/05-ux-design/counter/receive-products.png)**. Open a dispatched batch and enter the quantity that arrived. The owner can receive finished products in **Batches**. Enter ingredients and packaging separately in **Inventory management**.

**Purchasing** — Try the [two-delivery exercise](docs/10-modules/09-purchasing/material-purchases.md) under **Inventory management**. Register suppliers, raise a low-stock indent, compare quotations and issue a printable PO. Accept invoices against outstanding quantities. Local PDF and photo reading fills editable drafts. The price chart links back to supplier invoices.

**Upgrading an existing menu** — Open **Workspaces → Menu items** as admin. For **No outlet stock**, check the received quantity and select the correct [stock rule](docs/10-modules/14-barcodes/stock-rules.md) before selling. Old items without a rule use **Bakery batch** until reviewed. Existing receipts and counts stay intact.

**Trying the coffee and bread sale** — Run `pnpm dev:demo` for a separate counter on port 3001. Practice stock includes 12 loaves and ingredients for 10 cappuccinos. The regular `pnpm dev` counter adds no stock. Review **Recipes → Cappuccino** before selling. The sample uses 18 g of Coffee beans and 120 g of Milk per cup. Receive those materials in grams first. Your saved recipe takes precedence.

For a shared shift, use a separate account for each operator. Never enter a password into Ask AI.

**Practice data only.** The [v0.1.50 Nu’Ark shift trial](docs/18-progress/operational-foundation.md) shows the three-account trial, its stock and cash totals and the open risks. The [late-sale correction](docs/10-modules/32-shifts/late-sales.md) now requires a recount and fresh sign-off. A [short count](docs/10-modules/32-shifts/stock-shortages.md) now puts the missing units on hold. Only **Made to order** items can sell without received stock.

## Find a workflow

Owner, Café and Barista accounts open on **Point of sale**. On a phone the shortcut reads **POS**. Choose **Workspaces** at the top right to see the signed-in role, installed version and available pages. Press Escape to close it. The POS shortcut shows the number of items in your open order when you switch pages.

| Task | Where to go |
| --- | --- |
| Take an order, hold it or charge cash | **Point of sale** → **Order with AI**, **Held orders** or **Charge** |
| Recover an interrupted order | **Point of sale → Held orders → Open carts** |
| See today's receipts and product totals | **Workspaces → Sales** → **Receipts** or **Products** |
| Check how much to bake and how many drinks the café can serve | **Workspaces → Batches → Production advice** |
| Review background production and supply risks | **Workspaces → Dashboard → Background intelligence** |
| See production, transfers, sellable units, expiry and requests live | **Workspaces → Dashboard** |
| Trace changes by batch, receipt or staff member | Sign in as an admin → **Workspaces → Activity log** |
| Add staff and manage roles | Sign in as Owner → **Workspaces → Staff → Accounts** |
| Record employees and assign duties | **Staff → Employees** |
| Review shortages as an assigned Executive Chef | **Workspaces → Stock shortages** |
| Change ingredients or set yield | **Workspaces → Recipes** → choose an item |
| Find or add an ingredient, change the reorder level or record unpriced stock | **Workspaces → Inventory management** |
| Receive at a site, split an invoice, estimate a purchase or reconcile a trial issue | **Inventory management → Site stock** |
| Check shortages, waste, prices, credit and delivery dates | **Inventory management → Stock alerts** |
| Register a supplier and review bills, balances and quotations | **Inventory management → Suppliers** |
| Raise an indent, compare quotations or issue an order | **Inventory management → Purchasing** |
| Read a PDF, PNG or JPEG into an editable purchase draft | **Inventory management → Purchasing → Read document** |
| Compare daily prices and check the original invoice | **Inventory management → Price movement** |
| Post or reprint an invoice, check supplier balances, record a payment, credit or return | **Inventory management → Purchase bills** |
| Record stock used outside production and sales | **Inventory management → Material stock → select item → Issue stock** |
| See lots, count stock, review disposal and trace production to sale | **Inventory management → Material stock** → select an item |
| Update the production stage, enter expiry or preview a [finished batch label](docs/10-modules/12-batches/production-lifecycle.md) | **Workspaces → Batches** → open a plan and check actual output before printing |
| Plan production, dispatch or report bakery damage | **Workspaces → Batches** → open a saved plan |
| Match a [bulk or individual delivery](docs/10-modules/12-batches/dispatch-matching.md) | **Receive products → open a completed batch → Transfers** → select the dispatch and confirm what arrived |
| Account for goods that expired on the way | **Receive products → open the batch → Transfers → Expired in transit** |
| Check counts and cash, review shortages or sign a close | **Workspaces → Night close** |
| Receive bought-in products for resale | **Workspaces → Receive products → Receive resale product** |
| Edit products, prices, stock rules and barcodes | **Workspaces → Menu items** |
| Configure business details, branding, receipts, AI or customer OTP as Owner | **Workspaces → Settings** |

[Counter screenshot](docs/05-ux-design/counter/checkout.png) · [Workspace menu](docs/05-ux-design/counter/workspaces.png) · [Completed batch](docs/05-ux-design/counter/batch-actions.png) · [Owner setup](docs/05-ux-design/counter/owner-setup.png) · [Staff permissions](docs/05-ux-design/counter/staff-roles.png) · [Coffee stock after checkout](docs/05-ux-design/counter/coffee-stock.png) · [Dashboard](docs/05-ux-design/counter/dashboard.png) · [Inventory management](docs/05-ux-design/counter/materials.png) · [Wheat flour trace](docs/05-ux-design/counter/material-trace.png) · [Mobile prompts](docs/05-ux-design/counter/prompt-library.png) · [Stock shortages](docs/05-ux-design/counter/stock-shortage.png) · [Mobile stock review](docs/05-ux-design/counter/stock-recovery-mobile.png)

## Try the first sale

Use `pnpm dev:demo` or receive bread at the outlet and ingredients in Inventory management first. The sample delivery has seven days of shelf life. Restarting the demo preserves its remaining quantity and expiry.

**Before the first coffee sale**, sign in as Owner and open **Recipes → Cappuccino → Sale review → Review for sale**. Check the yield, measured ingredients and packaging. Select **None required** only if no packaging is needed. Select **Confirm approval**. [Recipe clearance](docs/10-modules/06-recipes/sale-clearance.md) is specific to this version. A fresh demo also needs this decision.

1. Add two **Cappuccinos** and one **Sourdough Loaf**. Tap minus once beside Cappuccino. On a phone, tap **View order** first.
2. Check **₹180**. Ask “Can I charge this order?” for a [local review](docs/10-modules/18-pos/sale-readiness.md) or choose **Charge** for the same checks. If paused, correct the issue and select **Check again**. Once ready, choose **Charge** and **Confirm cash**. Check the receipt and start a **New order**.
3. Open **Workspaces → Sales**. Select the receipt to reopen it. Restart the app and check the sale is still there.
4. Repeat the same purchase intentionally. On a fresh counter, the day's sales should now be ₹360.

If the response is lost, use **Retry checkout** in the same tab. This reuses the original request ID even after a page refresh. Closing that tab can lose the pending ID. Check **Sales** before entering another order. For an unpaid cart with a saved reservation, check **Held orders → Open carts** before starting over.

## Try the AI actions

Open **Ask AI → Browse prompts by workspace** on any signed-in page for [examples and permissions](docs/07-ai/action-guide.md). Try “Summarize menu”, “Show details”, then “Next page”. Local commands and reports remain available when the model is off. Model examples use the configured API. For a dashboard with multiple issues, **Prioritize with AI** asks the configured model to order issue types and counts. The application supplies the figures.

With the model enabled, **Start with an example** fills the request box and leaves the text editable. Change the quantities, item or table name, then press Enter or the arrow to send. Use Shift+Enter for a new line. The quick lookups for total sales, product sales, the latest receipt and the latest invoice run immediately.

For a test without writing business records, use **Settings → AI → Test AI workflows → Run all checks**. All 12 prompts use sample data. The [counter walkthrough](docs/00-index/counter-walkthrough.md) covers the screen and prompt paths on your own installation.

## Take an order by prompt

Once the AI API is enabled, select **Order with AI** next to the menu search. Try “Two cappuccinos and one sourdough loaf, takeaway.” Choose **Review order** to see ₹300. Check every line and select **Apply to order**. Type “Make that one cappuccino.” and check the new total of ₹180. You can also tap minus in the basket.

- **Cancel** leaves the basket alone. Changing the order by hand invalidates an earlier preview.
- Mention each item's name and quantity. Try “Remove the bread”, “Change to dine in” or “Clear the order”. If several cakes match, specify which one.
- The model receives the typed request. Aurvenik checks menu names and quantities and calculates prices. A model can misunderstand a prompt, so review the proposed result. **Charge → Confirm cash** is always a separate manual step.
- Use the menu if the model is unavailable. For a shortcut from any page, select **Ask AI**. Ask about sales or a receipt, or type a single order, hold, menu, recipe or batch request. A change opens the matching review screen. See [examples and safeguards](docs/07-ai/ask-aurvenik.md).

## Set an unpaid order aside

Open **Held orders**, enter a label or ask “Hold this order as Table 4”, then choose **Hold order**. Serve the next customer. Back at an empty basket, select the saved entry or ask “Resume Table 4” and confirm. Review current prices before charging. **Put back** retains the original hold and drops local edits after confirmation. See [held order checks](docs/10-modules/19-orders/held-orders.md) for retries and discard.

**Charge** reserves a resumed order while you confirm cash. If you see **Payment unavailable**, check the original window and any cash already received before trying again.

**Recover after an interruption** — From an empty order, choose **Held orders → Open carts** or ask “Show open carts”. Review the operator, service and items before moving a cart here. A signed-in admin can release an abandoned cart after checking for a waiting customer and recording a reason. See [cart recovery](docs/10-modules/18-pos/cart-recovery.md).

If the reply to **Hold order** is lost, choose **Retry hold** before serving the next customer. A reload in the same tab keeps the approved request. If you close the tab, check **Held orders** and **Sales** before entering the order again.

## Print a kitchen ticket

Hold the order as **Table 4**. Open **Held orders** and choose the chef hat for that row, or ask “Print kitchen ticket for Table 4”. The [kitchen ticket](docs/10-modules/21-kitchen/held-ticket.md) shows the original saved items without prices. Check for later changes with the kitchen before choosing **Print ticket**.

## Manage the menu

Choose **Menu items → Add item** or **Edit with AI**. Try “Add Mango Tart in Desserts for ₹95.50”. Leave **Barcode** blank, scan or type a retail code, or choose **Generate**. Choose a **Stock rule**, review the form and select **Save item**. Click an existing item to change its price or category, or clear **Available for sale** to archive it. The [menu brief](docs/10-modules/17-menu-management/counter-menu.md) includes rename and restore examples. Prices in saved receipts stay unchanged.

If another window edits the menu, refresh the list before taking a payment. When a price change blocks checkout, review the new total and reconcile any cash already received. A retry of a completed sale still opens the original receipt.

| Stock rule | When staff can sell |
| --- | --- |
| Bakery batch | After the chef produces, the bakery dispatches and the outlet accepts the units |
| Bought for resale | After the outlet receives the supplier lot |
| Made to order | Checkout deducts the saved recipe and packaging. Missing yield or insufficient materials block payment. A product without a recipe remains untracked. |

The first saved plan or purchase locks the item's rule. A product barcode is optional for every stock rule. Select items by name or use a unique barcode of 6–18 digits. The new sample menu uses **Made to order** for drinks and meals and **Bakery batch** for bakery items and desserts.

## Receive stock for resale

Add Lime Soda with **Bought for resale** and leave its barcode blank. Open **Receive products → Receive resale product** as outlet staff, or **Batches → Receive resale product** as owner. Choose the item by name or scan a code if present. With AI enabled, try “Receive 6 of item Lime Soda”. Check the quantity, supplier lot, manufacture date and expiry. Choose **Review product receipt → Confirm product receipt**. If the reply is lost, use **Retry product receipt** in the same tab. Purchased units appear separately from bakery output on the dashboard and at close.

## Scan an item

Edit Cappuccino in **Menu items**, select **Made to order**, enter `00123456` in **Barcode** and choose **Save item**. Focus the POS search, or press `/` from outside a text box. Type the code and press Enter, or use a keyboard-mode scanner with an Enter suffix. Each scan adds one unit. Try “Add 2 of barcode 00123456” in **Order with AI**. See [barcode limits and device checks](docs/10-modules/14-barcodes/counter-scanning.md).

## Try a recipe change

Open **Recipes → Pineapple Cake**. Select the pencil beside Egg, or choose **Recipe AI** and type “Change pineapple cake recipe, change egg qty from 250g to 300g”. Check the editable suggestion, choose **Review recipe** and confirm **Save change**. The previous mass must match. For a menu item without a recipe, try “Generate a recipe for Butter Croissant for 6 units”. The sample recipe and AI suggestions are unverified practice data. See [recipe limits and checks](docs/10-modules/06-recipes/counter-recipes.md).

## Plan a batch of bread

Open **Workspaces → Recipes → Sourdough Loaf**. Check the recipe yield or set it if missing, then choose **Plan batch**. The new sample makes one loaf. Plans and production starts require whole multiples of that quantity. Packaging is specified per finished item. **Inventory management** tracks deliveries, use, counts and disposal. See [material accounting](docs/10-modules/08-inventory/production-inputs.md) for a trial with weighed ingredients and bags.

Open **Workspaces → Batches → Plan batch** and choose Sourdough Loaf, 10 packets and 7 days. Or try “Plan 10 bread packets, mfg today, exp +7 days” in **Ask AI**. Choose **Review plan** to see the projected dates and saved ingredients. Select **Save plan** to keep a snapshot. The [planning brief](docs/10-modules/12-batches/planning.md) covers ingredient weights, retries and limits.

Select a saved plan or ask “Print batch plan #0001”. Check the internal barcode and choose **Print plan** to open the system dialog. You can scan the ticket in **Search plans**. The ticket is for practice only.

### Follow one practice batch through the shift

Use a fresh `pnpm dev` database for these exact balances. The separate demo already has its own bread delivery. Each confirmation changes the saved records. The same workflow works with [separate staff accounts](docs/00-index/staff-accounts.md).

1. **Chef** — Open the saved plan. Set the expected ready time. If a material is short, record a delivery, reduce the number of whole recipes, or explain why you can proceed. Starting deducts the mix once. If you skip Start and record output directly, the full planned mix is deducted. Choose **Start production**, update the stage as work progresses, then check the actual expiry and **Confirm output** with 10 good units. The finished label carries the batch code.
2. **Chef or dispatch helper** — In **Transfers**, send 7. The batch now has 3 in the bakery and 7 in transit. None can be sold yet.
3. **Cashier or receiving helper** — Open **Workspaces → Receive products** and select the batch under **Incoming from bakery**. Refresh if necessary. Enter 7 under **Outlet receiving** and confirm. **POS** shows 10 available, 7 at the outlet and 3 in the bakery. Use **Restock** (truck icon on small screens) to request remaining bakery stock. The bakery sees it under **Requests**.
4. **Cashier** — Scan the displayed code in **Search menu** and press Enter for each piece. On a fresh database the first code is `P000001`. Sell 5 loaves for ₹300 cash. The outlet now has 2. The first cart reserves available outlet units until sale or release. Expired units stay in the physical count and are blocked from sale.
5. **Cashier and owner** — In the completed batch, select **Waste → Report waste**, add a quantity of 1, reason and photo. An admin opens **Waste awaiting review** to check the evidence and approve or reject. After approval the expected outlet count is 1.
6. **Night close** — For sign-off, the owner chooses a designated second signer in **Close settings**. A different cashier or admin submits the count. The designated signer refreshes the close and signs. This example leaves 3 in the bakery and 1 at the outlet.

To try a [missing unit](docs/10-modules/32-shifts/stock-shortages.md), skip step 5 and count 1 at the outlet against 2 expected. **Submit for second sign-off** puts 1 on hold immediately. As Owner, open **Night close → Stock shortages** or ask “Show stock shortages”. Choose **Mark found** or **Confirm missing**, enter a reason and confirm. Any units still missing stay unavailable across shifts.

**Changing closing time** — An admin can open **Night close → Close settings** or ask “Set trading day cutoff to 02:00”. Review and save. Until the first sale or submitted close the time applies immediately. After that, the current trading day keeps its original boundaries and the [new cutoff](docs/10-modules/32-shifts/trading-cutoff.md) applies at the end of the next trading day. Check the scheduled date in settings. Expiry still follows midnight IST.

If another sale arrives after submission or sign-off, open **Night close → Refresh** or ask “Recount night close”. Review the additional receipts, enter fresh cash and stock counts and choose **Submit recount**. The second signer reviews and signs again. **Earlier submissions** retains the original counts and any earlier signatures.

With AI enabled, try “Dispatch 7 units from batch 1” as chef and “Receive 7 units from batch 1” as cashier, using the actual batch number. Each [prompt](docs/07-ai/ask-aurvenik.md#ask-003--review-an-existing-batch-by-number) opens the corresponding form. Confirm once per movement, whether you started by typing or tapping.

The POS checks the stock rule before the first plan and blocks unavailable stock during reservation, hold and payment. Keep your owner credentials safe. Create separate named accounts for the staff handling the shift. Use sample data only.

### If a batch expires in transit

If the receiving screen was open overnight, refresh it first. Scan or select the batch and choose **Transfers**. Record only the quantity that arrived at the outlet or returned to the bakery. For a reviewed prompt, try “Receive 4 expired units from batch 1 at outlet” or “Return 3 expired units from batch 1 to bakery”. Check the destination and quantity, add a reason and a photo, then select **Confirm expired transfer**.

Set the goods aside. They remain in the physical count and off sale. The owner or Executive Chef reviews the evidence under **Waste** before disposal. If the report is rejected, correct the evidence at that location under **Waste**. The original movement remains recorded. See the [worked example and retry steps](docs/10-modules/12-batches/expired-transfers.md).

## Check sales by product

Choose **Sales → Products** or **Ask AI → Sales by product**. Try “Give me the product by sales for today”. Rank the list by revenue, quantity or orders. Use **View today’s sales directly** to get the same figures when the model is offline. [Report examples](docs/10-modules/33-reports/todays-products.md) explain how a renamed or repriced item appears.

## Find and print a receipt

Choose **Sales → Receipts** and search by receipt number. Alternatively, open **Ask AI** and try “Show the latest receipt” or “Print receipt #0001”. The lookup covers completed sales today. Check the original receipt and click **Print receipt** to open the system dialog. Choose a printer or save as PDF. Reprinting leaves sales unchanged. See [paper and printer checks](docs/10-modules/20-billing/receipt-printing.md).

## Add your logo and print an invoice

1. Save your business name in **Settings → General**. In **Receipts**, check contact visibility and set an optional thank-you message.
2. Open **Settings → Branding → Use Nu'Ark preset** or ask “Use the Nu’Ark preset”. Replace either logo if desired. Compare **A4 invoice** and **Receipt**, adjust the layout, print font or colours, then choose **Save changes**.
3. Complete a practice sale and choose **View invoice**. Alternatively, ask “Show the latest invoice”. Select **Print invoice** and choose A4 or Save as PDF. The original thermal receipt is available under **View receipt**.

The [branding guide](docs/09-core/configuration/branding.md) covers individual uploads, the local fonts and AI prompts. The demo checkout uses walk-in sales. Its receipts exclude the separate practice GST calculation. Earlier sales keep the original saved branding.

## Configure your counter

Sign in as **Owner** and open **Workspaces → Settings**. Each section has its own **Save changes** button. Preferences survive a restart. Server credentials are kept separately from the business database.

- **General** sets the business name, contact details and default order type. An order already in the basket keeps its current type.
- **Receipts** lets you preview the footer and choose whether to show contact details. Previous receipts keep the details recorded at checkout.
- **Branding** controls the primary logo for the counter and A4, the secondary receipt logo, print font, invoice layout and palette.
- **OTP** controls optional customer phone verification. Turn on **Enable customer OTP**, supply the HTTPS gateway URL and bearer token, then save. Turning it off and saving clears the gateway and cancels pending codes. The [setup and recovery guide](docs/10-modules/26-customers/customers.md#owner-setup) covers server credentials, existing environment settings and the provider contract.
- **AI** lets you set up a local API or turn off prompt handling. **Ask AI → AI settings** opens the same page.

### Connect an AI API

1. In **Settings → AI**, enter the server address in **API URL** and its **Port**. For a server on the same computer, try `http://127.0.0.1` and `4000`. You can also paste an address with a port. Use localhost or a private IP, without a path.
2. Select **Test connection**. The counter checks which model list the server offers. If it asks for authentication, Aurvenik tries a saved key for that exact address first. If prompted, enter the bearer key in **API key** and test again.
3. Aurvenik selects the server's `default` alias. If there is no default, configure it on the server. Aurvenik never picks another model from the list. The server controls what runs behind the alias.
4. Select **Test model**. It sends one sample question and checks the reply without reading any sales. Some APIs require a key only for chat. If prompted, enter it and repeat the checks.
5. Turn on **Enable AI** and **Save changes**. Ask “What are today's sales?” and compare the amount and count with **Sales**. If the API is offline, choose **View today’s sales directly**.

For discovery, the counter checks `/model/info`, `/v1/models` and `/api/tags`. The first two use `/v1/chat/completions`. The last uses `/api/chat` and also accepts `default:latest`. The language model interprets free-text requests and can propose ingredients. Aurvenik handles supported shortcuts locally, checks quantities and calculates stock and sales. Only the reviewed business operation can change records. A list of models cannot confirm which one is in memory.

### Check the default model

Once AI is enabled and saved, open **Settings → AI → Test AI workflows**. Try one prompt or select **Run all checks**. The counter sends twelve sample prompts one at a time, shows a pass or failure and measures elapsed seconds. Sample runs use isolated data and cannot save orders, print, change recipes or affect your sales. See the [expected results](docs/07-ai/02-providers/workflow-checks.md).

### Keys and upgrades

- Use a trusted server and prefer HTTPS for LAN traffic. HTTP sends keys and prompts unencrypted. Verify where the server routes its default model before using business information.
- Saving a new key verifies it with a sample question. The counter stores it in a private plaintext file under `~/.config/aurvenik/ai-keys/`, separate from the sales database. File access follows the operating system account running Aurvenik. Only the matching scheme, host and port can reuse the key.
- The existing key file at `~/.config/ai-stack/lan-litellm-key` is recognized only for `http://127.0.0.1:4000`. A new key saved in Aurvenik overrides it without changing the original file. Changing the URL or port clears any key you have typed.
- Earlier saved connections remain readable, including previously selected direct models. New connections use the default alias. The original `OLLAMA_URL` and `OLLAMA_MODEL` environment variables still supply initial settings until your first AI save.

## Local data

- Use sample data for practice. Sign-in is mandatory. Night close needs two separate counter accounts. Tax invoicing and physical payment processing are outside this demo.
- A single server owns the embedded PostgreSQL directory at `.aurvenik/data`. Set `AURVENIK_DATA_DIR` to a fresh directory before launch for a separate exercise. Stop the first process before switching data directories. Sales roll over at the configured IST trading-day cutoff, which defaults to midnight. The sample counter uses `.aurvenik/practice-counter` under the default root. Set `AURVENIK_PRACTICE_ROOT` to choose another parent directory. Use distinct ports for different databases so browser retries stay separate. Set `PORT` to override a port.

## Verify

GitHub Actions was blocked by an account billing lock on the v0.1.80 push. Use [the optional local pre-push check](docs/13-testing/module-checks.md#local-enforcement-when-github-actions-is-unavailable) to verify outgoing code without a hosted runner.

| Command | Checks |
| --- | --- |
| `pnpm check:drift` | [Module ownership, contracts, prompt coverage and negative tests](docs/13-testing/module-checks.md). Requires full Git history. |
| `pnpm lint` | TypeScript lint and unit size warnings |
| `pnpm build` | Module boundaries, current prompt guide, type checking and production UI bundle |
| `pnpm test` | Database, checkout and settings APIs, and simulated model responses |
| `pnpm test:e2e` | Desktop and mobile flows with isolated settings and sales |

For browser tests, use system Chromium on Linux, set `CHROMIUM_EXECUTABLE_PATH`, or run `pnpm exec playwright install chromium` once. The test database lives in a temporary directory.

[Product vision](docs/PLAN.md) · [Architecture](docs/TECHNOLOGY-ARCHITECTURE.md) · [Checkout brief](docs/10-modules/18-pos/v0.1-counter-sale.md) · [Settings brief](docs/09-core/configuration/counter-settings.md) · [API setup brief](docs/07-ai/02-providers/api-configuration.md) · [Progress](docs/18-progress/current-status.md)
