# P09 PAY-04 · Refunds for cancelled pre-orders · v0.1.102

[Task brief](../16-tasks/foundation/P09.md#pay-04--refund-advances-on-cancelled-pre-orders) · [Practice walkthrough](../10-modules/30-finance/preorder-refunds.md) · [Advance evidence](pay03-evidence.md)

Before coding, all six v0.1.101 advance scenarios passed. In the two-day pickup rehearsal, the reopened database recovered the original ₹200 receipt. The ₹300 pickup balance posted once, and the ₹500 invoice recorded revenue and GST once. The funded-cancellation rehearsal kept the original UPI payment and showed the liability to refund. The scope was pushed in `98c8f53` before implementation. The compatible navigation decision was pushed in `053457d` before revising the implementation.

| Acceptance | Implementation and evidence |
| --- | --- |
| PAY-04A | [Refund workspace](../../web/refunds/RefundWorkspace.tsx), [billing source](../../server/store/billing/refundSource.ts) and [server rules](../../server/store/refunds/posting.ts). The review lists only receipts for cancelled pre-orders and excludes buyer data. The browser approved as Executive Chef with a recorded UPI-to-cash exception, and the store rejected an open booking and a change of method without a reason. |
| PAY-04B | [Service port](../../server/ports/refunds.ts), [transaction](../../server/store/refunds/index.ts) and [private event store](../../server/store/refunds/rows.ts). The payout and Books journal share one transaction. The operation ID and original receipt protect retries and concurrent submits. Tests recovered the original payout after restart, rejected another payout ID and a changed reference, rejected recording in a locked period, and saw one journal and one audit event for the payout. The optional payment reference stays in the refund record. |
| PAY-04C | [Close projection](../../server/store/closingReview.ts) and [collection view](../../web/closing/Collections.tsx). An approved ₹200 payout leaves the receipt day intact, posts a ₹200 liability reduction and appears as outgoing money on the payout day. The next-day cash refund kept ₹200 on the receipt day, showed ₹200 refunded and zero paid orders on the return day, and prevented signing a stale count. A late card payout preserved the original signature and required a new count and signature even with no change in cash. |
| PAY-04D | [Local prompt actions](../../shared/actions/refunds.ts), [route permissions](../../server/refunds.test.ts) and [browser workflow](../../tests/preorder-refund.spec.ts). Refund prompts reuse the existing Sales destination and capabilities named in the refund module. Manual entry and local prompts share the same review and confirmation. The phone-width case lost the payout reply after commit, reloaded and retried the same operation. The second case approved by screen and opened the payout by local prompt with the model off. |

## Local checks

Drift checks passed against `6504a925f6`, `7a492fdd9a` and `053457da3c`. The architecture inventory covered 1,034 files and 344 owners with no cycles. All 1,005 action and workflow checks passed. The production build passed with the existing large bundle warning. Lint reported no errors and eleven size warnings, including the refund store test file. All 114 targeted store, role, route and close tests passed. All 11 Chromium tests passed. Upgrade and independent restore passed on a disposable practice database.

```sh
pnpm build
pnpm lint
AURVENIK_BASE_SHA=053457d pnpm check:drift
pnpm exec vitest run --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000 server/store/refunds server/store/billingCheckout.test.ts server/store/billing/advances.test.ts server/store/closing*.test.ts server/refunds.test.ts server/staff-policy.test.ts
pnpm exec playwright test --workers=1 --timeout=120000 tests/{preorder-refund,preorder-advance,closing-tender,checkout-tender,billing-orders,late-sale}.spec.ts
```

The upgrade rehearsal retained the ₹180 receipt, staff, saved cart and stock. Repeating checkout returned the original result. A second sale brought collections to ₹360. The independent restore recovered the original ₹180 snapshot.

This is a practice release. Each approval covers one original advance receipt in full. The refund is made by staff and recorded afterward. Automatic refunds through payment providers, partial payouts of a receipt, bank settlement and statutory treatment remain separate work.
