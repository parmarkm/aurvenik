# v0.1.5 · Counter menu

**MENU-001** — One trusted demo operator can create, correct, archive or restore one sellable item. Open **Menu items**. As of v0.1.43 an administrator checks the [barcode and stock rule](../14-barcodes/stock-rules.md) before enabling an item. Each **Edit with AI** request opens the same editable form used by the manual path. Check every field and select **Save item**. Cancel leaves the stored menu alone.

| Screen action | Prompt | Result after approval |
| --- | --- | --- |
| Add item, enter name, category and price | Add Mango Tart in Desserts for ₹95.50 | Mango Tart appears at the counter. Receive stock for a bakery item before trying “One Mango Tart” with Order with AI. |
| Select Mango Tart and change its price | Set Mango Tart to ₹97 | Current baskets on this counter show ₹97. Completed receipts keep the old price. |
| Replace the category with a new or existing name | Move Mango Tart to Bakery | Bakery includes this item. Empty categories disappear. |
| Edit the name | Rename Mango Tart to Mango Slice | A single product keeps its ID and sales history. |
| Clear Available for sale | Archive Mango Slice | Remove that item from any unpaid order to charge it. |
| Select Archived and tick Available for sale | Restore Mango Slice | The item returns to the menu. |

**Rules** — Use a unique name even among archived items. Prices from ₹0.01 through ₹99,999.99 use integer paise. English commands require an explicit item name and change. Product lookup, validation, prices and IDs stay in the application. The AI API sees the typed prompt. New and renamed items use initials until custom photos are supported.

**Repetition** — `PUT /api/menu` carries a single operation ID, menu revision and target product. The database saves immutable versions. If a response is lost, select **Retry save** to send the identical change. After a reload, refresh the list to check the saved state. For competing changes, refresh the menu and review the new values. Checkout verifies the revision again inside the transaction, after checking for an existing receipt. An older client cannot charge against a changed menu. Resolve any cash already received before approving a fresh amount.

**Verification** — [Store tests](../../../server/store/products.test.ts) exercise restarts, conflicting edits and receipt replay. [API tests](../../../tests/menu-api.test.ts) distinguish suggestions and writes. [Browser tests](../../../tests/menu-management.spec.ts) cover mobile creation, changing an AI price by hand, retry and archive. No deletion, bulk price updates, recipes, stock changes or staff permissions are included.
