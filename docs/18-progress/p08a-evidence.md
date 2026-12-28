# P08-A · Automatic POS billing · v0.1.98

[Brief](../16-tasks/foundation/P08-A.md) · [Authority decision](../17-decisions/012-practice-books.md#22-december-2026--authority-for-counter-issue) · [Owner walkthrough](../10-modules/30-finance/billing.md#automatic-pos-billing) · [Architecture](../TECHNOLOGY-ARCHITECTURE.md#automatic-counter-issue)

22 December 2026. The starting release was v0.1.97 at `31bfb9f`. Documentation commit `14ed6fd` records the request to avoid an approval wait during checkout. One reusable approval covers both layouts and the chosen retail items. The Owner can replace or pause it. Fresh installations and upgrades start in manual mode. This change leaves P08 manual documents, corrections, credit, pre-orders and historical receipts intact.

## Results on isolated practice data

| P08-A | Role and operation | Implementation | Observed result | Status |
| --- | --- | --- | --- | --- |
| POS-01 | Owner configures POS billing by screen or prompt | [Editor](../../web/billing/PosBilling.tsx) and [rules](../../shared/posBilling/rules.ts) | [Browser](../../tests/pos-billing.spec.ts) reviewed thermal and A4 using Enter on a 375 px screen. GSTIN, FSSAI, address, amounts and an exempt example appeared. No receipt, journal or serial was used. | Passed |
| POS-02 | Owner approves, replaces or pauses | [Approval](../../server/store/billing/pos.ts) and [history](../../server/store/billing/posRows.ts) | [Service](../../server/store/billing/pos.test.ts) rejected unauthorised, stale and altered requests. Concurrent retries created one event. A lost reply recovered the same approval. A pause returned checkout to manual billing. Replaying the first approval did not reactivate it. | Passed |
| POS-03 | Cashier confirms cash once | [Issuer](../../server/store/billing/automatic.ts) and [posting](../../server/store/billing/post.ts) | [Register](../../server/store/billing/pos.test.ts) showed ₹120 cash, ₹114.29 base, ₹2.86 CGST and ₹2.85 SGST. One coffee used 18 g of beans. Manual and automatic invoices shared TI/2026/000001 through 000003. The exempt sale had BS/2026/000001. Bread reduced outlet stock by one. [Fiscal year checks](../../shared/billing/series.test.ts) covered 1 April. | Passed |
| POS-04 | Cashier corrects a blocked order | [Preflight](../../web/usePayment.ts) and [document](../../shared/posBilling/issue.ts) | [Browser](../../tests/pos-billing.spec.ts) preserved the cart and withheld cash confirmation for mixed or uncovered orders. [Store](../../server/store/billing/pos.test.ts) blocked excess lines, a superseded rate, a locked period and stale session. [Rollback](../../server/store/checkout/automatic.test.ts) preserved stock, materials and the cart on a late failure. | Passed |
| POS-05 | Cashier reopens a receipt or asks to print | [Receipt](../../web/branding/CounterTax.tsx) and [saved details](../../shared/contracts.ts) | [Browser print simulation](../../tests/pos-fiscal.spec.ts) retained the number and tax in both formats without a Books or checkout request. [Recovery](../../server/store/billing/posRecovery.test.ts) retained the approved footer and original issue after replacement and restart. No linked customer identifier, private evidence or journal appeared on the receipt. | Passed |
| POS-06 | Owner and cashier switch methods, recover and retry | [Actions](../../shared/actions/billing.ts) and [checkout](../../server/store/checkout.ts) | [Roles and provider modes](../../modules/operations/billing.test.ts), [access checks](../../tests/settings-access.spec.ts) and [cashier exercise](../../tests/pos-billing.spec.ts) covered local prompts, a manual sale and a simulated takeaway draft. Applying the draft left the basket unpaid. Two distinct orders issued two bills. [Interrupted checkout](../../server/store/billing/posRecovery.test.ts) recovered its first document on the original and a restored copy. | Passed |

## Verification

Run on Linux with Node 24.22.3, pnpm 11.25.0, PGlite, Chromium and fictional practice records. From a full checkout install with `pnpm install --frozen-lockfile`. The following runs overlap.

```bash
AURVENIK_BASE_SHA=14ed6fd pnpm check:drift
pnpm build
pnpm lint
pnpm exec vitest run --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000 shared/billing shared/billingJournal web/billing web/branding/CounterTax.test.ts modules/operations/billing.test.ts server/billing.test.ts server/staff-policy.test.ts server/store/billing server/store/books-billing.test.ts server/store/checkout/automatic.test.ts
pnpm exec playwright test --workers=1 --timeout=120000 tests/{pos-billing,pos-fiscal,billing,billing-orders,branding,print,receipt-credit,checkout,customer-checkout,counter-shift,practice-day,settings-access,local-assistant,hold-retry}.spec.ts
pnpm exec playwright test --workers=1 --timeout=120000 tests/{order-draft,pos-billing}.spec.ts
```

- All six acceptance IDs passed locally. The architecture inventory found 1,011 production files under 335 owners with no cycles. Drift exercised 23 checker tests, 8 service and ownership tests and 989 action and workflow tests. Typed baselines include `6504a925f6`, `7a492fdd9a` and `14ed6fd90b`.
- The 175 focused tests passed. A broader run covered 385 tests in 34 files. The 45 browser scenarios included the [₹180 retry and ₹360 sale](../../tests/checkout.spec.ts), the [10 → 7 → 5 shift](../../tests/counter-shift.spec.ts), printing, customer links, held carts, role changes and existing manual billing. The 11 draft and billing scenarios included a provider failure and the automatic issue after a simulated draft. The build passed with a bundle-size warning. Lint reported ten existing size warnings and no errors.
- Billing owns the version table, policy validation and issue. Checkout supplies trusted sale facts and receives the printable result through an injected operation. The reviewed [dependency changes](../../scripts/architecture/dependencies.json) and [exports](../../scripts/architecture/public.json) cover these ports, the sale and fiscal types, limited reads for posting, the configuration screens and the cashier check. The previous checkout signature remains usable without an issuer. No new packages or check exemptions.
- A five-run local PGlite comparison measured the median time for one coffee billing check with 1, 1,000 and 5,000 synthetic bill and journal pairs. Reading full histories took 12, 87 and 335 ms. The [restricted read](../../server/store/billing/review.ts) took 10, 9 and 9 ms respectively. This measures only preflight on one machine. It excludes startup, concurrent clients, network, stock writes, actual cash settlement and printing.

## Recovery and limits

The upgrade on a disposable earlier counter retained three accounts, a saved cart, the ₹180 receipt, outlet stock of ten, seven profile revisions, six sections and two document versions. Restart and retry preserved the original sale. A second order took the total to ₹360. An independent restore verified the earlier ₹180 copy. On a separate active billing database, a replacement approval left the first sale unchanged. Retrying it after restart returned the original invoice and the next fresh sale used the new version.

For an uncertain payment check the register and retry the same operation before collecting more cash. For a configuration issue, the Owner can pause future automatic issues and reconcile new unbilled receipts the same day. Keep prior invoices and journals intact. Before restoring, stop writes, preserve new activity and compare a separate copy with the approved records. Reapply [privacy safeguards](../10-modules/26-customers/privacy.md). Ordinary counter receipt sequence numbers can skip after rollback. Fiscal serials derive from committed documents only.

**Practice only.** Retail cash covers dine-in and takeaway at the configured outlet. Keep taxable and exempt or nil-rated lines on separate bills, up to 30 distinct items each. The format check does not establish licence validity. Shop hardware, live GST applicability and statutory particulars, physical output, actual provider responses, LAN use and payment processing remain unverified. P09 owns payment execution and reconciliation.

## P09 entry rehearsal

Re-ran the six Chromium scenarios in `tests/billing.spec.ts`, `tests/pos-billing.spec.ts` and `tests/pos-fiscal.spec.ts` on v0.1.98. The Owner reviewed both formats once. A cashier confirmed the ₹120 coffee sale. A separate practice run matched it and the ₹105 interstate credit sale against the same trial balance. Verified ₹120 cash, ₹105 receivable, ₹214.29 revenue, ₹2.86 CGST, ₹2.85 SGST and ₹5 IGST. The coffee consumed 18 g of beans and the credit sale moved two loaves. Replaying the cash checkout returned the original invoice. The browser checked print mode for thermal and A4 including reprints. Output on the shop's physical printers is still unverified.
