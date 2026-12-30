# Recipe quantities and stock · v0.1.56

**30 December · proposal only.** The unlinked sale behaviour described below remains in v0.1.106. [OB-02C](../../16-tasks/foundation/OB-02C.md) proposes blocking payment for a made-to-order item without a cleared current recipe. The existing yield calculation and finished-stock rules remain in force.

**Outcome** — Save the ingredients for a known number of finished units, then deduct those materials once at the correct point for the product. The owner, Executive Chef or bakery account can work with recipes. Outlet staff can sell configured drinks without opening the materials ledger.

## Try one bakery recipe

1. In **Menu items**, check that Butter Croissant uses bakery batches. In **Inventory management**, receive 1,000 g each of Wheat flour and Butter. Use an isolated counter and an item without an existing recipe for this exercise.
2. Open **Recipes → Butter Croissant → Create recipe**. Enter **6** for **Finished units per recipe**, 300 g Wheat flour and 100 g Butter. These example weights test the arithmetic only. Enter totals for all six pieces. Choose the materials you received by name or code.
3. Alternatively ask “Generate a recipe for Butter Croissant for 6 units”. The model may propose other ingredients or amounts. Verify every line, the units and the exact inventory matches. Edit the suggestion before **Review recipe → Save recipe**. The kitchen must independently verify formulations, allergens and shelf life.
4. Check **Stock for 6 units**. Choose **Plan batch** and press **+** once. The planner shows 2 × 6 = 12. Typing 7 or 10 does not create a plan. Set a shelf life, review and save. Stock still shows 1,000 g of each material.
5. Open the saved plan, set a future ready time and choose **Start production**. Inventory now has 400 g flour and 800 g butter left. If you mix only one recipe, start 6 instead. Plan the remainder separately. A shortage is checked again on submission.
6. If only 11 good croissants come out of two recipes, confirm 11. The bakery now holds 11 finished items. All 600 g flour and 200 g butter were used. Sending, receiving and selling those pieces have no further effect on the ingredients.

If you skip Start and use **Record output** directly, Aurvenik assumes the full plan was mixed. Start explicitly when making fewer recipes. Existing plans keep their original calculation. If an older recipe has no yield, choose **Set recipe yield** before making a new plan. Changing yield alone changes the quantity made by those same ingredient totals.

[Recipe and shortage check](../../05-ux-design/counter/recipe-stock.png) · [Whole recipes on a phone](../../05-ux-design/counter/recipe-planner.png)

## Try a café drink

Set the product to **Made to order** in **Menu items**. In **Recipes**, enter 4 finished units, 72 g Coffee beans and 480 g Milk for an Iced Latte. Check **Stock for 1 serving**. The [café view](../../05-ux-design/counter/recipe-cafe.png) has no bakery planning action. Another example prompt is “Generate a recipe for Iced Latte for 4 servings”.

Sell one Iced Latte manually, or ask “Add 1 Iced Latte” and review the order. A cart or hold consumes nothing. Completing payment uses 18 g of beans and 120 g of milk. Sell the remaining three together to deduct 54 g and 360 g. Per-unit packaging, if configured, follows the number sold.

- Whole-gram rounding happens per ingredient per sale line. A two-cup recipe with 241 g of milk uses 121 g on a single-cup sale and 241 g when sold together. Choose totals divisible by the serving count for exact whole grams across separate payments.
- A configured drink cannot be paid for if yield is missing or eligible stock is insufficient. A drink without a recipe still sells with no ingredient tracking. Review entries marked **No recipe** before relying on balances.
- Finished products bought for resale follow their existing stock workflow. They do not use a kitchen recipe.

## Check the language model

Under **Settings → AI**, enter the local or LAN API URL and port. **Test connection** finds the server’s default model. **Test model** sends a sample sales question and validates the model’s response without reading any transactions. Provide a key only when prompted. Enable AI and save. **Test AI workflows** checks the configured model on sample requests. See [API setup](../../07-ai/02-providers/api-configuration.md).

Generating ingredients uses model inference. “Show recipe for Cappuccino” and “Set recipe yield for Butter Croissant to 6 units” are supported local shortcuts with AI enabled. Calculations, permissions and stock writes always run in Aurvenik. If the server is down, use the manual forms.

## Acceptance checks

Run `pnpm test`, then `pnpm build` and `pnpm exec playwright test tests/recipe-to-batch.spec.ts tests/recipe-catalog.spec.ts tests/batch-yield.spec.ts tests/cafe-materials.spec.ts`. The first browser test uses a controlled HTTP endpoint. It verifies configuration and requests independently of a particular model’s recipe quality. The [recipe decision](../../17-decisions/006-recipe-yield.md) describes upgrades and retry behavior.
