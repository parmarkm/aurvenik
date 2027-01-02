# Development handoff · 2 January 2027

## P10 · OB-03D-T · Guided setup brief

Verified clean Aurvenik main at [f3de6eb](https://github.com/parmarkm/aurvenik/commit/f3de6ebb66b584c559d0f892cf020772efa5cd97) with [passing CI](https://github.com/parmarkm/aurvenik/actions/runs/53332056527). The [active brief](../15-roadmap/ordering-and-billing.md#ob-03d-t--guided-pos-settings) follows the reported settings usability issues. POS exists but redirects to a long General form, pre-orders still point at General for assignment, and confirmed sites have no correction path. The second request covers private suggestions after setup. This document review preserves v0.1.118. Verify links and staged scope. New behaviour and real-device comparison remain unverified. Hold OB-03E.

## P10 · OB-03D-S · v0.1.118

**Local practice only.** [Published brief](https://github.com/parmarkm/aurvenik/commit/8a4428eb53c14af44305459fb6e4cda7c5e67dff) followed a check of the six changed documents, seven local links and staged whitespace. [Counter outlet setup](../00-index/employees.md#check-the-counter-outlet) describes the Owner workflow. The connected practice folder, demo and ordinary counter each have their own data. No private device configuration or shop data was used.

| Check | Practice evidence |
| --- | --- |
| S1 | [Setup API](../../tests/member-setup-api.test.ts) distinguishes missing company, bakery-only, unassigned and ready states. Repeated reads make no profile requests and create no member access events. Direct lookup rechecks location. Stale sessions, wrong role and unexpected inputs fail. |
| S2 | [Workforce projection](../../server/workforce.test.ts) excludes staff accounts, employees and history. [Screen and prompt checks](../../tests/pos-setup.spec.ts) cover failed setup read and retry, Owner navigation from Member, “Open POS settings”, missing brand, bakery-only site, tablet layout and a Barista without Settings access on mobile. |
| S3 | The same [site editor](../../web/workforce/Editor.tsx) serves both routes. Cancelling “Map outlet CAF” leaves no assignment. Choosing only the outlet and retrying after a lost confirmation response keeps the same operation ID and one fixed outlet. Existing [workforce checks](../../shared/workforce) still govern eligibility and changes. |
| S4 | A simulated [read-only reader](../../tests/pos-outlet-fixture.ts) received two calls, one to find and one to verify. End check left zero sales. The [original checkout](../../tests/company-counter.spec.ts) preserved one ₹180 sale on retry and restart, then reached ₹360 after a second intentional order. |

**Boundaries.** Reviewed the Settings dependency on the Workforce panel, the `PosSites` projection, the `MemberSetup` type and validator and `readMemberSetup`. No new writer, persistent record type, external dependency or website exchange. Reuse the existing prompt catalogue and workforce approval. No model sees the identifier.

**Local checks passed.** Linux, Node 24.22.3, pnpm 11.25.0 and Chromium 156. Drift covered 1,200 files and 389 owners with zero cycles, 23 architecture checks, 8 ownership and port tests, 1,203 action checks and contract comparisons with `6504a925f6`, `7a492fdd9a` and `8a4428eb53`. All 4,229 Vitest tests in 380 files and 37 browser tests passed, including the signed practice close. Lint had zero errors and 88 length warnings. The production build passed with the large chunk warning. A test initially spread an unvalidated response. Parsing it first fixed the TypeScript failure. The browser fixture now allows local assistant routing while blocking external requests and private member IDs in assistant prompts. [Brief CI](https://github.com/parmarkm/aurvenik/actions/runs/53328524657) was still running during release preparation. Check the [revision-specific GitHub run](https://github.com/parmarkm/aurvenik/actions/workflows/architecture.yml) after publication.

**Repeat from a full checkout.**

```sh
pnpm docs:actions
AURVENIK_BASE_SHA=8a4428eb53c14af44305459fb6e4cda7c5e67dff pnpm check:drift
pnpm lint
pnpm build
pnpm exec vitest run --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000
pnpm exec playwright test --workers=1 --timeout=120000 --reporter=list \
  tests/pos-setup.spec.ts tests/company-counter.spec.ts tests/checkout.spec.ts \
  tests/counter-member.spec.ts tests/counter-member-discount.spec.ts tests/counter-member-checkout.spec.ts \
  tests/employees.spec.ts tests/settings-access.spec.ts tests/settings-prompts.spec.ts \
  tests/otp-settings.spec.ts tests/payment-settings.spec.ts tests/practice-day.spec.ts
```

**Recovery.** Stop the process and rebuild the previous code at `8a4428e` (v0.1.117) against an isolated copy if needed. That version can inspect the assignment in Workspaces → Staff → Employees. No migration or folder reset is required. A code rollback preserves confirmed assignments. Stop if the outlet is wrong. Never overwrite the active data or device file.

**Next.** On the registered Mac, use `pnpm dev:ark` and check the [configured reader and outlet](../00-index/employees.md#check-the-counter-outlet). Resume only the consenting adult’s [read-only comparison](../11-integrations/ark-counter.md#entry-gate). Record only the redacted result and versions. Mac, actual Nu’Ark lookup, live model, physical devices and shop use remain unverified. **OB-03E stays on hold.**

## P10 · OB-03D-S · Local setup blocker

**Brief first.** [OB-03D-S](../15-roadmap/ordering-and-billing.md#ob-03d-s--counter-outlet-setup) precedes the Step 2 card comparison. Verified GitHub main at [84672ec](https://github.com/parmarkm/aurvenik/commit/84672ec4f55cd2b9cb5b389c3f7791db86d3d507), v0.1.117. In isolated Chromium the same 409 occurred before and after registering a café site. Assigning the Outlet site in Staff → Employees → Set up sites allowed a simulated read-only profile check. No website calls or sales. This documentation pass scoped the local fix only. At brief publication, implementation and real card comparison were unverified. Keep OB-03E on hold.

## P10 · Nu’Ark integration · Step 1

**Documentation only.** [Decision 017](../17-decisions/017-ark-counter.md#current-authorization) puts integration first. Use the mirrored [ownership rules](../11-integrations/ark-continuity.md#ownership), [API contract](../11-integrations/ark-sync-v1.md#exchange-contract) and [joint acceptance checklist](../11-integrations/ark-launch.md#joint-acceptance-checklist) with the [counter brief](../11-integrations/ark-counter.md#entry-gate) and [Nu’Ark handoff](https://github.com/parmarkm/nuark/blob/main/horizons/Aurvenik.md). Earlier next steps below are release history.

**Review.** Aurvenik [162246e](https://github.com/parmarkm/aurvenik/commit/162246e3993f7e535b79343f4e0162c576c9cda6) remains v0.1.117 in practice with [passing baseline checks](https://github.com/parmarkm/aurvenik/actions/runs/53301814645). Compared Nu’Ark [93d3cc5](https://github.com/parmarkm/nuark/commit/93d3cc5f650c030342c777c8e05dc3a1b69d67a1), the [signed read](../../server/arkLookup.ts), [lookup tests](../../tests/ark-connected.test.ts), isolated empty pull and R02 examples. Reconciled issuer, family, allowance, reward precision and reversal ownership. The documentation checks cover paths, anchors, JSON examples, V1-01–10, staged scope and equality of all four shared documents. Application versions and deployments are unchanged. No new runtime, real member, provider, physical device or connected sync evidence is claimed here.

**Step 1 evidence.** Nu’Ark [1b6397a](https://github.com/parmarkm/nuark/commit/1b6397acd14063b69e5671e2c376d10a30873391) is on GitHub with [both isolated MySQL jobs passing](https://github.com/parmarkm/nuark/actions/runs/53318975082). The four documents matched byte for byte. Checked ten JSON examples, the V1-03 calculation and inbound anchors. Local `pnpm check:drift` passed with the workspace pnpm store, 23 tooling checks, eight service and ownership tests, 1,200 action and workflow tests and compatibility against both prior baselines and `162246e`. These checks cover the existing application. The planned exchange has no connected acceptance result.

**One next action.** Use the [read-only Mac procedure](../15-roadmap/ordering-and-billing.md#v01114-practice-and-deployment-evidence) with one consenting adult. End the check before billing. Record only the outcome and technical context. The signed fictional miss and replay denial do not establish a match. **OB-03E stays on hold** until the Owner reviews the actual result and explicitly releases it. ARK-01–04 are planned under separate approvals. No new code, business exchange, reward posting or live release is authorized.

## P10 · OB-03G · v0.1.117

**Full retail returns in practice.** The [published brief](https://github.com/parmarkm/aurvenik/commit/1a39ed79c9df5d8ac9e58deb62a2a41792ab96a7) preceded the code. G1–G4 cover the [non-member correction](../15-roadmap/ordering-and-billing.md#ob-03g--completed-sale-refunds-and-returns). OB-03E remains on hold for the Owner’s card comparison and explicit approval. No Nu’Ark, membership, wallet, provider or deployment changes.

**Try it.** Run `pnpm dev:demo` with managed staff, a mapped outlet and [practice billing configured](../10-modules/30-finance/billing.md). Use a fictional, fully paid retail receipt with its issued bill. Open **Workspaces → Sales → Sale returns**. Ask “Review the reversal for receipt 12” using your number. The Owner checks the goods and authorizes credit. The operator checks the original payment split, simulates the exchange and uses “Record refund for receipt 12”. Follow the [walkthrough](../10-modules/30-finance/billing.md#completed-sale-returns). Only a person can confirm either step.

| ID | Operations and evidence | Observed in practice |
| --- | --- | --- |
| G1 | [Billing adapter](../../server/store/billing/returns.ts), [eligible sources](../../server/store/billing/returns.test.ts), [ticket and stock tests](../../server/store/returns/kitchen.test.ts) | Review left the register, Books and stock unchanged. Owner approval credited the original ₹120 and ₹60 lines with their original tax and recorded the batch quantities and disposition. A complete prior credit was reused. A pending handoff stopped even for a Books credit. A recorded handoff remained visible. No returned items or consumed ingredients went back to stock. |
| G2 | [Payout](../../server/store/returns/confirm.ts), [journal validation](../../shared/billingJournal/index.test.ts), [Night Close tests](../../server/store/returns/closing.test.ts) | The next day’s ₹180 payout debited refunds payable and credited ₹30 cash, ₹70 UPI and ₹80 card. Both notes cleared. The previous day retained its gross collections. The new day’s ₹120 cash count became ₹90 expected. A stale signature was refused until recount and fresh sign-off. Advance refunds stayed separate. |
| G3 | [Access and scope](../../server/store/returns/access.ts), [authenticated routes](../../tests/sale-returns-api.test.ts), [exclusions](../../server/store/returns/exclusions.test.ts), [recovery](../../server/store/returns/recovery.test.ts) | Refused unsigned, cross-origin, revoked, wrong-role, wrong-actor, stale, altered and unconfirmed requests. Rejected unbilled, member, partner, wholesale, credit, partial and locked cases. Competing approvals produced one set of notes. Audit failure rolled back both kinds of writes. Recovery from a copy kept one payout journal and omitted the reference and reason from activity. |
| G4 | [Local prompts](../../modules/operations/returns.test.ts), [review and confirmation](../../web/returns/ReturnSteps.tsx), [Chromium](../../tests/sale-returns.spec.ts) | Four local actions opened the same Sales workflow without a model. Checked receipt selection, manual and prompt entry in both directions, keyboard cancellation, account switch, required digital reference, cash and split tenders at 375, 768 and 1366 px. A lost payout response survived reload and retried with the identical command. |

**Boundaries.** [Sale returns](../../server/ports/returns.ts) is optional. Its [private records](../../server/store/returns/rows.ts) link disposition and actual payout separately to the immutable issue. Billing supplies the verified source and notes. Books posts journals. The [composition root](../../server/store/index.ts) supplies settled credit IDs, corrected kitchen orders and payout-day totals to independent consumers. The counter requires no new approval for ordinary sales. The reviewed dependency and public-name lists add no packages.

**Upgrade and recovery.** At v0.1.116 (`7091bef`), created two ₹120 sales and one full credit. Closed and copied the database, then upgraded the copy. The initial sales, stock, Books and register matched exactly. No payout was inferred. Approving receipt 1 reused CN/2026/000001. Recording it added only journal 14. Both steps replayed after restart without another write. Back up a closed store before upgrading. Preserve subsequent activity if recovering. After a lost reply, check the receipt with the same account and use **Retry saved confirmation**. Verify the physical exchange with the Owner before any further action. Never send money again to recover a response.

**Limits.** Fully paid, billed, non-member retail sales only. Confirming records a simulated exchange. Physical return isolation, waste evidence, payment execution, statutory review, cost valuation and real outlet acceptance remain separate. Member and partial adjustments, bookings, third-party channels, rewards and carry are outside this release.

**Local release checks.** Node 24.22.3, pnpm 11.25.0, PGlite and Chromium. Full-history drift passed against all three compatibility revisions. No runtime or owner cycles. Passed 23 tooling checks, eight service and ownership checks and 1,200 action and prompt checks. The focused runs passed 21 service, route and journal cases, with 15 additional prompt cases included in drift. Lint reported the existing 89 size warnings and no errors. Build passed with the existing bundle size warning. All 20 browser cases passed including ₹180 → retry → restart and reprint → ₹360, the signed practice shift, counter payments, pre-order refunds and kitchen progression. The [main workflow](https://github.com/parmarkm/aurvenik/actions/workflows/architecture.yml?query=branch%3Amain) runs full Vitest and the existing broad browser suite on push. The two new return browser cases run locally using the command below.

**Corrections during verification.** The first prompt check exposed the sale-return matcher intercepting supplier stock returns. Kept purchase bill requests with Inventory and added a regression. The mixed browser example now configures both digital clearing accounts. The server uses the explicit tax entry point for native ESM loading. No check or permission was relaxed.

```sh
pnpm docs:actions
AURVENIK_BASE_SHA=1a39ed79c9df5d8ac9e58deb62a2a41792ab96a7 pnpm check:drift
pnpm lint
pnpm build
pnpm exec vitest run --maxWorkers=1 server/store/returns server/store/billing/returns.test.ts \
  shared/billingJournal/index.test.ts tests/sale-returns-api.test.ts modules/operations/returns.test.ts
pnpm exec playwright test --workers=1 --timeout=90000 --reporter=list \
  tests/sale-returns.spec.ts tests/company-counter.spec.ts tests/practice-day.spec.ts \
  tests/checkout.spec.ts tests/checkout-tender.spec.ts tests/pos-billing.spec.ts tests/billing.spec.ts \
  tests/preorder-refund.spec.ts tests/kitchen-queue.spec.ts tests/closing-tender.spec.ts
```

**Next action.** Rehearse one fictional split refund at a mapped outlet with separate Owner and Barista accounts. Compare the cleared notes, retained gross sales and cash due at Night Close. Keep OB-03E on hold. Earlier next actions are historical.

## P10 · OB-03G · Published brief

**Brief first · 2 January 2027.** The Owner brought forward [OB-03G](../15-roadmap/ordering-and-billing.md#ob-03g--completed-sale-refunds-and-returns) for non-member retail sale returns. See [the planned workflow](../10-modules/30-finance/billing.md#completed-sale-returns). OB-03E stays on hold. Nu’Ark remains independent. Reviewed the baseline, credit and payout gap, ownership, access, scope, anchors, links and staged changes. No runtime changes or tests in this documentation pass. The subsequent release records G1–G4 above.

**Runnable baseline.** Local and GitHub main agreed at `7091bef` (v0.1.116). The remaining OB-02F checks finished after publication. [GitHub Actions](https://github.com/parmarkm/aurvenik/actions/runs/53295366449) passed all 4,179 tests and 155 browser cases. Locally 4,175 passed in the first run and the four timeouts passed on rerun with their original limits.

## P10 · OB-02F · v0.1.116

**Practice counter.** The Owner selected [kitchen preparation and handoff](../15-roadmap/ordering-and-billing.md#ob-02f--kitchen-preparation-and-handoff) alongside independent Nu’Ark work. The [published brief](https://github.com/parmarkm/aurvenik/commit/087c0c0e42a2d11fe4802e06315efc4601b1d657) preceded implementation. OB-03E stays on hold pending the Owner’s actual card comparison and explicit approval. No website, marketplace, membership or live changes.

**Try it.** Run `pnpm dev:demo` with an active managed account and mapped outlet. Hold an order and check the KOT number. Use **Workspaces → Dashboard → Kitchen queue** or “Show kitchen queue”. Follow the [walkthrough](../10-modules/21-kitchen/held-ticket.md#preparation-and-handoff). Pre-orders keep their [separate collection check](../10-modules/18-pos/preorder-permissions.md#record-a-handover).

| ID | Scope and evidence | Observation |
| --- | --- | --- |
| F1 | [Held-order operation](../../server/store/holds/kitchen.ts), [step records](../../server/store/holdRows/progress.ts) and [practice tests](../../server/store/holds/progress.test.ts) | One KOT for two Cappuccinos. Preparation worked before or after checkout. No skipped steps or unpaid handoff. One ₹240 sale and one confirmed handoff. Recheck showed the time. Sale, stock, Books, billing, drawer, batches and material balances stayed unchanged by kitchen actions. |
| F2 | [Instructions at payment](../../server/store/holdRows/instructions.ts) and [revision tests](../../server/store/holds/progress.test.ts) | A no-op amendment kept readiness. Two cups becoming one started a new revision. Cancellation removed the order and preserved the stop notice. Changes of product, quantity or service at payment each invalidated readiness and displayed the final instructions. |
| F3 | [Access](../../server/store/holds/kitchenAccess.ts), [authenticated routes](../../tests/kitchen-progress-api.test.ts) and [recovery](../../server/store/holds/progressRecovery.test.ts) | Denied absent sessions, helpers, wrong role or operator, revoked accounts, unmatched outlets, changed payloads and stale reviews. Two competing handoffs had one winner. An interrupted session rolled back the transition and activity. Retry after restart recovered the original time. Older adapters still served holds. |
| F4 | [Local routing](../../modules/operations/kitchen.test.ts), [review](../../web/kitchen/Review.tsx) and [Chromium exercise](../../tests/kitchen-queue.spec.ts) | Five local prompts obeyed the role matrix. No provider call or automatic action. Switched between prompt and screen, dismissed a review, used keyboard confirmation, rejected stale work and recovered a lost handoff response with the same command after reload. Reviewed 375, 768 and 1366 px layouts. |

**Ownership.** The [optional counter operations](../../server/ports/counter.ts) isolate the queue. Held orders own progress, review and the private table. Checkout supplies final instructions in its transaction. The queue does not query sales or stock tables. [Dashboard](../../web/dashboard/Dashboard.tsx) hosts a separate view and uses its existing refresh signal. The [shared rules](../../shared/kitchen/progress.ts) apply to screen, prompt and server. Reviewed the new dependencies and names in the two architecture lists. No added package.

**Upgrade and recovery.** On `a368206`, created paid KOT 1 (₹240), cancelled KOT 2 and amended KOT 3 to one Cappuccino. Closed the database and upgraded a copy. Only KOT 3 appeared, at revision 1. After restart, replaying Start kept one activity. The old sales, stock, Books, active holds and original slip matched on both checks. Preserve a closed backup before upgrading. Never restore it over subsequent activity. If a reply is lost, check the same KOT, consult the kitchen and retry the saved confirmation. Do not repeat physical work or delivery. Earlier closed tickets have no preparation history.

**Local checks at publication.** F1–F4 passed on Node 24.22.3, pnpm 11.25.0, PGlite and Chromium. Full-history drift passed all three baselines, with no dependency cycles, 23 tooling tests, eight ownership and service tests and 1,177 action and prompt checks. Lint reported the existing 89 size warnings and zero errors. Build passed with the existing bundle warning. All 13 kitchen service and API cases and 27 browser cases passed, including ₹180 → lost reply → restart and reprint → ₹360, the 10 → 7 → 5 practice shift through signed close and the separate pre-order flow.

**Rechecks.** Corrected the test that tried to review an already sold cart, narrowed ticket lookup for TypeScript, and made the stored and retried handoff requests serialize identically. The complete local Vitest run was still in progress at publication. It reported four timeouts in three older files during concurrent builds and browser work. A first rerun under load also timed out. All 19 tests in those files passed together after the other jobs finished. No timeout or check was weakened. Check the [workflow on main](https://github.com/parmarkm/aurvenik/actions/workflows/architecture.yml?query=branch%3Amain) for the full suite on the release revision. The new kitchen browser cases run locally with the commands below.

```sh
pnpm docs:actions
AURVENIK_BASE_SHA=087c0c0e42a2d11fe4802e06315efc4601b1d657 pnpm check:drift
pnpm lint
pnpm build
pnpm exec vitest run --maxWorkers=3 --testTimeout=90000 --hookTimeout=90000
pnpm exec vitest run --maxWorkers=1 --testTimeout=90000 --hookTimeout=90000 \
  server/store/carts.test.ts server/store/index.test.ts server/store/production.test.ts
pnpm exec playwright test --workers=1 --timeout=90000 --reporter=list \
  tests/kitchen-queue.spec.ts tests/kitchen.spec.ts tests/holds.spec.ts tests/hold-amendment.spec.ts \
  tests/hold-cancellation.spec.ts tests/dashboard.spec.ts tests/company-counter.spec.ts \
  tests/practice-day.spec.ts tests/checkout.spec.ts tests/pickup-counter.spec.ts
```

This workspace used `pnpm_config_verify_deps_before_run=false` to use the installed dependencies. No changes to verification scripts. The [brief workflow](https://github.com/parmarkm/aurvenik/actions/runs/53291413132) passed. No actual shop handoff, LAN model, printer or live billing validation. Prompts run locally and require manual confirmation.

**Next action.** Rehearse one kitchen-to-counter handoff with separate production and counter accounts at the mapped outlet. Keep OB-03E and marketplace work gated. Earlier next actions below refer to their own checkpoints.

**Previous baseline.** Local and GitHub main agreed at `a368206` (v0.1.115). The full local suite completed with 4,139 passing tests after the checkpoint below. [GitHub Actions](https://github.com/parmarkm/aurvenik/actions/runs/53286660388) passed, including 155 browser checks.

## P10 · OB-02E · v0.1.115

**Practice counter.** [The brief](../15-roadmap/ordering-and-billing.md#ob-02e--record-pickup-once) was [published first](https://github.com/parmarkm/aurvenik/commit/386f9953c4b02a2da5057828b5d920a7f2064033) against v0.1.114 at `7d2192b`. The Owner requested independent ordering work alongside Nu’Ark. OB-03E stays on hold for the real-card check and Owner confirmation. No change to membership, shared contracts, Nu’Ark or marketplace authority. Earlier next actions below apply to their own checkpoints.

**Try it.** Use `pnpm dev:demo` with the [practice counter prerequisites](../10-modules/18-pos/preorder-permissions.md). After billing, enter the B reference in Sales or Pre-orders and check pickup, or ask “Record handover for pre-order B12”. The current **Authorize pickup** assignment governs both paths. Verify the collector and confirm once at the exchange. No change to the walk-in POS.

| ID | Operation and evidence | Result |
| --- | --- | --- |
| E1 | [Eligibility and recording](../../server/store/billing/handover.test.ts) using the [pickup operation](../../server/store/billing/handover.ts) | Open, cancelled and credit orders were blocked. On a ₹500 order the ₹200 day-one advance and ₹300 day-two balance stayed intact. A different operator confirmed pickup once. One redacted activity. No change to stock, materials, bills, sales, Books or either drawer. |
| E2 | [API and proof checks](../../server/store/billing/handover.test.ts) and [role matrix](../../tests/pickup-access.spec.ts) | Missing session, false confirmation, injected actor, changed operator, policy, credentials, withdrawn grant or credit note prevented a new record. A legacy adapter retained lookup without the write. Each role saw the correct controls and local prompts when granted and revoked. |
| E3 | [Repeat and recovery](../../server/store/billing/handoverRecovery.test.ts) with the [private pickup table](../../server/store/billing/handoverRows.ts) | Concurrent copies returned the same time. Two independent submissions for one booking produced one winner. Changed content was refused. Another booking succeeded. Final session loss rolled back the record and audit. Reopening a closed copy preserved one receipt and one handover. |
| E4 | [Local action and privacy checks](../../modules/operations/pickupHandover.test.ts) and [browser practice](../../tests/pickup-counter.spec.ts) | Both prompts opened the authorized check. No provider call or automatic confirmation. Tested keyboard confirmation and dismissal at 375 px, a changed reference and lost response at 768 px and access revoked after review at 1366 px. Rechecking showed the saved time and no second confirmation. |

**Upgrade and recovery.** Created a fictional B2 with two loaves on the original `7d2192b` code. Closed the store, opened a copy under the new code and checked it before confirming. No fabricated handover. Confirmed once and replayed after reopening. Receipt 1, the ₹120 daily total, stock, Books and billing history matched the original snapshots on both passes. One activity remained. Preserve a closed backup before upgrading. If the reply is lost, check the same reference and reconcile uncertainty with the Owner. Never release again from an old screen or restore an older store over new activity. No historical evidence can establish who took goods before this feature.

**Local verification · E1–E4 passed in practice.** Full history, Node 24.22.3, pnpm 11.25.0 and Chromium. Both drift runs passed all three compatibility baselines. The final run reported zero cycles, 23 tooling checks, eight ownership and service checks and 1,150 action and prompt tests. Only the handover approval type and schema were added to the public name list. No new module dependency. Build passed with the existing bundle size warning. Lint passed with 89 size warnings. A blocked automatic pnpm store refresh required `pnpm_config_verify_deps_before_run=false` for the installed dependencies. The verification scripts themselves were unchanged.

**Regressions.** All 18 focused pickup service tests passed. After separating the pickup status hook and browser fixtures, 19/19 Chromium cases passed across the nine files below. Included ₹180 → lost response → restart and reprint → ₹360, pre-order advances, refunds, policy changes and the practice shift through signed close. The full local Vitest run was still running at this checkpoint. Check the [GitHub workflow for main](https://github.com/parmarkm/aurvenik/actions/workflows/architecture.yml?query=branch%3Amain) for the full suite on the published revision. The workflow selects browser regressions separately. Run the pickup cases locally as shown.

```sh
pnpm docs:actions
AURVENIK_BASE_SHA=386f9953c4b02a2da5057828b5d920a7f2064033 pnpm check:drift
pnpm lint
pnpm build
pnpm exec vitest run --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000
pnpm exec playwright test --workers=1 --timeout=90000 --reporter=list \
  tests/pickup-counter.spec.ts tests/pickup-access.spec.ts tests/preorder-policy.spec.ts \
  tests/preorder-advance.spec.ts tests/preorder-refund.spec.ts tests/billing-orders.spec.ts \
  tests/company-counter.spec.ts tests/practice-day.spec.ts tests/checkout.spec.ts
```

**Next action.** Rehearse one paid collection with two authorized staff on an isolated outlet practice counter. Confirm the second person sees the first handover time. Real collection, physical devices, live model, external payment and live approval remain unverified. Keep separate website work independent and leave OB-03E paused.

## P10 · OB-03D · v0.1.114

**Scope.** [Scan before item entry and settle the reviewed bill](../15-roadmap/ordering-and-billing.md#ob-03d--settle-the-reviewed-bill). [Decision 017](../17-decisions/017-ark-counter.md#current-authorization) separates local practice settlement from connected profile lookup. This entry supersedes the earlier laptop interruption below. Use the consolidated `main` release. The [tested source](https://github.com/parmarkm/aurvenik/commit/b61cd6b066b11dc9de628d967bca6d4766cba264) follows the [recovery brief](https://github.com/parmarkm/aurvenik/commit/22013348b708dc13ee4ae0214718332961e4d3b2).

| ID | Operation | Implementation and observed result | Boundary |
| --- | --- | --- | --- |
| D1 | Cashier selects Non-member or asks for a payment review | The [ordinary counter](../../server/store/index.test.ts) retains a single ₹180 sale on replay and restart. Two separate orders total ₹360. A failed directory still allows a walk-in. | Local practice |
| D2 | Authorized cashier opens Member or asks “Find a member for this order.” | The [private comparison](../../tests/counter-member.spec.ts) shows masked card and wallet type before confirmation. The [scan-first flow](../../tests/counter-member-checkout.spec.ts) shows fictional Simran, family, oat milk and the rate only after verification. A first scan follows the same order for up to five minutes. A verified populated basket requires another check after edits. | Keyboard input, desktop and mobile emulation. Physical readers pending. |
| D3 | Cashier reviews the discount by screen or prompt | An eligible ₹120 coffee becomes ₹99. Adding a ₹60 loaf changes the bill to ₹153. ₹18 lifetime plus ₹9 extra on coffee. [Allowance and replay](../../tests/member-settlement.test.ts) reject an earlier primary quote after family spend. [Retail conversion](../../server/store/billing/memberSettlement.test.ts) keeps line savings when rules change. | Isolated R02 offers. No authority from website prices. |
| D4 | Cashier confirms payment by hand | [Reviewed charges](../../tests/counter-member-checkout.spec.ts) reject overpayment. ₹100 cash plus ₹53 UPI survives a lost reply, reload and retry. A ₹50/₹60/₹43 cash, UPI and card split reconciles to ₹145.72 plus ₹3.65 and ₹3.63 GST. One sale, stock and materials, applicable bill and journals, and one local reward request commit together. Unconfigured clearing fails without consuming the allowance. | Practice. No provider payment or wallet credit. |
| D5 | Staff-authenticated device read | [Reader tests](../../tests/ark-connected.test.ts) cover changed family, unauthorized session, separate device signer, strict response and disabled pricing. [Hostinger deployment](https://github.com/parmarkm/nuark/blob/27f53b09e734c8046ab6a36479f90f3bd9d50ebd/horizons/ARK-counter-lookup.md) ran Nu’Ark code `113e34c`. The laptop observed 401 for unsigned and replayed requests. Through an isolated signed-in, mapped POS the same synthetic miss returned 404 from Nu’Ark and an unconfirmed result locally. A request without a staff session returned 401. Zero sales. | Live HTTPS transport only. No real customer data accessed. Website service preferences are empty. |

**Test findings.** The first mobile test exposed an order fingerprint mismatch on leaving membership after a scan. Normalizing the empty order through its schema restored cancellation. A second comparison on the same verified basket cannot silently change the presenter. A cold request exceeded four seconds. A bounded 12-second timeout allowed the complete staff check to finish in 3.9 seconds. A slow or unavailable site never substitutes sample data.

**Release checks.** Full history, Node 24.22.3, pnpm 11.25.0 and Chromium. `AURVENIK_BASE_SHA=22013348b708dc13ee4ae0214718332961e4d3b2 pnpm check:drift` passed the three compatibility baselines, 23 tooling checks, eight ownership and port tests and 1,138 action and prompt tests. Zero runtime and owner cycles. The only new server adapter consumes the member port. Membership owns paid requests. Billing coordinates over the existing store composition and shared receipt types. The [manifest](../../scripts/architecture/dependencies.json) records the additional view, contract and storage dependencies. No new model or payment authority. `pnpm lint` had zero errors and 94 size warnings. `pnpm build` passed with the bundle size warning.

**Regression record.** `pnpm exec vitest run --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000` started before the final two corrections. It passed 4,117 of 4,119 tests and caught two failures in the new cases for ending an early scan and refusing a second presenter. A fresh run of both affected files passed all six tests. The [ordering plan](../15-roadmap/ordering-and-billing.md#ob-03d--settle-the-reviewed-bill) records the trigger and fix for each. The [GitHub workflow](../../.github/workflows/architecture.yml) repeats the full suite from the committed source.

**Final local checks.** All 64 focused tests passed across nine files including both regressions, member APIs, prompts, store restart and fiscal conversion. Chromium passed 13/13 member cases and 33/33 associated cases in checkout, tenders, totals, customer selection, fiscal and automatic billing, claims, sale readiness, sandbox and cart recovery. A keyboard test initially pressed Enter before the reservation finished. After asserting Member was enabled, three consecutive repeats and the complete membership run passed. Used one worker, a 90-second timeout and temporary settings to start the fixture with `node --import tsx` without the standalone runner socket. Verified both startup modes in isolated directories, including missing and malformed key denial. D1–D5 have practice evidence. The [branch workflow](https://github.com/parmarkm/aurvenik/actions/runs/53243084526) passed on the exact commit, including full Vitest and 155 Chromium cases. Real card, physical reader, printer, model service and outlet sign-off are outstanding.

**Consolidation · 2 January.** The Owner requested both tested branches on `main`. Aurvenik advances from `a41c8ed` through `b61cd6b`. Nu’Ark advances from `9ca6323` through the registration alert revision `928cdc4` to the [read-only lookup revision](https://github.com/parmarkm/nuark/commit/27f53b09e734c8046ab6a36479f90f3bd9d50ebd) `27f53b0`. Both [Nu’Ark MySQL checks](https://github.com/parmarkm/nuark/actions/runs/53264509372) passed at the published `8ff19a7`. The four shared documents matched byte for byte. Five in-memory requests from [Aurvenik](../../server/arkLookup.ts) passed Nu’Ark validation for current and legacy IDs, QR, barcode and a verified Indian mobile format. The responses were simulated profiles. Consolidation changes no application logic, grants no new authority and performs no deployment.

**Local consolidation checks.** On Node 24.22.3 and pnpm 11.25.0 the drift check passed against the previous `main` and both historical baselines. It found no runtime cycles and passed 23 tooling, eight ownership and service, and 1,138 action and prompt checks. Lint and build passed with the same 94 size warnings and bundle warning. All 32 focused tests and 14 browser cases passed, including recovery of the ₹153 practice payment, the original ₹180 → restart → ₹360 sale sequence and the signed practice close. Check the published commit separately in [GitHub Actions](https://github.com/parmarkm/aurvenik/actions/workflows/architecture.yml?query=branch%3Amain).

```sh
AURVENIK_BASE_SHA=a41c8edaf0639bce9cf69b33402d5a850746cb97 pnpm check:drift
pnpm lint
pnpm build
pnpm exec vitest run --maxWorkers=1 --testTimeout=90000 --hookTimeout=90000 \
  tests/ark-connected.test.ts tests/member-settlement.test.ts tests/counter-member*.test.ts \
  server/store/index.test.ts server/store/billing/memberSettlement.test.ts
pnpm exec playwright test --workers=1 --timeout=90000 --reporter=list \
  tests/counter-member.spec.ts tests/counter-member-discount.spec.ts \
  tests/counter-member-checkout.spec.ts tests/practice-day.spec.ts
```

**Rehearse and recover.** Follow the [two isolated launch paths](../../README.md). The receipt is the authority for replay. Do not downgrade over discounted sales, erase the local request journal or substitute sample offers for a missing remote reader. Stop the connected process to disconnect. Retire its key on the private API if needed. Keep the gateway and private API rollback pair in the Nu’Ark record.

**Next action.** With the adult presenter’s permission, compare one real card in read-only mode at the mapped outlet. End the check without a payment. Physical scanner acceptance, commercial eligibility, reward posting, returns and live checkout require separate evidence and approval.

## Earlier OB-03D checkpoint · superseded

The [approved brief](https://github.com/parmarkm/aurvenik/commit/0296548a9327cec435fdeb59bf6cc256f95a230e) precedes the laptop edits. **In progress.** The following observations apply to that working copy. The GitHub branch at this documentation checkpoint does not yet contain the executable changes. Do not install it as the new till.

| Check | Local evidence before the laptop disconnected |
| --- | --- |
| D1–D3 | The seeded coffee and loaf cost ₹180 on a walk-in order. A fictional family scan before item entry produced ₹99 for coffee, then ₹153 with the loaf. Split ₹100 plus ₹53 survived lost response, reload and retry. Both printed layouts displayed the discounted amount. |
| D4 | The settlement suite passed 3/3 including shared allowance, hold claim and recovery. The six focused fiscal suites passed 46/46 including rejected clearing configuration, automatic posting, staff review and conversion. A practice split of ₹50 cash, ₹60 UPI and ₹43 card reconciled with ₹145.72 base, ₹3.65 CGST and ₹3.63 SGST. These are fixture outcomes. No live money or points. |
| D5 | The laptop adapter exercised both [packaged Nu’Ark services](https://github.com/parmarkm/nuark/blob/1e5aaa3bfe37108476d1baeb59a4e173c3f27431/horizons/ARK-counter-lookup.md) with fictional inputs. [Isolated MySQL](https://github.com/parmarkm/nuark/actions/runs/53238705476) passed both jobs. Neither website deployment, live device configuration nor actual scanning at the outlet has been verified. |

**Earlier recovery instructions.** Recover the existing laptop worktree on `p10/ob-03d-member-billing`. Preserve all uncommitted edits and compare the current branch with GitHub before integrating this documentation. Resolve the unused approval binding in the editable order without carrying a payment proof back into the draft. Recheck the phone layout for read-only profiles, then run drift, lint, build, all unit and browser checks in sequence. Commit and verify the runnable revision before the laptop trial. The protected reader uses a server-only device key. Never commit that value, share the registration service credential or copy customer data into a fixture. Follow the website rollout procedure, retain the previous archives and prove authenticated denial and a synthetic miss before any customer test.

**P10 · [ARK-ID](../11-integrations/ark-counter.md#ark-id--membership-identity) · Verified in local practice.** The Owner approved **ARK by Nu’Ark · Artisan Rewards & Kinship**. [The published naming brief](https://github.com/parmarkm/aurvenik/commit/5cbcd9b02e668c70d0760ba5b3f25b1b07038618) preceded the [restart test](../../tests/counter-member.test.ts) directory rename. The runnable POS remains v0.1.113 at `fe404d4`. No application or database migration, permission, operation, pricing, payment or deployment changed. Previous programme references use the current name.

| Acceptance | Evidence on the naming revision | Result |
| --- | --- | --- |
| ARK-ID-01 | Scanned all tracked file names and text for the retired programme token. Checked relative links and anchors. Compared the four [shared documents](../11-integrations/ark-launch.md) byte for byte with [Nu’Ark’s approved wording](https://github.com/parmarkm/nuark/commit/8d709b81886debfb6ec3871fa029c6987a15feaa). | No obsolete programme labels. Links resolve and all four copies match. Independent product and company names remain unchanged. |
| ARK-ID-02 | [OB-03 counter checks](../15-roadmap/ordering-and-billing.md#v01113-practice-review) passed for keyboard, mobile, role denial, manual and local prompts, masked lookup, repeat, failed source, restart and the ₹180 retry followed by a second sale at ₹360 cumulatively. ZXing decoded both symbols on the supplied fictional ARK reference artwork. [Local Membership](../../modules/membership/index.ts) returned the same masked family result from each and rejected an empty directory. | 170 focused Vitest checks and 22 Chromium cases passed. No connected account, allowance debit, receipt change or payment authorization. |

**Offline card check.** A separate Chromium harness rendered the reverse from [Nu’Ark 393e483](https://github.com/parmarkm/nuark/commit/393e4834bdd63b6d13877a9ca5b0fa15007ed904) at 660 pixels for fictional `NUARK-A7K92P`. Each independently decoded string matched Aurvenik’s unchanged [practice record](../../server/practiceMembers.ts), returned a family card ending in **92P**, and conveyed no authority to pay. Only the scan result crossed between the two isolated processes. This is an image check, not a device or synchronization trial.

**Verification.** Full history, Node 24.24.0 and pnpm 11.25.0. `AURVENIK_BASE_SHA=5cbcd9b02e668c70d0760ba5b3f25b1b07038618 pnpm check:drift` passed against the brief and both contract floors, with 23 tooling, eight ownership and service, and 1,135 prompt and operation checks. `pnpm lint` had 64 existing warnings and no errors. `pnpm build` passed with its chunk-size warning. The sandbox denied the tsx launcher's IPC socket, so a disposable Playwright configuration used `node --import tsx tests/fixture-server.ts` for the same isolated practice server. No assertion changed. Check [hosted workflow results](https://github.com/parmarkm/aurvenik/actions/workflows/architecture.yml) separately. The actual outlet scanner, physical W55, LAN model and connected service remain unverified.

**Repeat and recover.** Use the v0.1.113 walkthrough below. Return to `fe404d4` for the prior documents and fixture. There is no business data to restore for this task. Older website IDs with 16 hexadecimal suffixes are still unsupported at the counter. Never truncate them.

**Next decision.** Review the [OB-03D settlement boundary](../15-roadmap/ordering-and-billing.md#billing-and-membership-at-the-counter) with the Owner. [Decision 017](../17-decisions/017-ark-counter.md#current-authorization) still holds connected work and settlement.

## Prior handoff · 31 December 2026

**v0.1.113 · Verified in local practice · [OB-03C · Review a member discount](../15-roadmap/ordering-and-billing.md#v01113-practice-review).** The [GitHub brief](https://github.com/parmarkm/aurvenik/commit/da7eb20ba1c33c27153cb546721876a8ccfb31e1) preceded implementation. All four local acceptance cases have evidence. [Decision 017](../17-decisions/017-ark-counter.md#current-authorization) adopts lifetime savings and a monthly allowance. Earlier time-limited examples are historical.

**Try it.** Run `pnpm install --frozen-lockfile` and `pnpm dev:demo` in a separate practice store. Follow the [example](../15-roadmap/ordering-and-billing.md#v01113-practice-review) with one coffee and one loaf. Compare the fictional family card, then choose **Review discount** or ask “Show this order’s member discount.” The quote is ₹153. Charge still uses ₹180. No schema migration or live member data.

**Next decision · OB-03D.** Review an atomic settlement brief before applying any member price or posting a reward request to a real bill. Keep the shared R02 contract update, website connection, earnings, receipts, correction, close, LAN model and shop acceptance separate. The last practice build without this read is v0.1.112.

## Last verified counter check

**v0.1.112 · Verified in practice · [OB-03B · Identify and verify a member](../15-roadmap/ordering-and-billing.md#ob-03b--identify-and-verify-a-member).** The Owner approved the Aurvenik-only check at `ec1587a`. The [brief](https://github.com/parmarkm/aurvenik/commit/80aadc83118573ade38df76d6c84160fede09f2d) preceded code. See the [same plan for the four practice checks](../15-roadmap/ordering-and-billing.md#v01111-practice-review), the [prompt correction](../15-roadmap/ordering-and-billing.md#ob-03b-prompt-compatibility-correction) after the v0.1.111 hosted forecast failure and [Decision 017](../17-decisions/017-ark-counter.md#current-authorization).

**Try it in practice.** Finish pending work, stop the previous practice process and use `pnpm install --frozen-lockfile` and `pnpm dev:demo`. Sign in at the [practice counter](http://127.0.0.1:3001) as Owner, Café or Barista. Check the [company and outlet setup](../00-index/employees.md#try-a-shift). Add an item. Choose **Member** or ask “Find a member for this order.” After permission, enter fictional `NUARK-A7K92P` in the private form, check the family card ending **92P** and select **Verify member**. Select **Verified → End check** to change members. Regular checkout remains available. Checks expire after five minutes and a restart requires fresh verification. There is no schema migration.

**At v0.1.112.** OB-03C awaited Owner approval. Actual discounted collection, rewards, printing, SMS and connected acceptance remain pending. The website is outside this release. The LAN, device, shift, compliance and recovery gates remain open before shop release.

## Earlier counter pricing practice

**v0.1.110 · Verified in practice · [OB-03A · Review the payable amount](../15-roadmap/ordering-and-billing.md#ob-03a--review-the-payable-amount).** The [practice walkthrough and four cases](../15-roadmap/ordering-and-billing.md#v01110-practice-review) remain in the ordering and billing plan. The Owner approved this read at `a1e3c5c`. [The brief](https://github.com/parmarkm/aurvenik/commit/fa2a5e4558e6e194941f440f2c5ef458b3f9cf92) preceded code. See [Decision 017](../17-decisions/017-ark-counter.md#current-authorization).

**Try it on a closed practice copy.** Reconcile pending work first. Run `pnpm install --frozen-lockfile` and `pnpm dev:demo`. Reload the [counter](http://127.0.0.1:3001) and sign in as Owner, Café or Barista. Add a Cappuccino and a Sourdough Loaf. Choose **Review total** or ask “Explain this bill.” Expect ₹180 on the original menu. With automatic billing off the dialog shows **GST unavailable**. Only isolated tests inject discounts. Close the dialog to edit or use ordinary **Charge**. No storage migration is needed.

## Previous practice release

**v0.1.109 · OB-02D practice.** [Results by ID](ob02d-evidence.md) · [Owner setup and staff walkthrough](../10-modules/18-pos/preorder-permissions.md) · [Original acceptance criteria](../16-tasks/foundation/OB-02D.md#acceptance-cases). The Owner approved configurable permissions and independent address and postal PIN settings. Each booking, advance, cancellation, approval, payout, final bill and handover check requires its own current grant.

**OB-02D walkthrough.** Reconcile pending work first. Run `pnpm install --frozen-lockfile` and `pnpm dev:demo`. Reload all tabs at [the local counter](http://127.0.0.1:3001). With an approved outlet menu, Billing terms and eligible stock, open **Workspaces → Settings → Pre-orders**. Assign people, set permissions and field choices, give a reason and confirm the review. Sign in as an assigned operator and open **Sales** or **Pre-orders**. Type “Start a pickup booking for two loaves” in **Ask AI** or select **Book pickup**. Supply fictional buyer details on screen. Check the B reference before collecting an advance. Missing invoice details must be completed privately before issue. Verify collection separately. The pickup check does not record a physical handover.

**Earlier documentation review.** Compared [43478be](https://github.com/parmarkm/aurvenik/commit/43478be) with [automatic billing evidence](p08a-evidence.md), checkout, fiscal issue, receipt conversion, both print layouts and the [membership examples](../11-integrations/ark-sync-v1.md#shared-examples-for-acceptance). Checked local links and anchors, the four proposed OB-03A IDs and the example arithmetic. Existing tax and tender helpers agreed on ₹913.50, including a ₹300 cash and ₹613.50 UPI split. At that documentation checkpoint all OB-03 acceptance cases were pending. No build, full drift, connected or device run for this documentation change. Rehearse the Qbit, LAN, printing, shift and recovery before shop release.

## Earlier checkpoints

**Independent website result.** [Nu’Ark W03](https://github.com/parmarkm/nuark/blob/274b73a5068ff2424b403172bf226bf3373aefe8/horizons/SMS-01-W03-evidence.md) passed eight isolated cases. Review the simultaneous claim that returned 503 before a deliberate retry gave 409. No SMS delivery, public registration, website deployment or POS connection.

### Historical approvals and prerequisites superseded by v0.1.109

**v0.1.108 · OB-02C practice.** [Evidence by acceptance ID](ob02c-evidence.md) · [Cashier and local AI steps](../10-modules/18-pos/sale-readiness.md) · [Approved task](../16-tasks/foundation/OB-02C.md). The Owner approved `ec52f9e`. The implementation boundary was recorded at `c1f422a` before code. Every new applicable payment requires current clearance, enough eligible materials and a matching review. Existing receipts remain retrievable.

**Try it on the development laptop.** Stop collection and reconcile pending attempts before upgrading. Use a separate closed backup of practice data. Run `pnpm install --frozen-lockfile` and `pnpm dev:demo`, then open [the practice counter](http://127.0.0.1:3001) and reload all tabs. On a fresh store add Cappuccino and ask “Can I charge this order?” or select **Charge**. Expect the Owner review message. In [Recipes](../10-modules/06-recipes/sale-clearance.md) the Owner selects Cappuccino, **Sale review** and **Review for sale**, checks the measured recipe, confirms the listed packaging or explicitly selects **None required** and confirms approval. Recheck the basket, select **Charge** and confirm the practice tender manually. No bulk clearance. Older unlinked items need a measured recipe first.

**Active · 31 December.** The Owner approved [OB-02D](../16-tasks/foundation/OB-02D.md#implementation-boundary--31-december-2026) at `ff9f3d9`. Start with Owner settings, explicit outlet assignment and a single decision for both input methods. No new permission takes effect until all callers enforce it. Finish each documented dependency before the next one. The last verified app is v0.1.108. All eight workflow cases are pending. The Owner independently approved Nu’Ark W03 at `7ca50c4`. No release, SMS or deployment.

**Settings checkpoint.** The [practice log](ob02d-evidence.md) records isolated Owner settings and local AI checks. The integrated workflow is still pending. The next prerequisite is Billing’s booking identity and estimate. Protect the full invoice and Customer contract.

**Prior review · 31 December.** [OB-02D · Configurable pre-order permissions](../16-tasks/foundation/OB-02D.md) is the only active Aurvenik design. The Owner requested configurable permissions, including final billing and pickup, and configurable address and postal PIN requirements. [Review the proposed settings and shift example](../10-modules/18-pos/preorder-permissions.md). Future production and custom cake bookings will have their own OB-02 brief. All eight OB-02D cases remain pending. Current software still requires Owner Billing to book, cancel and fulfil.

**Next after approval.** Start with the Owner settings and permission decision. The current employee duty list has no pre-order assignment, the final billing workflow has no separate pickup check, and the current buyer contract requires address and PIN. Resolve these dependencies in order through owned, reviewed interfaces. Keep policy changes inactive until enforcement is complete. No implementation is authorized by this review.

**Parallel website review.** [Nu’Ark W02](https://github.com/parmarkm/nuark/blob/main/horizons/SMS-01-W02-evidence.md) passed six isolated cases. [W03](https://github.com/parmarkm/nuark/blob/main/horizons/SMS-01-W03.md) proposes an offline Membership exercise. See the [joint plan](../11-integrations/ark-launch.md). No code, hosted change, provider access, integrated release or shop operation authorized.

**Revised documentation review · 31 December.** Compared [5668296](https://github.com/parmarkm/aurvenik/commit/5668296988ac215431e9c540f7b6c3ef73878863) with Staff, Workforce, Billing, PAY-03/04, buyer and print contracts. Checked the Markdown-only diff, links and anchors, phase, seven permissions, four address and PIN combinations, eight retained acceptance IDs, tables, four mirrored documents, six shared JSON examples and staged whitespace. No application, migration, hardware or live tests in this documentation pass. Version unchanged.

**Earlier documentation checks · 31 December.** Compared `6af79a3` and prior release evidence with access, Billing, stock and payment paths. Checked Markdown-only scope, phase links and anchors, tables, eight unique case IDs, the matching joint documents, six shared JSON examples and staged whitespace. Application version unchanged. No application, hardware, provider or connected test was run for this documentation review.


**Previous release** — v0.1.107 · [OB-02C-P practice evidence](ob02cp-evidence.md). Back up the closed practice store, install with `pnpm install --frozen-lockfile`, start `pnpm dev:demo` and reload the browser. Follow [Recipes → Sale review](../10-modules/06-recipes/sale-clearance.md). The Owner confirms packaging or a withdrawal. A new revision requires another review. No change to checkout.

**Previous release** — v0.1.106 · [P10 OB-02B practice evidence](ob02b-evidence.md). Use a closed backup and a mapped practice outlet. Install with `pnpm install --frozen-lockfile`, start `pnpm dev:demo` and reload counter tabs. Follow [kitchen cancellation](../10-modules/18-pos/kitchen-cancellation.md). The counter operator confirms the exact saved revision and contacts the kitchen. A lost response must use the original reference.

**Previous release** — v0.1.105 · [P10 OB-02A kitchen amendments](ob02a-evidence.md). Pull main, run `pnpm install --frozen-lockfile` and `pnpm dev:demo` on a separate practice copy. Reload all tabs. Hold two Cappuccinos as Table 4, resume, reduce to one and follow the [kitchen review](../10-modules/18-pos/kitchen-amendments.md). Ask “Review kitchen amendment for Table 4” or select the same review on screen.

**Previous authorization.** The Owner authorized recipe clearance from `8fe592e`. The updated [implementation brief](../16-tasks/foundation/OB-02C-P.md) was verified on GitHub at `246a207` before wiring. The next decision is [OB-02C payment enforcement](../16-tasks/foundation/OB-02C.md). Pre-order permissions, OB-03 and local ARK are separate. Nu’Ark SMS-01-W01 has independent isolated results at `314d772`. No W02, external SMS or deployment.

**Earlier documentation review · 30 December.** Compared `ef65817` with the [OB-01 gap](ob01-ordering-billing-audit.md#reproduced-gaps), [OB-02B evidence](ob02b-evidence.md), menu, recipe, allocation, checkout, billing, authorization and relevant test sources. The missing-recipe path still skips usage. The [decision](../17-decisions/017-ark-counter.md#current-authorization) keeps Aurvenik as the sole planned POS. The parallel Nu’Ark review at `888645f` concerns SMS-01 only. Website ARK-01 has isolated results. Connected acceptance remains open.

**Earlier documentation checks.** Markdown scope, references and anchors, tables, acceptance IDs, shared JSON examples, four mirrored documents and staged whitespace. No version change. At that point all OB-02C and conditional prerequisite cases were pending. No application, physical device, deployment or live message test.

**SMS-01 · Queued for Owner review only.** Read the [local brief](../16-tasks/foundation/SMS-01.md), [shared agreement](../11-integrations/sms-01-contract.md) and [release sequence](../11-integrations/ark-launch.md#where-sms-01-fits). The existing [P07 sender](../../server/customerOtp/delivery.ts) needs its own bearer gateway. Its credential and proof stay separate from Nu’Ark. The proposed diagnostics require an authorized Owner and do not send codes. Review does not start a second implementation task.

**SMS-01 documentation review** — Compared `f2bc31a` and website `30ed052` against the P07 setup, delivery acknowledgement, staff permissions, Nu’Ark membership sender, simulator observation and release gates. Review covers the Markdown diff, references, examples, shared copies and acceptance numbering. At the original review SMS-01-A01 through A05 and website W01 through W08 were pending. Website W01 has since passed in isolation. No runtime test, credential inspection, provider connection, deployment or version change.

**Membership continuity review · documentation only** — At Aurvenik `ab19526` and Nu’Ark `0cdba24`, compared the [counter port](../../server/ports/counter.ts), [closing checks](../../server/store/closing.ts), [late-sale rules](../10-modules/32-shifts/late-sales.md), standalone website routes, private gate and WEB-01 evidence with the [shared requirements](../11-integrations/ark-continuity.md). Closing still has no ARK comparison. Standalone website purchase and reversal handlers remain separate. The [decision](../17-decisions/017-ark-counter.md#30-december-addendum--continuity-and-recovery) and [P10 stages](../11-integrations/ark-counter.md#sequential-acceptance-plan) specify the gaps. The ARK-06 review remains in place, with ARK-07 recovery proposed next. The documentation checks covered the staged Markdown diff, relative links, anchors, table structure, OB-02B and ARK-01 acceptance IDs, ARK-01 through ARK-07 ordering, V1-01 through V1-10 and matching shared files. No application, performance, integration, database, hardware or deployment result is claimed.

**Earlier documentation review** — Compared the discard, closure, ticket, stock and role contracts at `f68cd8d` with the proposed acceptance cases. The previous evidence now uses the actual Owner role ID. The review covers Markdown, references and shared contract consistency only. No application version or test result changed.

**Joint plan** — [Decision 017](../17-decisions/017-ark-counter.md) keeps one active brief per repository. WEB-01 reports an independently tested private candidate at `2a97aad`. No connected acceptance ID has passed. Keep the [1 January target](../11-integrations/ark-launch.md) conditional on the recorded gates. [Baseline and remaining checks](ark-planning-review.md).

**Previous release** — v0.1.104 · [P09 PAY-06 bill-specific sandbox UPI](pay06-evidence.md). Pull main, run `pnpm install --frozen-lockfile` and use `pnpm dev:demo`. The Owner enables Simulated gateway in **Settings → Payments**. The cashier opens **Charge → UPI → Generate sandbox UPI QR**. Use a separate Owner session to simulate payment, then check status and finish at the counter.

**Previous release** — v0.1.103 · [P09 PAY-05 payment settings and demand drafts](pay05-evidence.md). Pull main and use `pnpm dev:demo` on practice data. The Owner configures Cash, UPI, Card and Split under **Settings → Payments**. Use **Books → Demand drafts** to receive or resolve a credit-invoice draft.

**Previous release** — v0.1.102 · [P09 PAY-04 refunds for cancelled pre-orders](pay04-evidence.md). Pull main and run `pnpm dev:demo` with practice data. Use **Sales → Pre-order refunds** at the counter. The Executive Chef opens **Pre-order refunds** from Workspaces. An approved payout appears in Night close on the return day.

**Previous release** — v0.1.101 · [P09 PAY-03 pre-order advances](pay03-evidence.md). Pull main and run `pnpm dev:demo` with practice data. Start in Billing terms to link the advance liability. Use **Sales → Pre-order advances** as cashier and **Books → Billing → Pre-orders** as Owner.

**Previous release** — v0.1.100 · [P09 PAY-02 counter payments](pay02-evidence.md). Pull main and run `pnpm dev:demo` on practice data. Select Cash, UPI, Card or Split under Charge. The cashier confirms amounts received. The Owner reviews clearing links in **Books → Billing → Billing terms**.

**Previous release** — v0.1.99 · [P09 PAY-01 drawer totals](p09-evidence.md). Pull main and run `pnpm dev:demo` on practice data. Night close shows cash, UPI, card and total collections for the selected trading day. “Reconcile today's collections” opens the same view for counter staff.

**Previous release** — v0.1.98 · [P08-A automatic POS billing](p08a-evidence.md). Run `git pull --ff-only origin main`, `pnpm install --frozen-lockfile` and `pnpm dev:demo`. Reload existing tabs. Use fictional data. The Owner enables automatic issue at **Workspaces → Books → Billing → POS billing**. It starts off and existing practice receipts stay unchanged.

**Previous release** — v0.1.97 · [Mac build fix for recipe trial worksheets](p08-evidence.md#v0197--portable-worksheet-imports). From the checkout, run `git pull --ff-only origin main` and `pnpm dev:demo`. Dependencies, accounts, practice records and AI actions are unchanged. For the first installation, use `pnpm install --frozen-lockfile` before starting the demo.

**Previous release** — v0.1.96 · [P08 sales and billing](../16-tasks/foundation/P08.md). Run `pnpm install --frozen-lockfile` and `pnpm dev:demo`. Reload existing tabs. Sign in as Owner and choose **Workspaces → Books → Billing** or ask “Open billing”. Use an isolated copy and fictional records. Ordinary POS cash receipts still need same-day review before appearing in the practice ledger. See the [walkthrough](../10-modules/30-finance/billing.md) and [evidence](p08-evidence.md).

**Previous release** — v0.1.95 · [Customer privacy and restricted Settings](../16-tasks/foundation/P07-privacy.md). Run `pnpm install --frozen-lockfile` and `pnpm dev:demo`. Use fictional records only. Follow the [notice, permission and erasure walkthrough](../10-modules/26-customers/customers.md). Only the Owner can open Settings or review erasure. Existing installations must reload all counter tabs after upgrading. Review the [release evidence](p07-evidence.md) and [privacy gates](../10-modules/26-customers/privacy.md) before considering real data.

**Previous release** — v0.1.94 · [Owner-controlled customer verification](../10-modules/26-customers/customers.md#owner-setup). Run `pnpm install --frozen-lockfile` and `pnpm dev:demo`. The Owner can open **Workspaces → Settings → OTP** or ask “Open OTP settings”. Fresh installations default to off. Enter an approved HTTPS gateway URL and bearer token only in the dedicated fields. Explicitly saving off overrides the older environment configuration and clears the active credential. [Release evidence](p07-evidence.md) tracks OTP-01 through OTP-05.

**Previous release** — v0.1.93 · [Customers at the counter](../10-modules/26-customers/customers.md). Run `pnpm install --frozen-lockfile` and `pnpm dev:demo`. The counter still starts in Walk-in. An Owner records a fictional company under **Workspaces → Settings → General**. Open **Customer** in the order pane or ask “Find this consenting customer”. [P07 verification](p07-evidence.md) covers CUS-01 through CUS-09.

**Open work in [P09](../16-tasks/foundation/P09.md#p09-work-after-pay-06)** — The [sandbox UPI walkthrough](../10-modules/30-finance/sandbox-upi.md) remains available. Merchant UPI provider selection follows the ordering and billing work unless the counter rehearsal identifies it as a pilot dependency. Marketplace settlement follows the priority plan above.

**P07 field checks** — Rehearse [P07](../16-tasks/foundation/P07.md) with a fictional customer and the intended counter roles. Link one paid visit and leave another anonymous. Confirm the private history, refusal, permission withdrawal, Owner review and erasure. Check that receipts remain intact and a fresh profile has no previous history. Leave the optional HTTPS code gateway disabled. Delivery has been simulated only. The Owner must review privacy, retention, staff access and the provider before a real trial.

**Previous release** — v0.1.92 · [Customer rules and phone verification](p07-evidence.md). The isolated rules preceded the counter integration.

**Previous release** — v0.1.91 · [Supplier payables and input credit](../10-modules/30-finance/payables.md). Run `pnpm install --frozen-lockfile` and `pnpm dev:demo`. Sign in as Owner. Open **Workspaces → Books → Payables** or ask “Open payables”. Use a practice company with a dated site registration, an open accounting period and fictional supplier invoices. The Owner must approve each posting. [P06 evidence](p06-evidence.md) covers AP-01 through AP-11.

**Independent P06 rehearsal** — Rehearse the [10 kg example](../10-modules/30-finance/payables.md) with the intended chart, confirm the unbilled account clears and compare the supplier statement and line-level tax to Books. Keep bank activity, government filings and live cutover outside the demo.

**Previous release** — v0.1.90 · [Payables calculation and journal rules](p06-evidence.md). The independent rules preceded the integrated workspace.

**Previous release** — v0.1.89 · [Recipe trials and kitchen SOPs](../10-modules/06-recipes/trials.md). Use `pnpm install --frozen-lockfile` and `pnpm dev:demo`. As Owner, confirm the bakery site in **Staff → Employees**. Open **Workspaces → Recipes → Import** or ask “Check my R04 upload”. Bring the private JSON locally. Review each mapping and missing target before use. [Practice results and limitations](p05a-evidence.md). Previous “next” notes are historical.

**Independent verification task** — [P05-A](../16-tasks/foundation/P05-A.md) RCP-18. In an isolated copy containing the F01 receipt, compare the original full R04 export with the same master and check the counts, conflicts, pinned evidence and retry. The full export was unavailable here. Keep shop verification for RCP-15 separate. P06 follows the recipe phase. Retain [Decision 016](../17-decisions/016-purchasing-and-stock.md) and the [P13 costing handoff](../16-tasks/foundation/P13.md).

**Requirements** — [F01–F07](../17-decisions/010-native-accounting.md) → [P01–P15 and dependencies](../15-roadmap/development.md) → [release checklist](../13-testing/release-checklist.md). [Baseline at v0.1.59](v0.1.59-baseline.md) covers earlier behaviour and outstanding field checks. Keep the [working agreement](../00-index/working-agreement.md) in force.

**Open in parallel** — Shop LAN model, physical devices, multi-user shift trials and forecast accuracy. P04 verifies Executive Chef shortage authority in practice. P09 tracks payment collection and reconciliation. Books remains a practice ledger. The Owner can post selected purchases. Sales posting, live GST and accounting activation remain separate.

# v0.1.87 · Site deliveries and invoice matching

Use **Workspaces → Inventory management → Site stock** or ask “Show site stock”. Receive a physical lot, match split supplier invoices, check available and unbilled balances, and reconcile exact trial quantities. The [operating guide](../10-modules/08-inventory/site-stock.md) explains when to use the immediate bill flow. The existing counter stays focused on sales. Site receipts require a company site. Production and made-to-order sales use their own mapped location plus shared legacy receipts. Purchased finished goods continue through outlet acceptance.

**Limits** — Practice only. Supplier returns for matched invoices, payables and tax credit decisions are P06 work. Recipe trials currently use operator-entered references. Trial worksheets, managed recipes and published SOPs belong to P05-A. The private source files remain outside Git. Reconcile and protect local backups before considering a shop rollout. [P05 evidence](p05-evidence.md) records verification and recovery.

# v0.1.86 · Purchasing quantities

PUR-01 introduces exact mass conversion, recipe recovery and purchase estimates behind the existing counter. No new action or stored data yet. [Practice results](p05-evidence.md).

# v0.1.85 · Employees, site duties and shortage review

Verified [P04](../16-tasks/foundation/P04.md) in practice. Follow [Staff → Employees](../00-index/employees.md) to record a person with or without a login. Link an account and authorize specific duties. A scoped Executive Chef can review shortages separately from the cash close. Manual and local prompt approvals use the same rules. Unlinked logins retain their prior permissions. Payroll and per-site material balances remain planned. [Evidence](p04-evidence.md).

# v0.1.84 · Employee assignment policy

[P04](../16-tasks/foundation/P04.md) now has tested rules for employee identity, account links and duties by operating location. This is an internal change. Staff, registration and checkout remain unchanged. [Evidence](p04-evidence.md).

# v0.1.83 · GST rules and document checks

The Owner can review dated classifications, explain the current cart or a separate domestic sale, compare supplier components and distinguish transfers by GSTIN in **Workspaces → Books → GST & tax**. Try “Show GST rules” or “Explain the tax on this order”. [Walkthrough](../10-modules/30-finance/gst.md) · [P03](../16-tasks/foundation/P03.md). All eight practice criteria passed locally. No verified rate table, live tax, journal, stock write or invoice issuance is enabled by these checks. GitHub Actions remains blocked by account billing. [Evidence](p03-evidence.md).

# v0.1.82 · Dated GST rules and exact arithmetic

The [P03](../16-tasks/foundation/P03.md) foundation is available to the next workspace increment. No new screen or tax effect in this version. [Evidence](p03-evidence.md).

# v0.1.81 · Local release checks

Added an [optional pre-push check](../13-testing/module-checks.md#local-enforcement-when-github-actions-is-unavailable) after GitHub reported a billing lock. The tested counter, contracts and AI workflows remain unchanged. [Results and limitations](p02a-evidence.md).

# v0.1.80 · Module checks and offline commands

[All ten P02-A acceptance IDs](../16-tasks/foundation/P02-A.md) passed in practice. Local commands open the appropriate editors with model access off. Check module boundaries, API compatibility and the supported prompt guide using the [module change procedure](../13-testing/module-checks.md). [Results and limitations](p02a-evidence.md).

# v0.1.79 · AI actions and interactive reports

Browse role-specific examples, edit a proposal in its normal review or ask for an explanation and supporting rows. [Prompt and permission guide](../07-ai/action-guide.md). [Results and limitations](p02a-evidence.md).

# v0.1.78 · Replaceable services and storage ownership

Routes depend on explicit operations. Books can be mounted on its own. Private table operations, transaction coordination and API compatibility have dedicated checks. [Results and limitations](p02a-evidence.md).

# v0.1.77 · Trial balance

**19 December 2026** — ACC-007 passed both [practice checks](p02-evidence.md). Check the original opening. Select a period to compare carried balances, movements and closing balances against entries.

# v0.1.76 · Period locks

**19 December 2026** — ACC-006 passed both [practice checks](p02-evidence.md). Review the period and reason, then confirm the permanent lock. Check its history.

# v0.1.75 · Linked reversals

**19 December 2026** — ACC-005 passed both [practice checks](p02-evidence.md). Find the original by its displayed number. Choose a date and explain why. Check the opposite lines and confirm.

# v0.1.74 · Manual journals

**19 December 2026** — ACC-004 passed both [practice checks](p02-evidence.md). First add expense account 5000 Packaging. Check the date and lines. Enter a narration, review and confirm.

# v0.1.73 · Opening balances

**19 December 2026** — ACC-003 passed both [practice checks](p02-evidence.md). Review the two accounts and ₹1,000 on each side. Add a narration. Confirm the opening once.

# v0.1.72 · Accounting periods

**19 December 2026** — ACC-002 passed both [practice checks](p02-evidence.md). Review both dates, confirm and inspect the open period. Add May separately.

# v0.1.71 · Chart of accounts

**19 December 2026** — ACC-001 passed both [practice checks](p02-evidence.md). Review the code, name and class. Confirm. Repeat with “Add equity account 3000 Capital”.

# v0.1.70 · Company documents

**19 December 2026** — PRO-006 passed both practice criteria. Choose a local file, check extracted details and explicitly confirm any change. See [release checks](p01a-evidence.md).

# v0.1.69 · Bank accounts

**19 December 2026** — PRO-005 passed both practice criteria. Review bank details and default uses. No payment is initiated. See [release checks](p01a-evidence.md).

# v0.1.68 · Statutory review

**19 December 2026** — PRO-004 passed both practice criteria. Check P01 GST records, missing details, site licences and expiry reminders. See [release checks](p01a-evidence.md).

# v0.1.67 · Directors and signatories

**19 December 2026** — PRO-003 passed both practice criteria. Review one term and authority. Ask “Show authorised signatories” for current signers. See [release checks](p01a-evidence.md).

# v0.1.66 · Addresses and contacts

**19 December 2026** — PRO-002 passed both practice criteria. Review the private company contacts and three office addresses. See [release checks](p01a-evidence.md).

# v0.1.65 · Company information

**19 December 2026** — PRO-001 passed both practice criteria. Review corporate identifiers and the financial year start. See [release checks](p01a-evidence.md).

# v0.1.64 · Preview existing records without changing them

**19 December 2026** — All four preview criteria and all 23 P01 acceptance checks passed. The upgrade and restore rehearsals preserved the original receipt and stock. Multiple possible receiving sites leave a supplier bill unresolved. See [ORG-005](../16-tasks/foundation/ORG-005.md) and the [P01 results](p01-evidence.md).

# v0.1.63 · Record GST status by site and period

**19 December 2026** — All four date and access checks passed. The reviewed intervals remain independent of fiscal calculations. See [ORG-004](../16-tasks/foundation/ORG-004.md) and the [P01 results](p01-evidence.md).

# v0.1.62 · Define operating sites

**19 December 2026** — All four site checks passed. Bakery and café operations were recorded separately at the same address. See [ORG-003](../16-tasks/foundation/ORG-003.md) and the [P01 results](p01-evidence.md).

# v0.1.61 · Link the trading brand

**19 December 2026** — The original name, company and issued sale survived a rename. All four acceptance checks passed. See [ORG-002](../16-tasks/foundation/ORG-002.md) and the [P01 results](p01-evidence.md).

# v0.1.60 · Record the legal company

**19 December 2026** — All seven acceptance IDs passed on isolated data. The legal company remains separate from receipt settings. See [ORG-001](../16-tasks/foundation/ORG-001.md) and the [P01 results](p01-evidence.md).

# v0.1.59 · Background intelligence

**19 December 2026** — Run `pnpm dev:demo` for practice or `pnpm dev` for the regular counter. **Workspaces → Dashboard → Background intelligence** is available to Owner, Executive Chef and Bakery. Ask “Show shift priorities” or follow the [operator guide](../10-modules/12-batches/background-intelligence.md).

**Local operation** — The [same server](../17-decisions/009-background-intelligence.md) checks production and material risks on startup and one minute after each check finishes. It saves the latest complete result and daily evidence for [forecast learning](../10-modules/12-batches/forecast-learning.md). The first daily forecast survives later changes. An offline model, a closed browser or extra tabs do not control the worker. The chef still decides what to make. External model ranking remains opt-in per review.

**Checks** — The production build, all 1,991 Vitest checks in 172 files and 21 distinct Chromium checks passed. These included the end-to-end practice shift, stock alerts, a stale report, role switches, checkout retries and reviewed production drafts. The six advice, intelligence and learning browser checks passed again after the last wording changes. Layouts were checked at 320, 375 and 1,380 pixels. ESLint reported the existing 16 length warnings and no errors. Vite reported the large main bundle.

**Additional isolated exercises** — A v0.1.57 database retained the original receipt, menu, recipes and inventory through the upgrade. A real timer with a simulated midnight cleared a flour alert after a delivery without a browser. With 73,000 synthetic single-line receipts across 730 dates, a concurrent check and duplicate checkout produced one sale against a forecast of 100, leaving 99 units of demand. This verifies one narrow data shape.

**Next practice check** — Leave the local server running through normal shifts and record stockouts between checks. Review the saved errors with the chef after at least seven comparable days. Real demand accuracy, the shop’s LAN model and POS latency under the shop’s full mix of sales, production and materials remain unverified.

# v0.1.58 · Forecast learning

**19 December 2026** — Start with `pnpm dev:demo`. In **Batches → Production advice** choose **Forecast accuracy**. The [guide](../10-modules/12-batches/forecast-learning.md) covers a new counter, later comparisons and prompts. The [decision](../17-decisions/008-forecast-learning.md) explains the evidence required before changing a product estimate.

**Checks** — TypeScript, Vite, 165 targeted Vitest checks and 12 Chromium checks passed, including checkout, forecast review on mobile, a model outage and recovery of the original capture after restart. Vite still reports a large bundle. The data was simulated. Accuracy with the shop’s real trading patterns remains unverified.

**Next** — Run the first-capture operation while the server remains up and surface production and material checks outside Batches. Starting the server is the only automatic trigger in this version.

# v0.1.57 · Production advice

**19 December 2026** — Run `pnpm dev:demo`, sign in as Owner, Executive Chef or Bakery and open **Workspaces → Batches → Production advice**. Try “What should I bake today?” or the [14-croissant exercise](../10-modules/12-batches/production-advice.md). The example needs 18 in complete mixes at ₹204. Available ingredients support a draft of 12 at ₹136. A café product shows how many servings its supplies can cover.

**How it works** — A local [forecast](../07-ai/05-intelligence/production-advice.md) combines paid sales, weekday patterns, comparable festivals and seasons, today’s supply, recipe yields and invoice prices. Review missing ingredients, transfer opportunities, recent waste and surplus. The estimate refreshes every minute while the Batches view is active. The [planning decision](../17-decisions/007-production-advice.md) explains the order of allocation. A sales target is temporary. Only the existing production and checkout actions use stock.

**Model review** — **Ask AI to prioritise** uses the model selected in **Settings → AI** to rank verified checks. The advice stays available without a model. An isolated HTTP service exercised the integration, including the default model selection. The shop’s LAN model, ranking quality and forecast accuracy on shop data remain unverified.

**Checks** — TypeScript and the production build passed. The full Vitest run passed 1,939 of 1,940 tests, with a draft-cost assertion failing during the change. All 85 advice tests including that case passed on a fresh run. Across the browser runs, 35 distinct Chromium checks in 16 files passed after narrowing a café balance assertion. These included the practice shift and restart, manual drafts, prompt routing, café deductions and a changed-stock warning. Checked layouts at 1,380, 375 and 320 pixels. ESLint reported 16 length warnings and no errors. Vite still reports a large bundle.

**Next practice check** — Record each morning’s estimate and the chef’s chosen quantity for a small set of items. Compare them with sales, waste and any time out of stock at close. Review the model’s top checks with the chef. The app does not yet save forecast history or measure unfilled demand.

# v0.1.56 · Recipe quantities, bakery batches and café servings

**19 December 2026** — Start with `pnpm dev:demo` and open **Workspaces → Recipes**. The [walkthrough](../10-modules/06-recipes/recipe-quantities.md) includes exact quantities for a practice croissant batch and a made-to-order latte. Existing recipes and plans are preserved. Enter missing yields before new production.

**Bakery** — Save the finished quantity with the ingredient totals. The [stock check](../05-ux-design/counter/recipe-stock.png) highlights shortages for one recipe. **Plan batch** opens the [planner](../05-ux-design/counter/recipe-planner.png) at the minimum. Plans and starts accept whole multiples only. Starting deducts ingredients and per-unit packaging once. Direct output assumes the full mix. Enter actual output separately, including when some pieces were lost.

**Café** — The [serving view](../05-ux-design/counter/recipe-cafe.png) shows the ingredients for one cup. Checkout applies the paid quantity, rounding each line’s ingredient amounts up to whole grams. Products without recipes still have no ingredient tracking. A missing yield on a saved recipe or an ingredient shortage blocks payment. See the [accounting decision](../17-decisions/006-recipe-yield.md).

**AI** — **Settings → AI** distinguishes API discovery from a successful language model response. Try “Generate a recipe for Butter Croissant for 6 units”. The model proposes ingredients. Verify quantities and material names before confirming. A direct lookup such as “Show recipe for Cappuccino” runs locally. The API test used an isolated HTTP service. The shop’s actual model and the quality of its suggestions still need an on-site check.

**Checks** — The TypeScript and production build passed. All 1,852 tests in 156 Vitest files passed, along with 74 distinct Chromium checks across 33 browser test files. The checks include mobile recipe creation, manual operation during an AI outage, concurrent payment retries, legacy recipes, partial production starts and lower actual output. ESLint reported 16 length warnings and no errors. Vite still reports a large bundle.

**Next practice check** — Run a small batch and a drink against the shop’s own measured recipes. Compare the posted movements with the physical quantities used, particularly recipes that divide into fractional grams.

# v0.1.55 · Material stock alerts

**18 December 2026** — Start with `pnpm dev:demo`. Owner, Executive Chef and Bakery can open **Workspaces → Inventory management → [Stock alerts](../05-ux-design/counter/stock-alerts.png)**. Select a row to see [daily demand, the expected gap and supplier credit](../05-ux-design/counter/stock-forecast.png). The [planning guide](../10-modules/08-inventory/stock-alerts.md) explains the timing, defaults and assumptions. Existing accounts, bills and stock carry forward.

**Practice** — Ask “When will Wheat flour run out?” or “Draft indent from forecast”. With 100 g used each day, setting usable life to five days with one buffer day changed the test purchase from 700 g to 400 g. After confirmation the suggestion became a follow-up. Available stock remained 200 g. Use **Festivals and seasons** to add historical and upcoming dates under matching names.

**Limits** — This release recalculates local estimates while the dashboard or inventory views are open. Check sparse history, delivery dates, actual lot expiry and shared credit before ordering. Recommendations never dispatch purchases. No external model or notification service is required.

**Checks** — The TypeScript build, targeted unit and integration suite and 23 Chromium cases passed. Verified the alert layout at 320, 375 and 1,366 pixels. Simulated two years of activity across 100 materials with 73,100 stock movements and 10,500 fulfilled orders to check calculation and matching. The simulation excluded storage and rendering. The existing 18 lint length warnings and Vite bundle size warning remain.

# v0.1.54 · Material entry and outlet receiving

**18 December 2026** — Start with `pnpm dev:demo` and the [staff guide](../00-index/staff-accounts.md#where-to-record-a-delivery). Existing accounts and stock carry over. The counter still opens on Point of sale.

**Materials** — Owner, Executive Chef and Bakery use **Workspaces → [Inventory management](../05-ux-design/counter/materials.png)**. Choose **Add material**, **Receive materials** for unpriced stock or **Purchase bills** for invoiced stock. “Receive 2 kg of Wheat flour” opens the same material receipt. Post each delivery once.

**Finished products** — Barista, Café and Receiving helper use **Workspaces → [Receive products](../05-ux-design/counter/receive-products.png)**. The [phone view](../05-ux-design/counter/receive-products-mobile.png) highlights 7 in transit when the bakery produces 10 and sends 7. “Receive 7 units from batch 1” opens a review. Expired transfers stay outside the incoming group. **Receive resale product** accepts only active menu items configured as bought for resale. The owner retains product receiving under **Batches**.

**Checks** — TypeScript and Vite passed. All 607 focused unit and integration checks and 33 Chromium tests passed. They covered role restrictions, receipt retries, the practice shift through sign-off, invoice entry and checkout. Verified layouts at 320, 375 and 1,366 pixels. The existing 18 lint length warnings and Vite bundle size warning remain. This run used local prompt routing and simulated scanner input. A live AI provider and physical devices were outside the test.

# v0.1.53 · Purchasing inside Materials

**18 December 2026** — Run `pnpm install --frozen-lockfile` and `pnpm dev:demo`, then open **Workspaces → Materials**. Try the [purchase exercise and four practice PDFs](../10-modules/09-purchasing/material-purchases.md). Existing accounts and invoices carry forward. The POS remains the default for counter staff.

**Workflow** — Register a supplier, raise an indent, compare quotations and issue a PO. The stock ledger and the supplier balance update together on **Post bill and receive stock**. A 2 kg test order received as 750 g and 1,250 g ended with 2,000 g in Materials. A price difference on the second delivery required acknowledgement. Retrying an accepted invoice after a lost reply preserved the acknowledgement and produced one receipt. Use **Price movement** to open the supporting invoice and trace its order.

**Upgrade check** — A disposable v0.1.52 database with a named owner and one bill opened in v0.1.53. Retrying the historic invoice added no stock. A subsequent restart preserved the supplier profiles, two quotations, the partial PO and all seven bills in the trial, with 3,750 g of wheat flour available. Desktop and phone checks covered purchasing, suppliers, prices and bills.

**Limits** — English OCR, local prompt patterns and explicit review. No document retention, automatic supplier dispatch, live payment transfer or live model call. Check representative supplier formats, real phone capture and printed output with the staff before rollout. A linked indent authorizes one PO. Split deliveries use separate invoice numbers, and returns leave a received order closed.

**Checks** — A clean frozen install and the TypeScript and Vite build passed. All 1,687 unit and integration tests passed. The full Chromium run passed 178 of 179 cases. The account-switch test timed out and passed unchanged in the six-case rerun, which included all four final purchasing and document tests. The four also passed on a clean install. ESLint reported 18 existing length warnings and no errors. Vite warned about the main bundle size.

# v0.1.52 · Café stock and staff access

**18 December 2026** — Start with [owner setup](../00-index/staff-accounts.md). An empty installation requires a named local owner before anyone can open a business workspace. Existing accounts sign in as usual. Add the people working this shift in **Workspaces → Staff**. Up to three accounts may be active. [Switch account](../05-ux-design/counter/switch-account.png) verifies the incoming user and replaces the previous session across browser tabs. Finish or hold the current order before switching.

**Access** — Owner has full access. Executive Chef can review inventory and waste and authorize supplier returns. Bakery handles material receipts, issues, bills, recipes, production and dispatch. Café and Barista share outlet and counter responsibilities. Existing helper accounts retain their restricted duties. The [activity log](../10-modules/33-reports/activity-log.md) shows access changes and authenticated denials, account switches and business actions.

**Materials** — Follow the [café and supplier examples](../10-modules/08-inventory/materials-workspace.md). The POS checks recipe stock before cash confirmation and deducts it in the same transaction as the sale. A batch sale cannot deduct the same ingredients again. Use **Issue stock** for other consumption and give a reason. **Purchase bills** includes open invoices, balances, recorded payments, credit notes, returns and printable records. The [task contracts](../tasks/INV-007.md) and [local prompts](../07-ai/operation-coverage.md) cover retries and review.

**Verified trials** — The practice counter sold two cappuccinos and one loaf for ₹300, leaving 144 g of beans and 960 g of milk. Restart retained those balances, one sale and three accounts. A normal fresh counter had no material quantities. Upgrading a disposable v0.1.51 installation preserved its owner, supplier invoice and custom coffee recipe. Replaying an earlier receipt left 250 g beans and 500 g milk unchanged. A new cup using the saved 21 g and 115 g reduced those balances to 229 g and 385 g.

**Checks** — All 1,618 unit and integration cases and all 177 Chromium browser cases passed. A separate 165-case run covered prompt permissions, routing and stock controls. The TypeScript and Vite build passed with a main bundle size warning. ESLint reported 18 length warnings and no errors. Desktop and phone screenshots are in the [staff guide](../00-index/staff-accounts.md).

**Before the first shift** — Verify the sample cappuccino weights of 18 g beans and 120 g milk against the actual recipe. Receive stock in grams. A saved recipe without a yield blocks checkout. Products without recipes still sell without a material deduction. Raw materials share a stock pool and are checked again at payment. They are not reserved in a cart. Supplier payment entries track external payments. Credits stay on the source bill. Each returned invoice line needs its own reference. Tests used isolated local data and print emulation. Check the actual LAN model and physical devices separately.

# v0.1.51 · Materials from purchase to sale

**18 December 2026** — Open **Workspaces → Materials** in the local demo or as chef or admin. Run `pnpm dev` from the repository root, or use `PORT=3100 pnpm dev` on a free port. Stop the previous server before reopening the same data directory. Follow the [ten-loaf walkthrough](../10-modules/08-inventory/materials-workspace.md) or view the [stock screen](../05-ux-design/counter/materials.png), [phone layout](../05-ux-design/counter/materials-mobile.png) and [batch trace](../05-ux-design/counter/material-trace.png).

**What changed** — The [starter catalogue](../10-modules/08-inventory/starter-list.md) supplies 870 coded entries across 31 categories with no opening quantities. Add an ingredient or packaging item, assign an optional barcode, HSN and reorder level, post a multi-line purchase bill, or receive an unpriced delivery. Each saved bill preserves the recorded codes, lots, quantities, prices and taxes. Staff can look up a receipt, check available stock against the recipe, and trace usage to a sold batch. The [stock decision](../17-decisions/005-material-stock.md) covers expiry, holds and valuation.

**Trial** — Production of ten loaves used 200 g from the earlier flour lot, 300 g from the later lot and ten bags. The chef dispatched seven, the outlet received seven and the cashier sold two. The trace showed three in the bakery, five at the outlet, 350 g of flour remaining and five bags left. An independent v0.1.50 upgrade trial preserved earlier usage and an unlisted material through two opens. Replaying a supplier bill kept one receipt per line. A clean server launch and retry also verified the saved HSN and GTIN after profile changes.

**Checks** — All 1,528 Vitest checks passed in a clean run. All 173 Playwright cases passed on the final build in two groups of 25 and 148. The recipe routing fixture now includes catalogue and balance reads and checks the available egg stock before a recipe change. The production build passed with the existing main bundle size warning. ESLint reported 19 length warnings and no errors. The trial used a local database, keyboard input, browser print emulation and local prompt routing with the model endpoint offline.

**Limits and next check** — Use practice data. A recipe needs a yield before planning to track ingredient deductions. Made-to-order sales without a batch do not consume recipe stock. A quick receipt omits price and expiry. Bills support inward stock and purchase costs. Returns, credit notes, accounts payable and tax filing remain outside this release. Before real use, compare a supplier invoice with physical lots, verify item classifications and pack sizes, and test the actual scanner and printer.

# v0.1.50 · Operational foundation

**18 December 2026 · Milestone 5 of 5.** Use [the Nu’Ark shift guide](operational-foundation.md) for screen paths, AI prompts, screenshots, upgrade checks and device limits. Use **Workspaces** to check the installed version. To start a separate sample counter on a free port, run `PORT=3100 pnpm dev:demo`. Stop any instance already using that practice database before starting another.

**Result** — The chef produced 10 units from a product with no menu barcode. The barista received 7 across two dispatches, recovered an interrupted cart holding five, and took one ₹300 payment. After the owner approved one disposal, 3 remained in the bakery and 1 at the outlet. The signed close and activity survived restart. Expiry stopped all four from being sold.

**Counter** — The app checks price, expiry, availability and reservation priority before requesting cash. While cash is being collected, other terminals cannot claim or release the same cart. The payment window is temporary. The original unit reservation stays with the first cart.

**Scope** — One Fastify application, the existing React interface, Drizzle and PGlite. No dependency, model or external service change. Exact local prompts open the same role-checked operations as the screens. The trial used simulated time, keyboard scans and an unavailable AI endpoint. Confirm the hardware, live model, backup restore and multi-device setup before operating with real stock.

**Checks** — All 1,445 Vitest checks passed. The first browser run passed 167 of 169 cases. It surfaced a shared label prompt grouped with production and an earlier test expecting cash confirmation before a stock warning. After the changes, all 23 focused browser checks and the three prompt-library and shortage cases passed. A separate launch on port 3100 verified the served version and menu. The build warns about the size of the main bundle. ESLint reports 19 length warnings and no errors.

# v0.1.49 · Match deliveries to their dispatch

**18 December 2026 · Operational foundation, milestone 4 of 5.** Under [Batches → Transfers](../10-modules/12-batches/dispatch-matching.md), send a quantity or identify individual pieces. Accept each arrival against its dispatch. No scan is required. The outlet sells the shared batch stock, one unit per batch scan. Staff can follow the remaining pieces, including a short delivery that arrives later.

**Trial** — Local prompts and manual forms cover partial and out-of-order receipts, lost replies, stale counts and expired arrivals with evidence. A duplicate receipt keeps one movement and one activity record. The dispatch history marks allocations for older unlinked receipts as inferred, oldest first.

# v0.1.48 · Production and finished batch labels

**18 December 2026 · Operational foundation, milestone 3 of 5.** From [Batches](../10-modules/12-batches/production-lifecycle.md), the chef can report a stage, update the ready time and review the actual output and expiry. A saved plan creates no sellable stock. The confirmed dates control availability at both locations.

**Trial** — Manual entry and local prompts lead to the same review. A stage change does not deduct ingredients again. A stale date is rejected. A print retry reuses the label job, while an intentional reprint records another request. Check the printer before reprinting. The browser cannot prove that a physical label came out.

# v0.1.47 · Activity log

**18 December 2026 · Operational foundation, milestone 2 of 5.** Sign in as admin and open [Activity log](../10-modules/33-reports/activity-log.md) from Workspaces. Search for a batch, receipt or operator, or ask “Show activity for batch 1”. A cashier or chef cannot read this history. Activity begins on upgrade. No historical staff names are inferred.

**Trial** — The log and the business change share one database transaction. Tests cover rollback, repeated requests, admin-only access and links from cart recovery to the original batch. The view is read-only and stays off the selling screen.

# v0.1.46 · Interrupted orders

**18 December 2026 · Operational foundation, milestone 1 of 5.** Start `pnpm dev` and check the version under **Workspaces**. [Open carts](../10-modules/18-pos/cart-recovery.md) sits under **Held orders**. With staff enabled, a cashier sees their own open carts, and an admin sees all. Check any cash already collected before recovery or release. Existing named holds retain their own payment claim process.

**Trial** — Two browser sessions checked a takeaway coffee and the last outlet loaf. Manual and offline prompt recovery preserved both lines and the original batch. Retrying after a lost response gave one ₹180 sale. Admin release restored the unit and produced no receipt. The stale terminal could neither edit nor charge. Recovery starts at the last server-confirmed change. An old unowned reservation needs admin review.

**Verification** — Build, focused Vitest checks and 26 browser scenarios passed. The original counter sale, holds, checkout retries and two-terminal stock competition remain covered. Hardware and real LAN inference are outside this simulated run.

**Release sequence** — The next checkpoints add an operator activity log, complete production and batch labelling, then reconcile individual and bulk transfers. One three-account trial across all features will close the phase in v0.1.50.

# v0.1.45 · Optional product barcodes and dated trading cutoffs

**16 December 2026 · Development demo.** Stop the running counter, pull main, run `pnpm dev` and refresh the browser. If another app uses port 3000, use `PORT=3100 pnpm dev` in zsh and open the printed address. One server owns the data directory. Check **Workspaces** for v0.1.45.

**Sell by name** — Under **Workspaces → Menu items**, leave **Barcode** blank, choose a stock rule and save. Clear a code on an existing active product without archiving it. [BC-003](../10-modules/14-barcodes/stock-rules.md) keeps optional codes unique, including archived items, and retains the product ID, lots, reservations and expiry checks. Older items without a rule still default to **Bakery batch**. Review those products before the shift.

**Receipt trial** — Add Lime Soda at ₹50 with **Bought for resale**. It starts at zero. Select it by name in **Batches → Receive purchase** or ask “Receive 2 of item Lime Soda”. Review the lot and dates before confirmation. Retrying a lost response credited two units once. Selling both produced a ₹100 receipt and blocked another sale. The same checks passed with a supplied barcode.

**Trading day** — [CLOSE-002](../10-modules/32-shifts/trading-cutoff.md) addresses priority 5 of the [shift audit](nuark-practice-audit.md). Before the first sale or submitted close, set the time immediately. Afterwards, saving a new cutoff leaves the current day intact and changes the end of the following day. Try “Set trading day cutoff to 02:00” or use **Night close → Close settings**. Review the scheduled date after saving.

**Upgrade trial** — A disposable v0.1.44 database reproduced the audit case. After the upgrade, both 01:30 receipts appeared on 13 December. The original ₹120 signature was intact and the late ₹120 appeared for recount. The signed ₹240 correction, history and next day's ₹120 receipt survived restart. At midnight on 15 December, the new day opened at ₹0. Old releases lack complete settings history. Check any inconsistent older closes against the original receipts as described in the [decision](../17-decisions/004-trading-cutoffs.md).

**Verification** — Build, 1,363 Vitest checks and 158 Playwright tests passed, including the three-account practice shift and original checkout. ESLint reported 22 length warnings and zero errors. Vite flagged the 619 kB main bundle before gzip. The local API was verified on port 3100. Prompt checks used offline shortcuts and simulated model responses. The live LAN model, physical scanner, camera and printer remain untested.

**Recommended next trial** — Interrupt a counter holding the last outlet unit. Verify how staff identify and resume the original cart. Agree who can cancel an abandoned reservation while protecting the customer's claim. Keep the current business records authoritative during practice.

# v0.1.44 · Account for goods expiring in transit

**16 December 2026 · Development demo.** [TRANSFER-001](../10-modules/12-batches/expired-transfers.md) addresses priority 4 of the [shift audit](nuark-practice-audit.md#exceptions-that-block-live-use). Start `pnpm dev`, refresh open tabs and check the version under **Workspaces**. Use sample data. An existing expired dispatch can be reconciled without replacing the batch or changing its dates.

**What to try** — Open **Batches → Transfers** for a batch with expired units in transit. Staff at the destination check the count, attach a photo, give a reason and confirm. With AI enabled, “Receive 4 expired units from batch 1 at outlet” and “Return 3 expired units from batch 1 to bakery” prepare the same forms. Check the operator's actual batch number. The owner or Executive Chef reviews the evidence under **Waste** and approves disposal separately. See [desktop](../05-ux-design/counter/expired-desktop.png) and [phone](../05-ux-design/counter/expired-mobile.png).

**Operating choice** — Dispatches of a single batch share a barcode. The server links the confirmed counts to the [oldest outstanding dispatch first](../17-decisions/003-expired-transfers.md). Rejected disposal leaves the recorded location intact. Only a confirmed disposal reduces physical stock. All expired units stay off sale.

**Upgrade and recovery** — A disposable v0.1.43 database had 10 produced, 3 in the bakery and 7 expired in transit. Recording 4 arrivals and 3 returns, approving the outlet disposal, restarting and retrying left **6 bakery + 4 approved waste = 10**. The 3 returned units awaiting review were part of the 6 in the bakery. Both reports retained their dispatch references. The outlet photo and decision survived restart. A separate browser run verified the cashier, chef and owner accounts with the model offline.

**Midnight** — Refresh **Batches** if it stayed open across the change of date. After a refused receipt, **Refresh transfers** reloads the ticket. Retry a lost receipt before confirming the expired quantity. Two units accepted before midnight left five in transit. If acceptance never reached the server, all seven remained.

**Verification** — The build, 1,347 Vitest checks and 152 Playwright tests passed. The original ₹180 checkout and the three-account practice shift still pass. The final refresh hint was checked with 22 focused form and prompt tests and another build. ESLint reported 22 length warnings and zero errors. Vite flagged the 618 kB main bundle before gzip. The browser runs used simulated scans and a sample evidence file. The live LAN model and physical camera, scanner and printer remain untested.

**Next** — Priority 5 is preserving original trading-day boundaries when the cutoff changes. A later setting must not move sales between historical reports or make a signed close disagree with its sales. Continue using practice data.

# v0.1.43 · Barcodes and stock before the first sale

**16 December 2026 · Development demo.** [Stock rules and receiving](../10-modules/14-barcodes/stock-rules.md) address priority 3 in the [practice shift audit](nuark-practice-audit.md#exceptions-that-block-live-use). The earlier build accepted a ₹60 loaf on an empty database. The same direct attempt now fails. Tapping, scanning or applying a model suggestion goes through the same outlet checks.

**Update** — Start `pnpm dev` and check the version in **Workspaces**. Review **Menu items** as admin. Assign missing codes, keeping leading zeros, and select the correct rule. Older items default to **Bakery batch**. Existing plans and purchases lock their rule. Mark products prepared on demand as **Made to order** before creating any batches for them. The regular database receives no automatic stock.

**Try it** — Add Lime Soda with **Bought for resale** and a unique product code. Use **Batches → Receive purchase** or ask “Receive 2 of barcode 00123456” with the actual code. Enter the supplier lot and dates, review and confirm. Both browser trials dropped the first successful reply and retried after a reload. Each recorded one delivery. Selling the two bottles for ₹100 left zero sellable. The dashboard and Night close distinguish a supplier receipt from bakery output. See the [desktop editor](../05-ux-design/counter/stock-rule.png) and [mobile confirmation](../05-ux-design/counter/purchase-review-mobile.png).

**Practice** — The separate `pnpm dev:demo` counter on port 3001 starts with 12 received loaves. A side-by-side launch on disposable directories left the regular counter on port 3000 at zero. Restarts do not replenish sold or expired units. Use a fresh regular practice database for the three-account shift and the sample counter for the ₹180 checkout.

**Upgrade trial** — A disposable v0.1.42 database had one ₹60 receipt and a two-loaf hold. The original receipt replayed unchanged. The hold stayed intact with a missing code, zero units or stock in transit. After accepting three units, concurrent payment claims reserved two once. Retrying after a restart left one unit and exactly the two expected receipts of ₹60 and ₹120.

**Verification** — The build and all 1,312 Vitest checks passed. The full Playwright run passed 147 checks. A final focused run passed all 24 checkout, hold and receiving checks, including the added AI rejection case. Desktop and phone layouts were checked at 1,160 and 375 pixels. ESLint reported 23 length warnings and no errors. Vite flagged the 613 kB main bundle before gzip. The checks used simulated scanner input, local prompt matching and simulated model responses. The owner's live LAN model, scanner and physical printer remain unverified.

**Next** — Resolve the physical arrival or return of goods expiring in transit, with evidence and an admin decision. Keep those goods off sale throughout. After that, preserve historical reporting when trading-day settings change. Continue using practice data.

# v0.1.42 · Keep missing stock off sale

**16 December 2026 · Development demo.** Start with `pnpm dev` and refresh open tabs. Check the version in **Workspaces**. [CLOSE-002](../10-modules/32-shifts/stock-shortages.md) addresses the second exception in the [practice shift audit](nuark-practice-audit.md#exceptions-that-block-live-use). Use separate cashier and admin accounts with practice data.

**What to try** — Produce 10, deliver and accept 7, then sell 5 for ₹300. Count 3 in the bakery and only 1 of the expected 2 at the outlet. Submitting the count immediately holds the missing unit. The POS shows 1 available at the outlet. Sign-off and the next trading day leave the hold in place. The owner or Executive Chef can use **Night close → Stock shortages** or ask “Show stock shortages”. Review the [desktop example](../05-ux-design/counter/stock-shortage.png) and [partial recovery on a phone](../05-ux-design/counter/stock-recovery-mobile.png).

**Operating choices** — A shortage reduces availability as soon as the cashier submits the count. The earliest reservation keeps priority. A customer whose order cannot be filled keeps the reservation and cannot be charged. Pre-upgrade carts have no recorded sequence, so conflicting older reservations require review. The admin can release just the units found or confirm a loss, with a reason. A confirmed loss lowers the next expected count. Waste still needs separate evidence and approval.

**Recovery** — The first startup checks the latest submitted count for each batch. On a disposable v0.1.41 database the signed count survived the upgrade, the missing loaf stayed off sale and the owner’s decision survived restart and retry. The result was **10 produced = 5 sold + 3 bakery + 1 outlet + 1 missing** with zero waste. A second upgrade trial protected two competing older carts until the missing loaf was found. Both then paid and their retries after restart left exactly two receipts. Review imported differences against later movements.

**Verification** — The build, 1,241 Vitest checks and 141 Playwright tests passed. Focused runs also passed 60 stock and prompt checks and 49 web checks. ESLint reported 24 length warnings and no errors. Vite flagged the 598 kB main bundle before gzip. The browser tests used isolated Chromium sessions, simulated scans and local prompt shortcuts with inference unavailable. The owner’s actual LAN model and physical devices remain untested.

**Next** — Give each stocked product an explicit stock rule and require a barcode before enabling sales. Cover the period before its first plan or receipt, in-transit stock, bought-in products and zero stock. Expiry during transfer and historical reporting after a cutoff change remain open.

# v0.1.41 · Night close after a late sale

**15 December 2026 · Development demo.** Use `pnpm dev` and refresh any open tabs. Check the version in **Workspaces**. [CLOSE-001](../10-modules/32-shifts/late-sales.md) covers the first exception from the [v0.1.40 audit](nuark-practice-audit.md#exceptions-that-block-live-use). The practice build keeps checkout available and requires a correction if another sale arrives.

**What to try** — Submit ₹120, take a second ₹120 and try signing the original count. The server refuses the stale approval. In **Night close** select **Refresh** or ask “Recount night close”. Check the additional receipt, enter new cash and physical counts, submit and obtain the designated second signature. A later sale after approval also requires a recount. **Earlier submissions** shows earlier counts and signatures. A refresh stays on the submitted date across the trading-day cutoff.

**Recovery** — A disposable v0.1.40 database had a ₹120 signed close and ₹240 in sales. After upgrading, correcting and reopening the database, both signed records and exactly two sales remained. The browser trial also dropped the first replies to the recount and signature. Retrying each kept one correction and one signature. No business data was used.

**Verification** — Build, 1,206 Vitest checks and 137 browser tests passed. After the cutoff and mobile refinements, 117 focused Vitest checks and 12 browser tests passed. ESLint reported 25 length warnings and no errors. Vite flagged the 588 kB main bundle before gzip. The prompt runs locally. Physical devices and live model inference were outside this trial.

**Next** — Protect new reservations when a physical count is short, preserve the shortage for admin review and safeguard any prior customer commitment. Other open items include products sold before their first stock record, expiry in transit and changes to trading-day rules across reports. Continue using practice data.

# v0.1.40 · Nu’Ark practice shift and safety checks

**15 December 2026 · Development demo.** Run `pnpm install --frozen-lockfile` and `pnpm dev`. Check **Workspaces** for the version. Use practice data. The [shift and architecture audit](nuark-practice-audit.md) identifies the tested workflows, remaining business requirements, open exceptions and steps to repeat the checks.

**Result** — The [three-account trial](../../tests/practice-day.spec.ts) sets up staff and the product in the app, deducts materials, receives 7 of 10 loaves, sells 5 for ₹300 and closes with 3 in the bakery, 1 at the outlet and 1 approved waste. Lost replies on receiving and checkout do not duplicate stock or money. The signed counts and material balances survive reopening the database. The trial verifies a configurable cutoff separately from midnight expiry.

**Corrections** — [Cart edits](../10-modules/18-pos/counter-prompts.md#pos-012--keep-an-earlier-pick-when-the-cart-changes) preserve the actual batch. [Prompt checks](../07-ai/operation-coverage.md#v0140--prompt-safety-checks) reject recognizable PIN and passcode input before inference, common unsupported reporting periods and conflicting report types.

**Verification** — Build, 1,195 Vitest checks and 136 Playwright tests passed. ESLint reported 27 length warnings and zero errors. Vite flagged the 584 kB main bundle before gzip. Tests used isolated data, offline prompts and simulated model responses. A real LAN model, physical hardware and backup restoration still need on-site verification.

**Next** — Resolve the mismatch between a submitted close and sales made before sign-off. The [exceptions list](nuark-practice-audit.md#exceptions-that-block-live-use) also covers unaccounted stock, items sold before the first plan, expiry in transit and trading-day changes. Continue using the existing business process for real transactions.

# v0.1.39 · Reviewed prompts by workspace

**14 December 2026 · Development demo.** Run `pnpm install --frozen-lockfile` and `pnpm dev`. In the app, check the version under **Workspaces**. The cashier starts on **Point of sale**. With AI enabled, **Ask AI → Browse prompts by workspace** lists [supported examples and confirmation requirements](../07-ai/operation-coverage.md) for the current user. The model server selects the default model. Exact registered shortcuts do not need an inference call.

| Version | What to verify in the same local instance |
| --- | --- |
| v0.1.36 | [Staff](../00-index/staff-accounts.md) manages up to three active accounts, including the admin. |
| v0.1.37 | [Dashboard](../10-modules/34-dashboard/DASH-001.md) keeps physical counts separate from sellable and reserved stock. |
| v0.1.38 | [Materials](../10-modules/08-inventory/production-inputs.md) records usage at production start and tracks stock counts, pending holds and reviewed adjustments. |
| v0.1.39 | [Counter prompts](../10-modules/18-pos/counter-prompts.md), inventory, waste, close and settings reuse the same review screens. A change to stock invalidates a shortage override awaiting confirmation. |

**Verification** — The build, 1,171 Vitest checks and 135 browser tests passed. A second browser pass covered 20 affected paths after the final authorization and module changes. ESLint reported 28 length warnings and no errors. Vite flagged the main bundle at 584 kB before gzip. Inference used simulated or offline endpoints.

**Upgrade trial** — A disposable database created with v0.1.35 was reopened twice on the new code. A receipt, three bakery units, seven outlet units and 500 g of flour persisted. Retrying the original checkout returned the original receipt and left the sales count at one. No business data or credentials were imported into this workspace.

**Next trial** — Back up your data with the app stopped. Run the [three-person practice shift](../../README.md#follow-one-practice-batch-through-the-shift) in separate browser profiles on one instance. Test the configured LAN model, scanner, camera and system printer on site. Verify opening ingredient counts before relying on balances. Set yields and packaging before planning. The demo still needs multi-year performance testing, physical device checks and backup restoration rehearsal before live use.

# v0.1.38 · Production input accounting

[INV-001 and INV-002](../10-modules/08-inventory/production-inputs.md) connect Recipes, Batches, Materials and Dashboard through the same production transaction. Configure recipe yield and per-unit packaging before planning. Batches already started keep their existing history. The chef can reduce a run or document an exception. Counts and disposal reports require an administrator decision. Signed movements and pending holds explain the difference between available and physical stock.

# v0.1.37 · Live dashboard

Workspaces → Dashboard brings together production, dispatched stock, outlet availability, reservations, requests, expiry and waste. “Show stock in transit” opens the same filtered view. Sales totals are restricted by role. The screen updates on other terminals’ writes and flags stale data. [DASH-001](../10-modules/34-dashboard/DASH-001.md) covers scope and verification.

# v0.1.36 · Staff and permissions

**14 December 2026 · Practice build.** Start with `pnpm dev`, then **Workspaces → Staff** to create the owner, chef and cashier. The [staff brief](../10-modules/31-staff/access.md) records the input paths, permissions and repeat checks. Existing staff files are [imported once](../00-index/staff-accounts.md). The admin controls subsequent account changes in this instance. Keep the administrator password safe. The counter remains the cashier's starting screen.

The account tests cover bootstrap, role changes, disabling access, password reset, duplicate and stale submissions, signers and restricted reads. Staff prompts are local and only prepare forms. The next module is live visibility across production and sales.

# v0.1.35 · Batch prompts at the counter and in the bakery

**13 December 2026 · Practice build.** [Run the counter](../../README.md#find-a-workflow), then open **Workspaces** to check the version and role. The [counter walkthrough](../../README.md#follow-one-practice-batch-through-the-shift) covers the complete practice shift.

- **ASK-003** adds “Dispatch 7 units from batch 1” to the supported [batch requests](../07-ai/ask-aurvenik.md#ask-003--review-an-existing-batch-by-number). An enabled assistant recognises these exact requests locally and opens the same editable forms as **Batches**. A prompt cannot approve a movement. The original permissions and retry IDs apply.
- **Evidence** includes a [browser trial](../../tests/batch-action.spec.ts) with a chef correcting 7 to 6 before dispatch and a cashier accepting 6. The database retains 10 in the bakery before dispatch and zero available at the outlet before receipt. After receipt it has 4 in the bakery and 6 at the outlet. The cashier can request stock and cannot dispatch it.
- **Checks** passed for the build, 189 assistant tests, 3 stock tests and the final 20 browser checks for navigation and batches. The full browser run initially had 117 passes and a test setup error that tried to plan production as a cashier. The corrected test prepares the batch first. The [expiry test](../../server/store/stock.test.ts) checks a fresh scan and a previously reserved checkout at midnight IST, including physical counts after expiry.
- **Limits** remain as in v0.1.34. These are specific supported phrases. Testing the owner's LAN model with other wording and checking physical equipment are separate trials. The next operational check is a practice shift on the actual counter with separate accounts.

# v0.1.34 · Counter and workspace navigation

**13 December 2026 · Practice build.** [Run locally and follow the shift](../../README.md#find-a-workflow) with `pnpm dev`. The cashier starts on the [counter](../05-ux-design/counter/checkout.png). **Workspaces** lists pages for the current role. Return via **Point of sale** with the cart, order type, search and category intact.

- **UX-034** covers navigation and visibility. Opening or dismissing the menu leaves records unchanged. Production controls appear before the printable plan. Completed batches show actual quantities, availability, **Transfers**, **Requests** and **Waste**. Night close explains the [account requirements](../00-index/staff-accounts.md) when submission is unavailable.
- **Verification** covers desktop and mobile navigation, keyboard dismissal, the sales and print regression suite, and a [three-account shift](../../tests/counter-shift.spec.ts) with the application server and an isolated database. A chef makes 10, the outlet accepts 7 and sells 5 for ₹300, the owner approves 1 damaged unit and the cashier counts 3 in the bakery and 1 at the outlet. A short count is flagged and a separate account signs. Repeat with `pnpm build` and `pnpm exec playwright test navigation.spec.ts counter-shift.spec.ts`.
- **Limits** include untracked products without a batch plan, cumulative material receipts, local demo permissions and a preview-only close without staff accounts. Scans use keyboard input and the photo uses a test file. The physical scanner, printer, camera and owner's AI endpoint still need a device trial. Next, check the prompt path for dispatch against the same transfer form.

# v0.1.21 · Receipt and invoice credit

**13 December 2026 · Development demo** — [Launch](../../README.md) with `pnpm dev`. Open **Settings → Branding**, select **Use Nu'Ark preset** and choose **Receipt**. The [preview](../05-ux-design/counter/receipt-credit.png) places “Aurvenik by Auregrain” below the payment status and any merchant message. A custom business name remains at the top.

| Check | Observed result |
| --- | --- |
| Automated | Lint, strict TypeScript, Vite and 25 focused Chromium tests passed. The tests covered both previews, checkout, AI lookup, legacy reprints, contact details, custom footers and multi-page invoices. |
| Isolated counter | A ₹300 sale produced a single 80 mm receipt PDF and a single A4 invoice PDF. Both ended with the same 7 pt credit, shown exactly once. The stored business name and order count were unchanged. |
| Upgrade | An isolated v0.1.3 database was opened with the v0.1.20 store. Settings and a ₹180 receipt survived repricing. A second sale, restarts and retries preserved exactly ₹370 across two receipts. |
| Pending trials | A physical scanner, printer, the owner's LAN model and [practice shift checks](../00-index/working-agreement.md) remain unverified here. |

## Working releases

| Version | Git revision | Try it |
| --- | --- | --- |
| 0.1.4 | `57fac03` | Review an order by prompt, then correct it by tapping. |
| 0.1.5 | `b386f35`, `8550da7` | Manage menu items and recheck prices before payment. |
| 0.1.6 | `20965e3`, `46b34a9` | Compare product sales. Try an incomplete or conflicting order request. |
| 0.1.7 | `a44afd4` | Reopen a receipt and print through the system dialog. |
| 0.1.8 | `68089cb` | Hold and resume an unpaid order by name. |
| 0.1.9 | `4e2f189` | Review ingredient suggestions and versioned weight changes. |
| 0.1.10 | `acd0d35` | Test the default model using eight isolated sample requests. |
| 0.1.11 | `ab44b0f` | Assign a barcode and scan it in the counter search. |
| 0.1.12 | `b86a35e` | Ask for a change from any page and review it in the relevant module. |
| 0.1.13 | `d4f7b64` | Plan 10 packets with a dated snapshot of the approved recipe. |
| 0.1.14 | `eba6ca1` | Open an internal plan by barcode and print it. Code 39 decoding passed on 80 mm and A4 PDFs at 203 and 300 dpi. |
| 0.1.15 | `83c5387` | Retry a hold with the original request after losing the reply or reloading the tab. |
| 0.1.16 | `b0280cc` | Reserve a resumed order for one payment window at a time. |
| 0.1.17 | `9af5030` | Open and print the original saved kitchen ticket for an unpaid hold. |
| 0.1.18 | `8cc726b` | Test twelve default-model workflows using isolated examples. |
| 0.1.19 | `fa6e8c2` | Edit an AI example on mobile or desktop and follow the illustrated counter walkthrough. |
| 0.1.20 | `e6f8636` | Preview the Nu’Ark preset and print saved A4 invoices. |

Next, check the approved logo sizes on the intended A4 and thermal printers and compare a prompt with Sales using the owner's LAN model. Keep one trusted operator on isolated data. Follow the [rollout checks](../00-index/working-agreement.md) before advancing to v0.2.
