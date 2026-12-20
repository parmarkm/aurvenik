# P06 · Payables and ITC verification

The Owner authorized [P06](../16-tasks/foundation/P06.md) after v0.1.89 (`45a6a74`). This supersedes the active development sequence in the earlier handoff. P05-A's full R04 and physical kitchen checks remain outstanding and independent of the finance work.

## Documentation review before coding

Checked the existing source stores, Books, GST, staff duties and P05 evidence against Decision 010. The supplier register at this revision can record a payment, a commercial credit and a return of shared stock. It rejects returns from matched site deliveries. There is no supplier posting or input-credit decision in Books. Preserve existing operations for unmanaged bills. Require explicit takeover of a payable for its subsequent financial changes. Authorize by Owner account, retain the original site and registration evidence and use a local command review.

All eleven acceptance IDs are pending implementation. No data was converted, no payment initiated and no claim submitted. This documentation-only change keeps the app version unchanged.

### Prerequisite · compare unchanged private classes

The v0.1.90 comparison against `44cabb4` failed on the unmodified `Previews` class and its consumer `save`. The two virtual TypeScript roots give an unchanged private member two declaration identities. This would block every later consumer comparison. Correct the comparison before release. Preserve the original code and privacy at runtime. In the comparison only, bind unchanged private classes to a unique path and name while still checking all field, constructor, method, and imported signatures. Require regression cases for changed dependencies, replacement identities and consumer parameters. Preserve all protected baselines and existing checks.

## v0.1.90 · Calculation and journal rules

The first increment is deterministic. No API, account creation, storage change, screen or prompt action ships here. Testing retries, roles and inventory effects belongs to the integrated release. The [check](../../scripts/compatibility/nominal.mjs) borrows a private symbol's declaration identity only for a byte-identical source at its original path after both member types pass assignability in both directions. It restores that identity after comparison. [Regression tests](../../scripts/compatibility/check.test.mjs) keep private visibility and detect changes in imported types, replacement classes and consumer signatures. Retest this TypeScript 5.9 behavior at compiler upgrades.

| P06 ID | Scope in this release | Practice observation |
| --- | --- | --- |
| AP-01 | [Explicit account roles](../../shared/payableJournal/accounts.ts) | [Chart tests](../../shared/payableJournal/index.test.ts) reuse codes only in the correct category and reject duplicates. |
| AP-02 | [Journal](../../shared/payableJournal/index.ts) | The same tests net a provisional receipt against assessed amounts without a second stock entry. Split invoices follow in the workspace. |
| AP-07 | [Return allocation](../../shared/inputCredit/allocation.ts) | [Allocation tests](../../shared/inputCredit/allocation.test.ts) compare one reduction to sequential reductions down to zero. No tax head grows. |
| AP-08 | [Line decision](../../shared/inputCredit/lifecycle.ts) | [Lifecycle](../../shared/inputCredit/lifecycle.test.ts) and chart tests keep ₹1,180 due and yield costs ₹1,000, ₹1,072 and ₹1,180. Unknown components cannot confer eligibility. |
| AP-09 | Credit transitions | Lifecycle tests keep pending, eligible, claimed, reversed and blocked amounts disjoint, reject unsupported claims and retain evidence. |
| AP-11 | Validation | Tests reject missing and locked periods, unsafe amounts and unbalanced lines, including a locked date with zero net movement. |

**Checks** — Isolated copy of the staged version on Node 24, pnpm 11.25.0, Linux. `pnpm exec vitest run shared/inputCredit shared/payableJournal shared/books shared/tax --maxWorkers=2` passed 96 tests across nine files. `pnpm lint` had ten existing test size warnings and no errors. `pnpm build` passed with the existing bundle size warning. Chromium passed five checkout and company-counter tests including ₹180, retry, restart and ₹360. AP-03 through AP-06 and AP-10 await the protected operations. All eleven IDs still need the integrated acceptance run.

`AURVENIK_BASE_SHA=44cabb4 pnpm check:drift` passed. Reviewed the Books code, period and posting schemas for the journal owner and the tax types and arithmetic for the credit owner. The graph covers 872 files and 310 owners with no cycles. All 21 checker tests, six ownership and substitution tests, 696 action checks and comparisons with `6504a925f6`, `7a492fdd9a` and `44cabb4` passed. The last comparison covers 866 files, 2,005 values and 632 types. No prior public contract or baseline was dropped.
