# 005 · Keep purchases and production on one materials ledger

**18 December 2026 · Practice implementation in v0.1.51**

A restaurant can buy the same flour from two mills at different prices. The chef needs one stock balance and the owner needs the supplier, price and remaining quantity of each delivery. A stock code identifies the material. Each billed receipt identifies a particular supply of it. Supplier GTINs are optional lookup keys. HSN, IFCT and INS describe different classifications and cannot establish ownership or stock identity.

## Preserve existing records

The recipe and inventory interfaces already use material type and normalized name. Preserve that pair on every write. The catalogue resolves codes to that identity and gives existing names deterministic codes. Never recycle a starter code or merge similar names automatically. Before extending the starter list in a future upgrade, check for conflicts with custom codes, existing names, supplier GTINs and saved profiles. Renaming, merging or splitting stock requires a separate migration and reconciliation.

## Record deliveries and deductions once

- A bill saves the reviewed supplier invoice fields, the resolved material details, the receiving actor and one receipt per line in one transaction. Retaining the original PDF or image and matching bills against earlier independent receipts are [planned for P05](../15-roadmap/development.md). The supplier and invoice number protect against a second entry. Concurrent retries use the original operation ID. Printing reads the saved invoice.
- The [production operation](../10-modules/08-inventory/production-inputs.md) saves consumption against the batch at the first start or direct output. The material ledger assigns eligible billed quantities by earliest expiry, followed by undated bills and finally loose quantities. Quantities used against each receipt stay in the movement. Recalculating the current balance never reallocates an earlier issue.
- Expiry follows the India calendar and applies after the recorded date. Held quantities are unavailable. If a held lot expires, subtract the overlap only once. A shortage reason cannot make an expired or held quantity usable. A disposal can identify a particular receipt. The approver sees the held allocation.
- After production, the [finished-stock rules](002-finished-stock.md) govern dispatch, receipt, reservation and checkout. Material trace reads the recorded usage and these existing balances. Finished-stock sales cannot post another material deduction.
- For made-to-order lines without batch allocations, the sale and materials used share the checkout transaction. Use the current recipe, its yield and per-unit packaging. Preflight the cash review and recheck stock at settlement. Store each movement with receipt, operator, product, quantity, recipe revision and billed picks. Replay the original receipt before resolving any current recipe.
- Other material use requires a separate reason and the observed inventory revision. Reject insufficient eligible stock. Supplier returns remove an exact lot quantity and record the related credit in one transaction. Price credits and recorded payments have no stock effect. Keep balances per bill and enforce unique supplier references independently for payments and credits.
- Money is stored in integer paise. The screen values the remaining portion of each invoice line before tax. Unpriced movements have no inferred cost. The full register and movement history are read on refresh for this small practice instance. Measure that read against a long operating history before deployment.

See the [Materials walkthrough, prompt paths and checks](../10-modules/08-inventory/materials-workspace.md).
