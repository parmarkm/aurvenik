# 002 · Decide stock eligibility when the product is saved

**16 December 2026 · Accepted for practice in v0.1.43**

The first sale of a physical item needs the same evidence as later sales. Before this change, creating the first batch plan switched on stock tracking. A loaf without a plan could be sold without a delivery. The [audit](../18-progress/nuark-practice-audit.md#exceptions-that-block-live-use) records the failure.

**Updated in v0.1.45** — The owner made product barcodes optional. Staff can identify the item by name or by a supplied code. The menu owns the product ID, optional barcode and required stock rule. **Bakery batch** and **Bought for resale** require received outlet units. **Made to order** is an explicit choice for service on request. A product with existing plans or receipts keeps its rule. The system treats an older item without a rule as a bakery item for safety until an admin reviews it. It never infers stock from a category, recipe or past sale.

The reservation, hold and payment operations read the saved menu and availability inside the transaction. Product codes identify items. A lot code picks a specific delivery or batch. Both forms of input use the same outlet balance. A supplier receipt uses the existing lot record and carries its own supplier identifier, receiving account, receipt time, dates and optional product barcode. Reporting separates purchases from bakery production.

A fresh regular database holds no finished goods. The optional practice launcher uses an isolated database and port, with fixed operation IDs for one sample bread delivery. See the [implementation brief and checks](../10-modules/14-barcodes/stock-rules.md).
