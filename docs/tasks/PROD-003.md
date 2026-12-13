# PROD-003 · Record material receipts

The chef records ingredients and packaging received at the bakery so production planning can compare requirements with recorded deliveries.

| Field | Contract |
| --- | --- |
| Input | Material name, kind, positive whole quantity and receipt operation ID. Ingredients use grams and packaging uses pieces. The server records who received it and when. |
| Result | The Materials page shows cumulative received quantities. For plans with a saved yield, the batch ticket compares ingredient requirements against matching ingredient receipts. |
| Repetition | Concurrent or repeated confirmation of one receipt produces one entry. A lost response can be retried from the same staff session and browser tab. |
| AI | “Receive 2000 g of Wheat flour” or “Receive 100 units of Bread bags” prefills the same form for confirmation. |
| Scope | Cumulative receipts support delivery tracking. Actual stock requires opening counts, usage and waste. Packaging requirements still need to be linked to products. The batch comparison is advisory. |
