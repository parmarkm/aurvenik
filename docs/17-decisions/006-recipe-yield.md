# 006 · How recipe yield affects stock

**30 December · proposal only.** The unlinked sale behaviour described below remains in [v0.1.107](../18-progress/ob02cp-evidence.md). Recipes now records an Owner decision for each reviewed revision. Checkout has yet to enforce it. [OB-02C](../16-tasks/foundation/OB-02C.md) proposes blocking payment for a made-to-order item without a cleared current recipe. The existing yield calculation and finished-stock rules remain in force.

**19 December 2026 · v0.1.56**

A baker mixes a complete recipe even if fewer pieces come out of the oven. A barista can sell one cup from a recipe written for four. The product’s stock mode determines how Aurvenik applies the recipe. Category names, the staff member’s role and the wording of a prompt do not determine the mode.

## Common record

Save total ingredient weights in grams and the number of finished units they make together. The yield is a whole number from 1 to 999. Packaging stays per finished unit. Use the existing [materials ledger](005-material-stock.md), material identities, expiry checks and transaction boundaries. Saving a recipe or a plan has no stock effect. The latest recipe is used for a new plan or a made-to-order sale.

| Stock mode | When Aurvenik deducts materials | Quantity used |
| --- | --- | --- |
| Bakery batch | First production start | The number of complete recipes started, up to the planned number. A smaller start ends that plan’s allocation. Make another plan for any remainder. |
| Bakery batch recorded directly | First output confirmation | The full planned mix. Start explicitly before recording output if fewer recipes were mixed. |
| Made to order | Successful checkout | Each ingredient’s grams × servings on the sale line ÷ recipe yield, rounded up to a whole gram. Packaging follows the servings paid for. |
| Purchased for resale | No recipe deduction | The existing purchased-stock flow handles finished quantities. |

Only actual good output enters the bakery’s finished stock. A change in output or ready time, a transfer, a sale of a finished batch or a retry cannot charge the mix again. Normal shortage checks apply. A bakery shortage exception still requires a reason and a current stock review. Held and expired quantities remain unavailable. Café payment with a saved recipe requires a yield and enough eligible stock. Selling a café product with no recipe still leaves its ingredient use untracked.

## Upgrades and prompts

Each new plan stores the reviewed recipe version, total planned units, yield and number of complete recipes. The server validates both plan and start quantities. A plan without a recorded recipe count predates this rule and retains its earlier basis, including direct output based on actual count. Never reconstruct old stock movements. Existing recipe versions remain unchanged. Set a missing yield before creating another batch.

The server asks the configured language model for an ingredient proposal. The product must match an active prepared menu item. An explicit count comes from the operator’s wording. Without a count the editor starts at one. Staff review and can correct both the count and the total weights. A model cannot supply stock movements or approve the recipe. Manual and assisted entries use the same save operation.

See the [operator walkthrough and acceptance checks](../10-modules/06-recipes/recipe-quantities.md).
