# 007 · Production advice and the role of the model

**19 December 2026 · v0.1.57**

A chef needs a repeatable answer to “What should I bake today?” even when the model is offline. A larger batch can deprive the barista of milk or commit flour twice. Both the screen and the prompt therefore use one production forecast, with an optional model review for a single product.

## Who decides what

- **Aurvenik** reads a consistent snapshot of paid sales, stock, work in progress, recipes, prices and the event calendar. It computes whole mixes for the bakery and individual servings for the café. The full-day target can be changed temporarily to test an assumption.
- **The forecast** budgets ingredients and packaging for existing plans first. For the remaining materials it protects predicted café demand, then considers the largest bakery gaps first. This provisional order of priority makes competition for materials visible. It creates no reservations. The [calculation guide](../07-ai/05-intelligence/production-advice.md) describes the limits.
- **The configured language model** can prioritise up to three of the findings on request. The server supplies selected metrics and checks the response against that product’s findings. Aurvenik renders all text and amounts. Keep the full local checklist available through disconnection, invalid replies and model changes. Background refreshes stay local.
- **The chef** reviews the proposed quantity and supplies the shelf life in the existing planner. Recheck the evidence when reviewing a draft and before and after a model call. If it changed, return to the latest figures. Only existing confirmed actions can change the ledger under the [recipe yield rules](006-recipe-yield.md).

## Follow-up

[Forecast learning](008-forecast-learning.md) and [background checks](009-background-intelligence.md) supersede the original limitation on saving and refreshing forecasts.

## Original v0.1.57 limitations

The forecast runs while Batches is visible. It uses India calendar days and has no saved prediction history. Paid sales alone cannot reveal lost demand when a product ran out. Compare morning estimates with sales, stockouts and approved waste over real shifts before treating history coverage as a measure of accuracy. A future automatic service would need its own schedule, durable forecast records and explicit controls over any data sent to a provider.

See the [practice exercise](../10-modules/12-batches/production-advice.md).
