# P09 PAY-05 · Payment settings and demand drafts · v0.1.103

[Task brief](../16-tasks/foundation/P09.md#pay-05--configure-payment-modes-and-rehearse-a-gateway) · [Operating walkthrough](../10-modules/30-finance/payment-settings.md) · [PAY-04 evidence](pay04-evidence.md)

All 13 baseline tests for advances, refunds and tender close passed on v0.1.102. They covered the two trading days and late refund sign-off. The PAY-05 documentation was pushed in `3453bfa` before applying any code changes.

| Acceptance | Implementation and observed result |
| --- | --- |
| PAY-05A | [Payment Settings](../../web/settings/payments/PaymentsPanel.tsx) and [policy store](../../server/store/paymentSettings/index.ts). The Owner set Takeaway to default to UPI and disabled card for that channel. Cashier config returned only tender options. Two concurrent copies of one approval returned the same revision and created one activity event. The browser lost the reply after save, reloaded and recovered the identical operation. A distinct stale command was rejected. |
| PAY-05B | [Tender choices](../../web/tender/Controls.tsx) and the [checkout transaction](../../server/store/checkout.ts). A disabled card prompt showed available methods. The server refused a new card payment and a disallowed split. Replaying the original card receipt returned it after card was disabled. Night close kept confirmed cash, UPI and card in their respective totals. |
| PAY-05C | [Simulator](../../server/store/paymentSettings/simulator.ts) and [test panel](../../web/settings/payments/GatewayTest.tsx). The three simulated ₹1.00 cases returned pending, pending then confirmed, or pending then failed. The browser rendered a failed test and the store retained an empty Books journal and zero sales in the simulator exercise. |
| PAY-05D | [Demand draft store](../../server/store/demandDrafts/index.ts) and [invoice projection](../../server/store/billing/review.ts). Receipt of an ₹80 draft left a ₹120 receivable and ₹40 available. Clearance debited the selected bank asset, credited receivables and left ₹40 due. Repeated and conflicting writes could not duplicate posting. A returned draft released the balance without a journal. An excessive credit note was rejected while draft funds were allocated. The audit excluded the private bank reference. |
| PAY-05E | [Settings commands](../../shared/actions/paymentSettings.ts), [draft commands](../../shared/actions/demandDrafts.ts) and [route tests](../../server/staff-policy.test.ts). The local prompts use the existing General, Books and checkout destinations. The browser enabled draft intake by prompt, selected the issued invoice and confirmed bank clearance. The same screens work with the model disabled. |

The [Payment Settings service](../../server/ports/paymentSettings.ts) owns the policy and test connection. The [demand draft service](../../server/ports/demandDrafts.ts) owns the instrument. The composition root injects policy validation into checkout after historic receipt replay, and provides the demand draft projection to Billing. The draft owner's SQL and the settings owner's SQL stay in their respective tables and row adapters.

## Local checks

The build passed with the existing large bundle warning. Lint reported 13 size warnings and no errors. Drift passed against `6504a925f6`, `7a492fdd9a` and `3453bfa9df`. It checked 1,064 production files across 353 owners without cycles, and all 1,018 action and workflow checks passed. The store and access regression run passed all 194 tests. All 16 Chromium tests passed after restarting a run whose Node fixture had crashed before serving pages.

```sh
pnpm build
pnpm lint
AURVENIK_BASE_SHA=3453bfa pnpm check:drift
pnpm exec vitest run --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000 server/store/{paymentSettings,demandDrafts,refunds,billing} server/store/billingCheckout.test.ts server/store/closing*.test.ts server/store/checkout/automatic.test.ts server/staff-policy.test.ts server/store/activity.test.ts server/ports.test.ts shared/billing shared/tender.test.ts
pnpm exec playwright test --workers=1 --timeout=120000 tests/{payment-settings,settings-access,checkout-tender,checkout,closing-tender,preorder-advance,preorder-refund}.spec.ts
```

The isolated upgrade retained the old ₹180 receipt, staff, saved cart and stock. A retry recovered the original receipt and one new sale brought collections to ₹360. An independent restore recovered the original ₹180 snapshot.

The release uses staff confirmation for checkout. Gateway status verification, terminal integration, settlement, and prepaid membership remain separate slices. Demand draft clearance records a bank-confirmed deposit.
