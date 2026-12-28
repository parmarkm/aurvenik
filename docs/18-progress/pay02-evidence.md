# P09 PAY-02 · Counter payments · v0.1.100

[Brief](../16-tasks/foundation/P09.md#pay-02--record-the-payment-at-pos-checkout) · [Walkthrough](../10-modules/30-finance/counter-payments.md) · [Drawer totals](p09-evidence.md)

The starting version was v0.1.99. Documentation commit `7297b15` recorded the receipt, posting, authorization and confirmation contract before implementation.

| Acceptance | Implementation | Observed result |
| --- | --- | --- |
| PAY-02A | [Tender controls](../../web/tender/Controls.tsx) and [allocation rules](../../shared/tender.ts) | [Browser scenarios](../../tests/checkout-tender.spec.ts) reject a one-paisa short split, cancel a UPI review before recording a sale, and complete cashier-confirmed UPI, card and split orders. |
| PAY-02B | [Checkout](../../server/store/checkout.ts) and [retry storage](../../web/useCheckoutSubmission.ts) | [Store scenarios](../../server/store/billing/tender.test.ts) replay one ₹300 sale concurrently and after restart, reject changing the allocation under its operation ID, and roll back a card sale when the session is revoked. In Chromium, the original request and the retry after reload carry the same amounts. |
| PAY-02C | [Paid display](../../web/tender/PaidTender.tsx) and [Sales reader](../../server/store/saleRows.ts) | Both checkout layouts keep ₹100 cash and ₹200 UPI. Night close shows the same amounts and expects ₹100 in the drawer. Previous cash receipts still render and replay. The existing two-person close applies. |
| PAY-02D | [Account review](../../web/billing/Settings.tsx), [Billing preview](../../shared/billing/preview.ts) and [journal](../../shared/billingJournal/index.ts) | Missing clearing links block automatic non-cash issue before confirmation. A reviewed split posts debits of ₹100 cash and ₹200 UPI against ₹285.71 revenue, ₹7.15 CGST and ₹7.14 SGST. A card receipt can be converted later with its original ₹120 card allocation. A credit note creates a refund liability without returning funds. |
| PAY-02E | [Local payment prompts](../../shared/tenderPrompt.ts), [Counter review](../../web/CounterReview.tsx) and [controlled checkout route coverage](../../tests/coverage/counter.ts) | Authorized staff can prefill a split or choose a method by prompt, then use the same review as manual checkout. Confirmation stays with the cashier. Manual card works with the model off, and requests to confirm through the prompt are declined. |

The [dependency grants](../../scripts/architecture/dependencies.json) and [public exports](../../scripts/architecture/public.json) keep Tender's calculation separate from checkout, posting, printing and close. The payment parser adds its own operation and preserves the previous counter prompt contract. Checkout uses the original route and optional amounts, preserves the old cash fingerprint and sends no payment credentials in the payload. Only an Owner can link clearing accounts through the existing Books review. Existing links stay fixed.

## Reproduction

Linux, Node 24.22.3, pnpm 11.25.0, Chromium and PGlite. Use fictional data. Local check counts overlap.

```sh
pnpm build
AURVENIK_BASE_SHA=7297b15 pnpm check:drift
pnpm lint
pnpm exec vitest run --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000 shared/tender.test.ts shared/tenderPrompt.test.ts shared/counterPrompt.test.ts shared/billing shared/billingJournal web/billing web/customerOrder.test.ts server/store/billing server/store/checkout/automatic.test.ts server/store/books-billing.test.ts server/store/closing*.test.ts server/store/customerCheckout.test.ts server/staff-policy.test.ts server/assistant/promptAccess.test.ts
pnpm exec playwright test --workers=1 --timeout=120000 tests/{checkout-tender,counter-prompts,checkout,order-draft,customer-checkout,cart-recovery,hold-retry,practice-day,counter-shift,closing-tender,pos-billing,pos-fiscal,billing,billing-orders,night-close}.spec.ts
```

The 207 focused tests passed across 25 files, and all 45 browser scenarios passed in the regression run. Five checkout and automatic billing scenarios passed on the final build, including reopening the saved split receipt from Sales. Drift passed against `6504a925f6`, `7a492fdd9a` and `7297b156b7`. It checked 1,016 production files across 338 owners with zero cycles and passed 994 action and workflow tests. Lint reported ten existing size warnings and no errors. The build reports the existing bundle-size warning.

The earlier-store upgrade rehearsal retained the ₹180 receipt, cart, staff and stock. Retrying the original sale kept ₹180 once, a second sale brought receipts to ₹360, and a separate restored copy recovered its original ₹180 records.

## Field checks

Practice confirmation is a cashier attestation of a payment observed on a separate device. Actual UPI and card processing, payment initiation, gateway callbacks, provider settlement, advances, fees and refund execution remain later P09 work. Physical print output, GST applicability and the field trial remain separate.
