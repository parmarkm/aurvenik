# P09 PAY-06 · Bill-specific sandbox UPI · v0.1.104

[Task brief](../16-tasks/foundation/P09.md#pay-06--confirm-bill-specific-upi-in-sandbox) · [Operating walkthrough](../10-modules/30-finance/sandbox-upi.md) · [PAY-05 evidence](pay05-evidence.md)

The PAY-06 documentation was pushed in `bb40d44` before implementation.

| Acceptance | Implementation and observed result |
| --- | --- |
| PAY-06A | The [attempt store](../../server/store/upiSandbox/index.ts) and [bill review](../../server/store/upiSandbox/bill.ts) bind the QR to the saved walk-in cart, cashier, outlet, server-priced amount and expiry. Retrying creation recovers the original attempt. The browser generated the QR and opened its matching reference in a separate Owner session. |
| PAY-06B | The [provider adapter](../../server/store/upiSandbox/provider.ts) records test outcomes independently of the cashier. The [status checks](../../server/store/upiSandbox/status.ts) reject a mismatched reference, bill, amount, currency or payment time. Pending, cancelled, failed and expired attempts leave the bill unpaid. A pending or confirmed attempt blocks standard tender on that bill. |
| PAY-06C | The verification gate uses the existing [checkout transaction](../../server/store/checkout.ts). Tests verified late completion after the short cart claim expired, rejected an edited cart and checked that concurrent completion produced one receipt, one set of material effects and one Books posting. The browser lost the completion reply, reloaded, recovered the same receipt and checked its UPI amount in Night close. |
| PAY-06D | The [checkout prompt](../../shared/tenderPrompt.ts) and [Owner prompt](../../shared/actions/upiSandbox.ts) open the same controls used on screen with the model off. The [HTTP routes](../../server/upiSandbox.ts) and [role policy](../../server/staff-policy.ts) scope the attempt to its cashier and outlet and reserve the simulator for the Owner. |

The isolated upgrade preserved the original ₹180 receipt, staff, saved cart and stock. A replay returned the original receipt on upgrade, and one new sale brought collections to ₹360. An independent restore recovered the original snapshot.

## Local checks

The Node 24 build passed with a large bundle warning. Lint reported 20 size warnings and no errors. All 178 focused store and policy regression tests and all 17 Chromium scenarios passed. The previous GitHub run exposed two stale Executive Chef navigation assertions after PAY-04. The corrected assertions verify that the Chef can open refunds and remains barred from sales reports and sandbox UPI controls. Drift checks passed against `6504a925f6`, `7a492fdd9a` and `bb40d44492`. The production source inventory reported 1,080 files across 357 module owners with zero import or owner cycles. All 1,027 action and workflow tests passed.

```sh
pnpm build
pnpm lint
AURVENIK_BASE_SHA=bb40d44 pnpm check:drift
pnpm exec vitest run --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000 server/store/{upiSandbox,paymentSettings,demandDrafts,refunds,billing} server/store/checkout/automatic.test.ts server/store/{carts,holdClaims,billingCheckout}.test.ts server/store/closing*.test.ts server/staff-policy.test.ts server/store/activity.test.ts server/ports.test.ts
pnpm exec playwright test --workers=1 --timeout=120000 tests/{upi-sandbox,payment-settings,settings-access,checkout-tender,checkout,closing-tender,preorder-advance,preorder-refund}.spec.ts
```

## Rehearsal boundary

The QR opens Aurvenik’s built-in test provider. It covers one full UPI tender on a managed walk-in bill in the practice installation. Held orders, customer-linked checkout, split UPI through the gateway, merchant-provider sandbox credentials, live UPI apps, notifications and settlements require separate verification.
