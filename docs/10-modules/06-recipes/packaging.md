# REC-PACK · Packaging per finished item

A chef or admin can attach a list of packaging materials to a saved recipe, in whole units per finished item. Materials use the same names as packaging deliveries. Ingredient yield and packaging units are independent.

1. Open **Recipes → Sourdough Loaf → Edit packaging**. Enter **Bread bag** and **1**, or ask “Set packaging for Sourdough Loaf to 1 Bread bag per unit”.
2. Add a **Label** on the same form if needed. Review the list and choose **Save change**. A later “Set packaging” instruction updates the named line and retains the others.
3. Remove a row manually or ask “Remove Bread bag from packaging for Sourdough Loaf”. Use “Remove packaging for Sourdough Loaf” to propose clearing every row. Check the preview before saving.

The shared recipe operation validates an existing active product, revision, unique material names and whole quantities. Retry with the original operation ID to recover the same revision. A stale edit requires reloading. New plans snapshot the saved lines. Editing a recipe leaves past plans and stock unchanged.

Stop once the recipe store, API and recipes browser tests show that manual and prompted edits use the same reviewed change, duplicate submissions produce one revision and invalid input leaves the recipe unchanged.
