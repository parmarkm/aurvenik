# v0.1.9 · Recipe ingredients and weight changes

**13 December 2026 · Development demo** — [Start](../../README.md) with `pnpm dev`. In [Recipes](../10-modules/06-recipes/counter-recipes.md) use the pencil beside Egg or ask “Change pineapple cake recipe, change egg qty from 250g to 300g”. Review the old and new values before saving. For a menu item without a recipe, enter the ingredients or ask AI for a draft.

| Check | Observed result |
| --- | --- |
| Automated | Lint, strict TypeScript, Vite, 450 Vitest checks and 44 Chromium tests passed. Storage tests covered conflicting updates, operation ID reuse and restart. |
| Isolated counter | The original sample recipe stayed at version 1 during review. Approval created version 2. The new 300 g egg quantity and a separate croissant recipe survived restart. Four existing paid sales still totalled ₹590. |
| Integration | All 11 model calls from order taking through recipe generation used a simulated default model. The POS width check covered 320 to 1,366 pixels. |

Next, let an operator test sample prompts against the configured model without writing business data. Sample and AI ingredient lists are unverified. No live LAN latency, hardware, real payments, kitchen validation or concurrent staff trial has been recorded. [v0.2 checks](../00-index/working-agreement.md) stay open.
