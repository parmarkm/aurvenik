# P09 PAY-03 · Pre-order advances · v0.1.101

[Task brief](../16-tasks/foundation/P09.md#pay-03--receive-and-apply-pre-order-advances) · [Practice walkthrough](../10-modules/30-finance/preorder-advances.md) · [Counter payment evidence](pay02-evidence.md)

Before coding, the two v0.1.100 Chromium counter-payment scenarios passed. They covered the ₹300 split, the original invoice after retry, ₹100 expected cash, a cancelled UPI review and recorded card payment. The PAY-03 brief was pushed in `9defce5` before implementation.

| Acceptance | Implementation | Observed result |
| --- | --- | --- |
| PAY-03A | [Billing terms](../../web/billing/Settings.tsx), [estimate](../../shared/billing/preview.ts) and [advance accounts](../../shared/billingJournal/index.ts) | The Owner reviewed the dedicated liability. The service retained a booking’s original timing after settings changed and rejected receipt beyond the remaining estimate. |
| PAY-03B | [Advance panel](../../web/advances/AdvancePanel.tsx), [local prompt](../../shared/advances.ts) and [receipt transaction](../../server/store/billing/advances.ts) | A cashier using “Record a ₹200 advance for pre-order 12” and the manual entry reach the same review. The browser lost the response and reloaded. Retrying returned the original operation. Concurrent store confirmations returned the same result. A shortage-only role was denied and the counter projection exposed the booking without buyer details. |
| PAY-03C | [Fulfilment](../../server/store/billing/post.ts) and [invoice amounts](../../web/billingPrint/Totals.tsx) | A ₹500 invoice applied ₹200 and took ₹300 cash. The debit to cash was ₹300 and the debit to the advance liability was ₹200, against ₹476.19 revenue and ₹23.81 GST in the example. Retry kept one invoice and 90 g of coffee issued once. A partial advance reduced the receivable and a fully funded booking left zero due. |
| PAY-03D | [Collections](../../server/store/closingReview.ts) and [advance rows](../../server/store/billing/advanceRows.ts) | The first day closed with ₹200 expected and zero paid orders. The next day showed ₹300 cash and one paid ₹500 order. A late advance required a recount. A cancelled funded booking showed a refund due and stayed in liabilities until a later refund is recorded. |

The [store tests](../../server/store/billing/advances.test.ts) cover both trading days, the journal, restart, retry, timing, cancellation and the original sign-off. The [browser tests](../../tests/preorder-advance.spec.ts) cover the loss of a reply after commit, cashier entry, Owner account setup and final invoice review. The [configured dependencies](../../scripts/architecture/dependencies.json) and [public names](../../scripts/architecture/public.json) add explicit seams for the advance service and the dated close read. No new dependency package or drift-check exemption.

## Local checks

Linux, Node 24.22.3, pnpm 11.25.0, PGlite and Chromium. Drift passed against the protected baselines and `9defce5`. It checked 1,022 production files across 340 owners with zero cycles and passed all 999 action and workflow tests. The 172-case regression run passed 171 cases. The fully prepaid assertion expected the optional credit-count field to appear with an undefined value. After checking the absent field correctly, all six advance tests passed on rerun. All 31 browser regressions passed and both advance browser scenarios passed again on the final build. Lint reported ten existing size warnings and no errors. The build passed with the existing bundle-size warning. The earlier-data upgrade retained the original ₹180 receipt, staff, saved cart and stock. Retry retained one receipt, a new sale brought takings to ₹360, and an independent restore recovered the original ₹180 copy.

```sh
pnpm build
AURVENIK_BASE_SHA=9defce5 pnpm check:drift
pnpm lint
pnpm exec vitest run --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000 server/store/billing server/store/closing*.test.ts server/store/books-billing.test.ts server/store/checkout/automatic.test.ts server/staff-policy.test.ts server/billing.test.ts server/store/activity.test.ts shared/billing shared/billingJournal shared/tender.test.ts web/billing
pnpm exec vitest run --maxWorkers=1 --testTimeout=90000 server/store/billing/advances.test.ts
pnpm exec playwright test --workers=1 --timeout=120000 tests/{preorder-advance,checkout-tender,checkout,billing,billing-orders,pos-billing,pos-fiscal,closing-tender,closing-prompts,night-close,late-sale,counter-shift,practice-day,cart-recovery,settings-access}.spec.ts
```

This slice supports cashier-confirmed cash, UPI and card advances. The paid pickup balance uses cash. Gateway initiation, refunds, bank settlement, statutory tax treatment of advances and physical print output remain field work or later P09 tasks.
