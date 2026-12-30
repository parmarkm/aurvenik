# v0.1.9 · Ingredient weights for a menu item

For v0.1.107 see [Owner clearance of a recipe revision](sale-clearance.md). Saving an edit gives no automatic sale approval.

For v0.1.56, see [recipe quantities, bakery runs and café portions](recipe-quantities.md).

**REC-001 through REC-008** — The first [recipe tasks](../../PLAN.md) cover changing the weight of one ingredient, with explicit review, approval and safe retries. Use **Recipes** with one trusted operator. Choose an available item from the list, or use the selector on a phone. The demo starts with a sample Pineapple Cake recipe.

| Path | Steps | Expected outcome |
| --- | --- | --- |
| Manual | Choose Pineapple Cake, select the pencil beside Egg, enter 300 and choose Review recipe | Preview shows Egg changing from 250 g to 300 g. Cancel leaves the stored version unchanged. |
| AI | Open Recipe AI and type “Change pineapple cake recipe, change egg qty from 250g to 300g”. Choose Review suggestion and check the editable form. | Review recipe shows the same proposed difference. Save change creates a single new version. |
| Switch inputs | Ask for a change, then manually adjust the suggested weight before review. | Only the final reviewed value can be saved. The earlier suggestion has no effect. |
| Stale input | Repeat the original 250 g request after saving 300 g. | The previous weight no longer matches. Refresh and start from the current recipe. |

**REC-009 · First ingredient list** — Choose a menu item with no saved recipe. Enter the ingredients manually using **Create recipe**, or ask “Generate ingredients for a Butter Croissant recipe”. Review and correct the lines before choosing **Review recipe → Save recipe**. Reject duplicate names. A generation request cannot replace a saved recipe.

**Storage** — One recipe per menu item ID. Each of up to 40 ingredients uses a distinct name and a positive whole weight in grams. A change to an existing recipe checks the item, menu revision, recipe revision, ingredient identity and previous grams. The same operation ID and payload return the original revision on a lost response. Use **Retry save**. A competing edit requires a fresh review. Previous revisions remain stored. The screen shows the latest one.

**Limits** — The supplied cake example and generated ingredients are unverified practice data. Staff must validate formulations independently. No production yield, method, costing, stock deduction, allergen declaration, nutritional value, expiry or label is inferred from these weights. Only one line's weight can be edited once a recipe is saved.

[Mass setter](../../../modules/recipes/set-ingredient-mass.ts) · [Model validation](../../../tests/recipe-model.test.ts) · [Storage checks](../../../server/store/recipes.test.ts) · [Browser comparison](../../../tests/recipes.spec.ts).
