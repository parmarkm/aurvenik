# Bakery and café starter catalogue

Open **Workspaces → Inventory management** or ask **Show material catalogue**. The [starter list](../../../modules/materials/seed/index.ts) contains 698 ingredients and 172 packaging and service supplies in 31 categories. Browsing it creates no stock, costs or invoices. Record actual deliveries against the same item used in the recipe.

| Find this item | Aurvenik code | Optional reference | Stock unit |
| --- | --- | --- | --- |
| Wheat flour | ING-0001 | | g |
| Maida | ING-0003 | IFCT A018 | g |
| Atta | ING-0004 | IFCT A019 | g |
| Baking soda | ING-0108 | INS 500(ii) | g |
| Pineapple | ING-0701 | IFCT E053 | g |
| Coffee beans | ING-1001 | | g |
| Bread bag | PKG-0001 | | unit |
| Paper cup | PKG-0301 | | unit |

For example, try **Show stock of ING-0001**. Choose Wheat flour consistently in both the recipe and delivery for the sample sourdough. Flour, Wheat flour, Atta and Maida have distinct balances. Aurvenik leaves the generic names available for existing recipes. A bag purchased as one 25 kg sack contributes 25,000 g. A carton of 500 bread bags contributes 500 units. For liquids, weigh the contents or use the supplier’s verified net weight. An ingredient measured in millilitres can have a different weight in grams.

**For a missing ingredient** — Search first. Use **Add ingredient Malted flour** or **Add packaging Pastry sleeve** to open a form, check the category and code, then confirm. For distinct grades that need separate balances, use a specific name and code for each. Set the [recipe yield and packaging](production-inputs.md) before planning production. Only include a consumable in recipe packaging if it is used at that per-unit rate.

## Coverage

Choose a category on the stock screen to narrow the list. Each link below opens the exact names and codes used in the app. These are starter choices. Check them against the products and pack sizes your suppliers actually deliver.

| List | Items | Categories |
| --- | ---: | --- |
| [Baking](../../../modules/materials/seed/baking.ts) | 105 | Flours and starches, baking essentials, sugars and sweeteners, premixes |
| [Dairy and fats](../../../modules/materials/seed/chilled.ts) | 74 | Dairy and eggs, cheese, plant-based alternatives, oils and fats |
| [Fruit](../../../modules/materials/seed/fruit.ts) | 71 | Fresh fruit, dried and candied fruit, frozen fruit and purées |
| [Drinks](../../../modules/materials/seed/drinks.ts) | 82 | Coffee and tea, beverage mixes, syrups and concentrates |
| [Pastry](../../../modules/materials/seed/pastry.ts) | 117 | Chocolate and cocoa, flavours and essences, fillings and spreads, icing and decorations |
| [Pantry](../../../modules/materials/seed/pantry.ts) | 130 | Nuts and seeds, grains and pulses, herbs and spices, gums and additives |
| [Kitchen](../../../modules/materials/seed/kitchen.ts) | 119 | Vegetables and fresh herbs, sauces and condiments, pasta, breads and prepared foods |
| [Bakery packaging](../../../modules/materials/seed/packaging.ts) | 44 | Bags and wraps, bakery boxes |
| [Service supplies](../../../modules/materials/seed/service.ts) | 128 | Cake boards and baking supplies, cups, lids and bottles, takeaway containers, labels and service supplies |

## What each code means

- **Aurvenik** assigns internal stock codes. Starter ingredients use `ING-` and packaging or counted supplies use `PKG-`. Each code is stored explicitly. Changing the display order leaves the code intact. Keep historical codes assigned to their original items.
- **IFCT** identifies a food in the *Indian Food Composition Tables 2017*, by T. Longvah, R. Ananthan, K. Bhaskarachary and K. Venkaiah, [ICMR–National Institute of Nutrition, Hyderabad](https://www.nin.res.in/). The list includes 66 matches checked against the [food descriptions in the IFCT transcription, v2.1.2](https://unpkg.com/ifct2017@2.1.2/descriptions/index.csv). For example, fresh pineapple has E053. Canned pineapple and pineapple filling retain separate entries without that reference.
- **INS** is the Codex International Numbering System for Food Additives. The list includes 27 specific additive references. For example, 500(ii) identifies sodium hydrogen carbonate, commonly called baking soda. Baking powder is a blend. The [Codex guidelines](https://www.fao.org/fao-who-codexalimentarius/codex-texts/guidelines/en/) include CXG 36-1989, and the [GSFA index](https://www.fao.org/gsfaonline/additives/index.html?lang=en) lists additives. Direct access to the official tables was unavailable during preparation. The identifiers were checked against a [versioned Codex transcription](https://github.com/AmiraZE1281/codex-ins-lookup/blob/952cb485dee7bd520185d5cbff27a7262f8da219/data/recs.json). Confirm the ingredient, permitted application and current local rules before use. An INS number alone gives no permission or dosage.
- **GTIN and HSN** depend on the specific article and classification. Use the supplier’s verified barcode and applicable classification on the invoice. The starter list leaves these fields empty. IFCT and INS references describe ingredients and cannot replace either field.

The catalogue works offline. It carries only names, categories, internal codes and selected cross-references. No external package, database download or lookup request is required at runtime.

Run `pnpm exec vitest run modules/materials/seed` to check the [starter catalogue rules](../../../modules/materials/seed/starter.test.ts).
