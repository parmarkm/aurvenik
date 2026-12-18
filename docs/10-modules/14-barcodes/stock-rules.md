# v0.1.45 · Check each item before the first sale

The [practice shift audit](../../18-progress/nuark-practice-audit.md#exceptions-that-block-live-use) found a ₹60 bread sale with no outlet stock. The counter now checks the product's rule even when it has never had a plan. See the [stock decision](../../17-decisions/002-finished-stock.md).

## STOCK-001 · A cashier can only sell eligible units

An admin opens **Workspaces → Menu items**. Add or edit a product, leave the barcode blank or enter a code, choose a stock rule and **Save item**. An empty barcode field also offers **Generate**. When supplied, a numeric code must be unique across the menu, including archived items. Keep leading zeros and use 6–18 digits. An internal suggestion is a local identifier with no GS1 registration or check digit guarantee.

| Rule | Example | What permits a sale |
| --- | --- | --- |
| Bakery batch | Sourdough Loaf | Record actual output, dispatch and accept the quantity at the outlet. Planning and dispatch alone leave zero sellable. |
| Bought for resale | Lime Soda | Confirm a supplier receipt at the outlet. |
| Made to order | Cappuccino | Prepare per order. The [saved recipe](../08-inventory/materials-workspace.md) consumes eligible ingredients and packaging at checkout. No finished unit is reserved. |

- **Screen and AI** — “Edit item Lime Soda” or “Edit barcode 00123456” opens the matching item. “Set stock rule for item Lime Soda to bought for resale” prepares a change. The admin can correct or cancel it. Only **Save item** writes the menu. The first plan or purchase locks the rule even if the lot is depleted. Use a separate product for a different rule.
- **Upgrade** — Existing items without a rule follow **Bakery batch**. Review them before the shift, especially drinks. Existing codes stay in place. A blank code allows selection by name. No automatic recipe, balance or retroactive sale change is made. On a fresh installation, the sample drinks and meals use **Made to order**. Sample bakery items and desserts use **Bakery batch**.
- **Counter** — Tap, scan a product, or review “Add 2 of barcode 00123456” in **Order with AI**. A product uses earliest eligible expiry first. A scan of an internal code like `P000001` targets one specific lot. The first accepted reservation keeps priority. A plan, bakery quantity, unaccepted dispatch, expired unit, pending waste or shortage cannot supply a new sale. Only a confirmed payment records the sale.
- **Contract and retry** — `PUT /api/menu` receives the reviewed target, menu revision and operation ID. A stale review fails. An identical retry returns the saved version. The stock store rechecks the current menu at reservation, hold and payment. An unsuccessful reservation leaves the basket unchanged. A checkout retry returns the original receipt even if a later menu change blocks new orders.
- **Older held orders** — Resume a saved order and choose **Charge**. If a saved line now requires stock, the payment check [reserves units for that line](../../../server/store/heldStock.test.ts) before opening cash confirmation. It respects earlier reservations. A failed claim keeps the original hold. Check the rule and receive eligible stock before trying again. Cancelling payment keeps the units reserved until sale or discard.
- **Stop** — [Exercise a loaf](../../../server/store/stockRule.test.ts) before the first plan, in transit, after receipt and at zero. Clear a barcode, hold an order, check reservation priority and sell received stock. Expiry must still block sale. Verify an [AI proposal for an unavailable product](../../../tests/order-draft.spec.ts) leaves the cart empty. Confirm the [menu](../../../server/store/menuRules.test.ts) and [scanner](../../../tests/barcodes.spec.ts) constraints.

## BC-003 · Optional product identification

The owner relaxed the original barcode requirement. Create, edit or restore an active item without a code. The menu retains the same product ID when a code is added or cleared. **Generate** remains available. Stock tracking, physical batch identity, permissions and menu revision checks stay in place. The AI shortcut uses a full name or a barcode and always opens a review. Check [name and code paths](../../../tests/menu-rules.spec.ts) and [supplier receiving](../../../tests/purchased-stock.spec.ts) with the model offline.

[Desktop item editor](../../05-ux-design/counter/stock-rule.png) · [Mobile item editor](../../05-ux-design/counter/stock-rule-mobile.png)

## STOCK-002 · A supplier delivery increases outlet stock once

1. Create Lime Soda at ₹50 with **Bought for resale** and leave the code blank. It starts at zero.
2. As Barista, Café or Receiving helper, choose **Workspaces → Receive products → Receive resale product**. The owner uses **Batches → Receive resale product**. Choose the item or ask “Receive 2 of item Lime Soda”. If a code exists, staff can scan it, type it or ask “Receive 2 of barcode 00123456”. The exact prompt prepares the same form locally.
3. Enter supplier lot `SODA-07`, the quantity received and the manufacture and expiry dates on the packaging. Choose **Review product receipt**. Verify the product and dates. **Back** allows corrections. **Confirm product receipt** adds two units at the outlet and assigns an internal lot code.
4. If the reply is lost, reload the same tab, return to the same workspace and choose **Retry product receipt**. Check the saved lot before re-entering a delivery. Two intentional deliveries can share a supplier lot.
5. Tap the item twice. Charge ₹100 once. A third unit is unavailable. Check the Dashboard and Night close for 2 received, 2 sold, zero produced and zero on hand.

**Contract** — `PUT /api/purchases` takes an operation ID, menu revision, product ID, supplier lot, quantity of 1–999 and both dates. The server resolves the operator and product by ID, saves a barcode if available, checks the current menu and writes one receipt in a transaction. The lot must be manufactured and unexpired on the receipt date. The printed expiry date is inclusive in IST, independent of the trading cutoff. Expired units remain in physical counts pending the normal evidenced waste decision. A retry with the original operator and payload returns the first receipt. Reusing its ID for a different command fails.

**Scope and stop** — Receiving uses the existing stock, waste, sales and close records. It creates no production, ingredient usage or bakery transfer. Supplier payments, purchase costs, tax and retail label printing are outside this task. Verify [receipt and role checks](../../../server/store/purchases.test.ts), [balanced counts](../../../server/store/purchaseBalances.test.ts) and [both browser paths](../../../tests/purchased-stock.spec.ts), including an offline model, a lost reply and restart of the page.

[Phone review](../../05-ux-design/counter/purchase-review-mobile.png)

## Repeat the checks

Run `pnpm test` and `pnpm test:e2e`. For the original ₹180 checkout use `pnpm dev:demo` on port 3001. Its separate database records one sample production, dispatch and acceptance of 12 loaves. Restarting never replenishes sold or expired bread. Use `pnpm dev` on port 3000 for the [practice shift](../../00-index/nuark-practice-shift.md) with a fresh database and no opening finished stock.
