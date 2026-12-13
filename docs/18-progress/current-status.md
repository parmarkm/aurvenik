# v0.1.8 · Held orders

**13 December 2026 · Development demo** — [Start](../../README.md) with `pnpm dev`. Open [Held orders](../10-modules/19-orders/held-orders.md) beside Charge. The assistant proposes a label and an action. The cashier confirms hold, resume, payment or discard.

| Check | Observed result |
| --- | --- |
| Automated | Lint, strict TypeScript and Vite passed. 387 Vitest checks plus three new held-order route checks passed. All 38 Chromium tests passed. |
| Isolated exercise | A simulated model proposed holding a takeaway cappuccino as Table 4. Paying for a separate ₹50 chai raised sales from ₹360 to ₹410. After restart, a prompt resumed Table 4, a tap added a loaf, and a single ₹180 payment brought sales to ₹590. The receipt used the held order ID. No held orders remained. |
| Delivery | Seven earlier model requests plus the hold and resume requests went through the simulated default. The browser created a receipt PDF. Physical printing and the [live LAN comparison](../00-index/working-agreement.md) remain unverified. |

Next, test the pineapple cake recipe example with one versioned ingredient change. Continue using sample data and one trusted operator.
