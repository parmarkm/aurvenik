# v0.1.5 · Editable menu

**13 December 2026 · Development demo** — [Launch](../../README.md) with `pnpm dev`. Use [Menu items](../10-modules/17-menu-management/counter-menu.md) to add a product, change a price, or archive and restore an item. Existing [order drafts](../10-modules/18-pos/ai-order-draft.md) share the same menu.

| Check | Observed result |
| --- | --- |
| Automated | Lint, strict TypeScript, Vite, 246 Vitest checks and 23 Chromium tests passed. |
| Isolated counter | A simulated API proposed Mango Tart for ₹95.50. It appeared only after approval. “One Mango Tart” then worked on the counter. A concurrent change to ₹97 blocked checkout. Refresh preserved the basket, showed the new price and left sales alone. The new price survived a restart. |
| Regression | The ₹300 order was corrected to ₹180, cash recorded once and a second manual checkout brought the day to ₹360. All five model requests used the default alias. |

Next, compare today's product sales by touch and prompt. [v0.2 verification](../00-index/working-agreement.md) on the owner's LAN is still open. Run on test data with one trusted operator. No payment processing or hardware has been tested.
