# P09 PAY-01 · Drawer totals · v0.1.99

[P09 brief](../16-tasks/foundation/P09.md) · [Walkthrough](../10-modules/32-shifts/collections.md) · [P08-A rehearsal](p08a-evidence.md#p09-entry-rehearsal)

The P08-A rehearsal reconciled cash, receivables, taxes, material use and the ledger before implementation. Chromium displayed both print layouts. The P09 brief and rehearsal evidence were published in `54061d6` before the code change.

| Acceptance | Operation | Implementation and observed result |
| --- | --- | --- |
| PAY-01A | Summarize the paid sale allocations in the IST trading window | [Tender checks](../../shared/tender.test.ts) and [store checks](../../server/store/closingTender.test.ts) show one ₹300 paid order with ₹100 cash and ₹200 UPI. A credit sale stays outside collections. The card sale at the next cutoff belongs to the next day. Historic sales without allocations are cash. Invalid or incomplete allocations prevent a new preview and sign-off. |
| PAY-01B | Open Night close or say “Reconcile today's collections” with counter access | [Browser check](../../tests/closing-tender.spec.ts) opens the same figures at 375 px with no model, compares ₹100 counted with ₹100 expected and confirms no submission. A chef receives a denial from both the prompt and closing API. |
| PAY-01C | Submit, review and sign with separate accounts | [Close store check](../../server/store/closingTender.test.ts) saves the breakdown, replays concurrent submissions, detects a late ₹50 card sale after restart with the drawer still at ₹100, and requires a fresh submission. Signing twice returns one signed record. Earlier cash-only snapshots remain readable, signable and replayable without changed figures. |
| PAY-01D | Preserve operating and financial workflows | [Checkout recovery](../../tests/checkout.spec.ts), [practice shift](../../tests/counter-shift.spec.ts), [sign-off](../../tests/night-close.spec.ts), [cutoff change](../../tests/cutoff-change.spec.ts) and [automatic billing](../../tests/pos-billing.spec.ts) exercise the existing workflows. The independent older-store upgrade retained the ₹180 receipt, cart, accounts, stock and company history. Retry left ₹180 once, a second sale produced ₹360, and restore recovered ₹180 on a separate copy. |

The [tender calculation](../../shared/tender.ts) owns allocation validation. Only the [sales projection](../../server/store/saleRows.ts) reads receipt storage for this check. Closing owns the saved snapshots and uses its injected reader. The [dependency grants](../../scripts/architecture/dependencies.json) and [public exports](../../scripts/architecture/public.json) add only the tender types and calculation and access to the existing closing error. No package or drift-check exemption was added.

## Local checks

Linux, Node 24.22.3, pnpm 11.25.0, PGlite and Chromium. The build passed with the existing bundle-size warning. Lint reported ten existing size warnings and zero errors. The focused suite passed 180 tests in 14 files. Seventeen browser scenarios passed on the first run. The late-sale scenario matched archived and current collection summaries. After restricting its check to the active count form, all six closing browser scenarios passed on rerun. The drift suite covers 1,013 production files across 336 owners, reports zero dependency cycles and exercises 990 prompt and workflow tests.

```sh
AURVENIK_BASE_SHA=54061d6 pnpm check:drift
pnpm build
pnpm lint
pnpm exec vitest run --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000 shared/tender.test.ts shared/closingPrompt.test.ts server/store/closing*.test.ts server/store/billing server/store/customerCheckout.test.ts server/staff-policy.test.ts
pnpm exec playwright test --workers=1 --timeout=120000 tests/{closing-tender,closing-prompts,night-close,cutoff-change,late-sale,checkout,counter-shift,practice-day,pos-billing,pos-fiscal,billing}.spec.ts
pnpm exec playwright test --workers=1 --timeout=120000 tests/{late-sale,closing-tender,cutoff-change,closing-prompts,night-close}.spec.ts
```

Use fictional data. The split and card were supplied by a disposable test fixture. Checkout still collects cash. Recording non-cash tenders at checkout, provider settlements, advances, refunds and bank reconciliation remain later P09 slices. Physical printer output remains a shop check.
