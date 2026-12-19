# Production inventory · v0.1.38

See [Materials in v0.1.51](materials-workspace.md) for supplier bills, lot allocation, reorder levels, expiry and the trace from ingredients to sales.

## INV-001 · Deduct the materials for one run

**Contract** — The chef or admin sets yield and [packaging per unit](../06-recipes/packaging.md) in Recipes before saving a batch. A saved plan keeps the recipe version and quantities. Editing the current recipe leaves that snapshot intact. Inventory management groups deliveries by normalized name and type. Use grams for ingredients and whole units for packaging.

| Screen | Prompt with AI enabled | Result after review |
| --- | --- | --- |
| Inventory management → Receive materials | Receive 500 g of Wheat flour | One delivery |
| Recipes → Sourdough Loaf | Set packaging for Sourdough Loaf to 1 Bread bag per unit | A new recipe version |
| Batches → Start | Start batch #1 for 8 units, ready 2026-12-15 16:30 IST | Use ingredients and packaging, set expected time |
| Batches → Record output | Record 8 units completed for batch 1 | Record physical bakery stock |

Use a future ready time. The production operation multiplies each weight by the number of complete recipes and the per-item packaging by units started. A plan alone consumes nothing. The first start records usage in the same transaction as the production status. From v0.1.56 direct output consumes the full planned mix. Confirming fewer good items changes only finished stock. Start explicitly for a smaller mix. Retrying a start, changing the ready time or recording output after a start cannot consume a second time.

**Shortages** — Compare required quantities with available stock. Leave the plan pending, receive supplies, start a smaller run and plan the remainder separately, or proceed with a reason. The server checks again before saving. From v0.1.39 an override carries the exact inventory revision reviewed on screen. A new delivery, use or review requires another look before overriding a shortage. An override posts the full usage and shows any negative balance until reconciled. Only the chef and admin see material balances. The dashboard flags shortages and pending reviews.

**Existing data** — Deliveries already entered remain visible. No usage is inferred for batches already started or completed before the upgrade. Earlier plans without a yield display the ingredients for one recipe and skip ingredient deductions. Set yield before saving any new plan. Packaging tracks independently. Reconcile opening counts before relying on a pre-existing practice database.

## INV-002 · Count, hold and review

**Contract** — In Inventory management choose Count stock or Report disposal, enter the quantity and reason, and confirm. Try “Count 100 g of Wheat flour because shift check” or “Dispose 1 unit of Bread bag because torn”. A count reports the observed physical total. A disposal reports how much to remove. Each material can have one pending report. Missing or damaged units are held out of availability.

The owner or Executive Chef on an admin account reviews and approves or rejects. “Approve packaging Bread bag” opens that same review. Approval posts the original variance or disposal once. Later deliveries remain accounted for. Rejection releases the hold. The signed history records the actor, time, reason and batch where relevant. The finished product waste workflow still requires photo evidence.

**Repetition** — Every report or decision carries its own ID and inventory revision. Save a durable result with the actor and payload fingerprint. Reject a stale new command. Replay returns the stored result and the screen rereads balances. Production entries use a unique batch identity.

**Evidence and stop** — Run the inventory and production store tests and Playwright inventory.spec.ts. With the recipe yielding eight, receive 500 g wheat flour, 350 g water, 100 g sourdough starter, 10 g salt and nine bread bags. Plan sixteen with one bag each, review the shortage and start eight. Verify zero flour and one bag remain through output and zero bags remain available after reporting damage. Recheck after admin approval. This trial covers quantity accounting. The supplier bill trial covers purchase prices and lot quantities. Demand forecasting remains separate.
