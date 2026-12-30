# AUR at the counter · First integration plan

30 December 2026 · P10 · Planned only · [Decision 017](../17-decisions/017-aur-counter.md) · [Active task](../18-progress/current-status.md) · [Shared contract](aur-sync-v1.md)

## Entry gate

Implementation is paused. See the [parallel work and release checkpoints](aur-launch.md). WEB-01 passed in isolation. The Nu’Ark AUR-01 brief proposes a [private empty pull](aur-sync-v1.md#aur-01--empty-pull-for-owner-review) using a simulated device. It awaits Owner review alongside [OB-02B](../16-tasks/foundation/OB-02B.md). A website fixture cannot close the joint row. The following gate applies to the local integration and connected acceptance.

Finish [OB-02 and OB-03](../16-tasks/foundation/P10.md) first. The [checkout implementation](../../server/store/checkout.ts) prices menu lines and checks tender against the total. The [baseline audit](../18-progress/ob01-ordering-billing-audit.md) found no ordinary POS discount input. A discount on a separate fiscal document does not demonstrate discounted counter checkout.

OB-03 must prove a generic discount decision bound to one order revision. Billing calculates the eligible amount, tax, rounding and net tender from that decision. Reprice after an edit and invalidate an earlier payment attempt. Retain one receipt, stock movement and balanced posting on retry, reprint or lost reply. Verify rejected stacking, reviewed exceptions, refunds, drawer and clearing against Books and Night close. Verify an anonymous sale with the integration disabled. Record evidence against OB-03 before opening the local AUR-01 brief.

## Owners and handoffs

- [Customers](../../server/ports/customers.ts) owns permission and identity links. Apply [P07 privacy](../10-modules/26-customers/privacy.md) before lookup, save and visit linking. An exact match never silently merges profiles. Membership owns active IDs, verified family links and the primary wallet reference. Discounts owns the entitlement and rate. Rewards owns the Crumbs ledger.
- The sync adapter owns transport, delivery receipts and retry. It calls public operations only. The website owns authentication, consent capture and pending requests. It displays authorized confirmed views. It cannot issue a second card, change a rate or independently post points in integrated mode.
- The order workflow binds one member and quote to one basket. Billing consumes a generic discount through its public contract. Tender confirms payment. Only Books posts journals. Rewards consumes the committed sale or correction via a durable local event. Persist the event with the sale. A failed delivery leaves visible pending work and never repeats checkout.
- Keep the [joint release plan](aur-launch.md) identical to the website copy at `horizons/aur-launch.md`. No cross-repository imports or shared database. Keep the [wire agreement](aur-sync-v1.md) identical to the website copy at `horizons/aur-sync-v1.md`. Review compatibility and contract examples on each side before changing a version. A connector outage cannot block walk-in checkout.

## Sequential acceptance plan

Each row is an outcome to specify and test separately. Before coding, write its brief with allowed files, typed contract, permission, errors, confirmation, test command and stop. Operation names below are proposals. All results are pending.

| ID and prerequisite | Screen and equivalent prompt | Shared operation and observable stop |
| --- | --- | --- |
| AUR-01 after OB-03 | Owner → Sync status · “Show membership sync health” | `readSyncStatus` shows last contact and pending count. An empty authenticated pull works from the laptop. Invalid device, wrong outlet, stale signature or replay fails without a write. |
| AUR-02 after 01 | Membership → Pending requests · “Review pending registrations” | `reviewEnrollment` calls Membership for a verified request. Offline submission stays pending. Reconnect and replay issue one stable card or a reviewable conflict. ID and verified mobile resolve the same account. |
| AUR-03 after 02 | Family → Review changes · “Review this family change” | `reviewFamilyChange` validates the primary member’s request and each phone proof. Confirmed addition or release revises the shared benefit and refreshes the website. Another member cannot release themselves. |
| AUR-04 after 03 | Order → Member → Review discount · “Show this order’s member discount” | `quoteBenefit` accepts a permitted exact lookup or individual card scan. Return masked identity, policy and family revisions, rate, expiry and quote ID. Reject inactive or stale quotes, a second card and a second discount. |
| AUR-05 after 04 | Charge → Confirm payment → Rewards · “Show rewards for this receipt” | Normal checkout consumes the approved quote. `applyPaidSale` credits the original primary wallet once. `readRewardStatus` shows the same receipt and resulting balance as the confirmed web view. An unpaid bill earns zero. |
| AUR-06 after 05 | Corrections → Review linked reward · “Review the reward reversal for this bill” | `applySaleCorrection` consumes an authorized full reversal once, even after family release. Reconcile originals, reversals, pending events and exceptions. Stop for Owner review. |

No new feature ships without equivalent authorized AI and screen access. Use the same validation, approval and saved result when switching methods. Keep private inputs, OTPs, payment confirmation and final approvals with the person. Never send personal data or secrets to a model. Background work exposes its status and recovery through both paths. Test refusal, stale approval, cancellation, manual use with AI offline and unchanged callers for each brief.

## Demonstration and limits

Use the shared fictional examples in [AUR sync v1](aur-sync-v1.md). Record both Git revisions, test environment, redacted request, quote, sale and event references, before/after balances, receipt totals and replay results. Run the [release checklist](../13-testing/release-checklist.md), `pnpm build`, `pnpm check:drift`, focused tests, the ₹180 and ₹360 regression and the website contract checks. Stop if billing, ledger and website disagree. Pause affected postings, preserve events, reconcile and resume from confirmed results.

Redemption stays disabled pending a separate primary-member OTP, reservation, commit, cancellation and expiry brief. Hold partial reward adjustments for review until rounding, spent points and recovery are specified. Do not enable affected live transactions. Production cutover, customer-data migration, additional channels and marketplace development require a later decision.
