# ARK at the counter · First integration plan

**2 January 2027 · P10 · Step 1 · Documentation only.** Follow [Decision 017](../17-decisions/017-ark-counter.md#current-authorization), the shared [ownership rules](ark-continuity.md#ownership), [exchange contract](ark-sync-v1.md#exchange-contract) and [joint acceptance checklist](ark-launch.md#joint-acceptance-checklist). The entry gate and stage plan below supersede the original order of work. Check [current status](../18-progress/current-status.md) for evidence. **OB-03E remains on hold.**

**[OB-03D](../15-roadmap/ordering-and-billing.md#ob-03d--settle-the-reviewed-bill) today.** Only isolated fictional evidence can authorize practice settlement. The connected [device reader](../../server/arkLookup.ts) uses a signed, read-only `POST /api/membership/counter/lookup`. The [lookup result](../../server/ports/members.ts) always has `checkout: false`. Display the profile rate as information only. Keep service details private and marketing consents out of the exchange. Neither lookup nor the empty ARK-01 pull supplies allowance, terms acceptance or reward authority.

## ARK-ID · Membership identity

**1 January 2027 · P10 · Historical naming brief.** The Owner requested **ARK by Nu’Ark** with **Artisan Rewards & Kinship** throughout the counter project, including documentation, paths and tests. See [Decision 017](../17-decisions/017-ark-counter.md#current-authorization). Retain original checkpoint numbers, evidence references and the runnable v0.1.113 baseline.

**Review before implementation.** Aurvenik `fe404d4` proved [OB-03C](../15-roadmap/ordering-and-billing.md#v01113-practice-review) in local practice. The [website revision](https://github.com/parmarkm/nuark/commit/fa787c685c09d30475fe55dcd2926ece043a8475) and POS had identical copies of all four joint documents. Only the website renders the card. Both [manual and AI checks](../../tests/counter-member.spec.ts) already name the action **Member**. The only former programme token outside documentation was the temporary directory prefix in the [restart fixture](../../tests/counter-member.test.ts). This brief covers project naming only. The independent Aurvenik and Auregrain names stay intact.

**Contract and access.** Membership keeps the [counter verification service](../../server/ports/members.ts). With a mapped outlet and permitted Owner, Café or Barista session, add an item and select **Member** or ask “Find a member for this order.” Both paths open private entry. With permission use fictional `NUARK-A7K92P`. Expect the same masked family result ending in **92P**. Human verification remains mandatory. Review the discount by screen or “Show this order’s member discount.” Preserve role denial, masked audit, retry, cancellation and restart handling. No AI receives a scan, identifier or additional authority.

**Scope and exclusions.** Change the programme name, corresponding document paths and links, and that test directory prefix. Repeating the rename should yield no further changes. Do not change release version, runtime UI, action catalogue, public module interfaces, payment paths, identity format or data. The website’s ARK-R02/1 marker is outside the local verification interface. Keep [unresolved compatibility work](ark-launch.md#ark-by-nuark--identity-update--1-january-2027) pending. No POS deployment or integration.

| ID | Acceptance |
| --- | --- |
| ARK-ID-01 | Scan tracked paths and text for the retired programme token. Retain only unrelated names. Check document links, anchors and all four mirrored files. |
| ARK-ID-02 | Verify unchanged manual and prompt operations, redacted practice lookup by QR, barcode and ID, repeats, restart, unavailable source and ordinary sale. Use `pnpm check:drift` with the brief as base, lint, build and the [counter test commands](../15-roadmap/ordering-and-billing.md#v01113-practice-review). |

**Stop.** Record results in [current status](../18-progress/current-status.md). Leave OB-03D, hosted credentials, website activation, device trials, LAN model and actual bills to their respective approvals.

## Entry gate

**Next, private comparison on the Owner’s Mac.** Use the separate connected practice counter with an empty order. With a consenting adult, an authorized operator opens **Member** or asks “Find a member for this order.” Use the private form for the actual card and human comparison. Check the masked match and profile-only restriction, then clear the check. Stop before adding items, charging, saving a customer, rewarding or syncing. Record only the redacted outcome and software revisions. Never share card details, scans or responses with a model.

**OB-03E remains on hold even after a successful comparison.** The [31 December sequence](../17-decisions/017-ark-counter.md) placed all OB-03 work before connection. The current sequence allows ARK-01–04 readiness first under separate Owner approval. Only explicit release of OB-03E permits that work on rewards. ARK-05–07 follow later. WEB-01 and the [private empty pull](ark-sync-v1.md#ark-01--empty-pull-for-owner-review) with a simulated device remain isolated evidence.

**[OB-03 billing checks](../15-roadmap/ordering-and-billing.md#billing-and-membership-at-the-counter).** Bind one generic discount decision to one order revision. Billing calculates eligible amount, tax, rounding and net tender. Reprice after an edit and invalidate an earlier payment attempt. Retain one [receipt](../15-roadmap/ordering-and-billing.md#member-receipt), stock movement and balanced posting on retry, reprint or lost reply. Verify rejected stacking, reviewed exceptions, refunds, drawer and clearing against Books and Night Close. Verify an anonymous sale with the integration disabled. Record outcomes against their original IDs.

## Continuity at the café

**Today.** A website, network or model outage leaves manual walk-in checkout available. An unavailable lookup cannot fall back to practice data or authorize a benefit.

**Future [continuity checks](ark-continuity.md).** Use only locally confirmed, still-valid identity, family, policy and allowance evidence. Hold disputed or stale benefits for review. Persist approved effects once, resume delivery automatically on reconnect and keep pending work visible. Development bills cannot earn real points. Never ring up a second sale to award points.

At the original review revision `ab19526`, [customer lookup](../../server/ports/customers.ts), [ordinary checkout and closing](../../server/ports/counter.ts) and [signed Night Close](../../server/store/closing.ts) exist. They provide no ARK membership ledger, device sync or website comparison. The [practice shift](../../tests/practice-day.spec.ts) remains a regression check. No connected ARK acceptance case has passed.

## Owners and handoffs

- Nu’Ark owns registration, OTP verification, membership consent, status, person references, card IDs, issue, replacement and confirmed family links. Aurvenik Membership consumes scoped revisions and invalidates retired cards. Never issue or replace cards at the counter or merge profiles on a match. [Customers](../../server/ports/customers.ts) retains separate [P07 permissions](../10-modules/26-customers/privacy.md) for local customer records and visit links.
- Aurvenik owns commercial policy, eligibility, allowance, discounts, billing, payment, refunds and rewards. Membership owns the allowance and pending request journal. Discounts quotes from approved evidence. Rewards maps the confirmed primary `personRef` to one local wallet and owns the Crumbs ledger and balances. Nu’Ark displays confirmed commercial results. Prevent a concurrent website write for the same integrated account.
- The sync adapter owns transport, acknowledgements and retry only. Route each change through its owner’s public operation. Keep the [member checks and discount review](../../server/ports/members.ts) replaceable behind their existing contracts. Prove unchanged consumers with fixtures on both sides. Version incompatible changes and retain a compatible adapter during migration.
- The order workflow binds one member and quote to one basket. Billing consumes a generic discount through its public contract. Tender confirms payment. Only Books posts journals. Rewards consumes the committed sale or correction via a durable local event. Persist the event with the sale. A failed delivery leaves visible pending work and never repeats checkout.
- Keep the [joint release plan](ark-launch.md) identical to the website copy at `horizons/ark-launch.md`. No cross-repository imports or shared database. Keep the [wire agreement](ark-sync-v1.md) identical to the website copy at `horizons/ark-sync-v1.md`. Review compatibility and contract examples on each side before changing a version. Keep [continuity requirements](ark-continuity.md) identical to the website copy at `horizons/ark-continuity.md`. Walk-in checkout stays available throughout.

## Sequential acceptance plan

Specify and test each outcome separately. Each brief names allowed files, typed contract, permission, errors, confirmation, test command and stop. Proposed local names below do not add wire operations. Preserve existing public operations. Use the [stage-to-case mapping](ark-continuity.md#what-each-stage-must-prove) for V1-01 through V1-10. Connected results remain pending.

| ID and prerequisite | Screen and equivalent prompt | Shared operation and observable stop |
| --- | --- | --- |
| ARK-01 after private comparison and separate approval | Administration → Integration → Nu’Ark → Status · “Show membership sync health” | `readSyncStatus` distinguishes never connected, last successful contact and current availability. Unknown pending counts remain unknown. Prove one authenticated empty pull from the laptop. Deny an invalid device, wrong outlet, stale signature or replay without business effects. No member data or resync control yet. |
| ARK-02 after 01 | Membership → Pending requests · “Review pending registrations” | `reviewEnrollment` shows pending, confirmed or conflicting deliveries. Resolve the original Nu’Ark ID and verified mobile through protected exact-match tags to one authorized local projection. Prove automatic recovery and the separate Owner action below. |
| ARK-03 after 02 | Family → Review changes · “Review this family change” | `reviewFamilyChange` compares confirmed Nu’Ark family revisions. Nu’Ark verifies invitations, acceptance and release. Keep pending edits out of eligibility. Invalidate affected quotes on confirmation. |
| ARK-04 after 03 | Order → Member → Review discount · “Show this order’s member discount” | Use `reviewCounterMember` and `reviewMemberDiscount` with independent, confirmed local evidence. Reject inactive membership, stale approval, a second card and a second discount. Prove offline validity and a fresh quote on edit. Stop before rewards. |
| ARK-05 after 04 and separately approved, verified OB-03E | Charge → Confirm payment → Rewards · “Show rewards for this receipt” | `applyPaidSale` credits the original primary wallet once from the paid bill, even offline. `readRewardStatus` distinguishes the local credit from web delivery. Reconnect and compare receipt, exact units and balance. An unpaid bill earns zero. |
| ARK-06 after 05 | Corrections → Review linked reward · “Review the reward reversal for this bill” | `applySaleCorrection` consumes each authorized partial or full reversal once, even after family release. Complete the Night Close comparison below. Stop at the reconciled bill and reversal for Owner review. |
| ARK-07 after separate approval | Administration → Integration → Nu’Ark → Recovery · “Prepare a resync for this member” | Verify controlled retry, comparison and audit through the recovery operations below. Prove that no recovery path can create a second card, repeat checkout, double-credit a wallet or change the signed close. Stop for review before live ARK or OB-04. |

## Counter acceptance details

**ARK-02 and ARK-03 · Confirmation.** Nu’Ark can issue the card and confirm family changes while the laptop is off. Show delivery to Aurvenik as pending. Preserve the original verification instant and apply each confirmed revision once after restart. A replay or conflict cannot merge two identities. Measure registration, addition and release against the shared [connection targets](ark-continuity.md#connection-targets-and-exceptions). Record slow and failed deliveries separately.

**ARK-02 and ARK-04 · Digital cards.** Preserve the full `NUARK-` ID with its 6–8 uppercase alphanumeric or legacy 16-character uppercase hexadecimal suffix. QR, Code 128 and typed ID resolve the same card. A verified mobile is an alternative private lookup. A scan conveys identity only. Test offline presentation against confirmed local records. Defer Apple Wallet, Google Wallet and physical cards.

**ARK-04 · Eligibility.** The [lifetime R02 rules](ark-continuity.md#r02-calculation-shared-by-the-examples) supersede the historical six-month opening code. Retain [OB-03C](../15-roadmap/ordering-and-billing.md#ob-03c--review-a-member-discount) as the local quote baseline. Recheck the local individual and family revisions, applicable terms, policy, allowance, IST month and basket at review and payment. Test a month boundary during an outage. If evidence is insufficient, explain why and offer ordinary checkout. A screenshot or website profile rate cannot establish a discount.

**ARK-05 · Delayed publication.** Disconnect before charging the shared V1-03 basket. Keep one paid receipt, one discount, one primary-wallet credit and a durable pending website update. With no bonus and zero opening balance, ₹870 eligible net gives 870,000,000 units of 1/50,000,000 Crumb. Display 17.40 Crumbs. No separate rupee carry applies. Interrupt delivery, restart and retry. The eventual web balance must match the original local result. Separately measure a connected paid sale against the five-second website update target. Report pending and failed work to the Owner. Reconnect automatically with bounded retries and preserve unresolved conflicts for review.

**ARK-06 · Membership reconciliation at Night Close.** The Closing owner attaches the result of `compareMembershipClose` to the outlet and trading day using the saved cutoff and acknowledged positions on both sides. **Night Close → Membership** and “Show yesterday’s membership discrepancies” call `readMembershipClose` within the same role and outlet scope.

- Compare active and new members, family links, benefit revisions, bill discounts, exact Crumb units earned and reversed, and balances. List missing or duplicate references, pending, rejected and failed deliveries. A matching total cannot hide different bills. For each discrepancy show masked member, bill or event reference, expected and actual results, reason, age and follow-up.
- If either side cannot be compared, display **Membership reconciliation pending** with last successful contact. Allow the normal financial close under existing validation and signature rules. Rerun automatically after reconnect against the original cutoff. Append a dated result linked to the signed close. Never replace the signed record or report a false zero.
- Test a lost update, two offsetting differences and a late event across the cutoff. Match the original bill and reversal to their original wallet. Preserve genuine discrepancies until resolved by the owning module. Complete this review before seeking ARK-07 approval.

## Owner recovery controls

Restrict **Administration → Integration → Nu’Ark** to the [Owner role](../../modules/staff/index.ts) for the relevant outlet. Provide the same access through authorized local prompts. Deliver each independently testable action under its own brief within the stated stage.

| Stage and screen | Prompt example | Expected result |
| --- | --- | --- |
| ARK-02 · Pending requests and events | “Which memberships have not synchronised?” | `readSyncStatus` shows last contact, queue age and scoped pending or failed work in each direction. Distinguish locally known records from unavailable remote counts. |
| ARK-02 · Sync now | “Prepare a Nu’Ark sync” | `reviewSync` shows outstanding work. Explicit Owner confirmation calls `runSync` through the automatic delivery queue. If offline, preserve pending work and report the outage. |
| ARK-07 · Retry failures | “Retry failed membership transactions” | Review selected failed references, exclude unresolved conflicts and confirm eligible retries only. |
| ARK-07 · Resync member | “Prepare a resync for this member” | Resolve one authorized member on screen. Compare confirmed revisions and request missing updates or a refreshed snapshot. Never submit a new enrolment. |
| ARK-07 · Full comparison | “Compare all memberships with Nu’Ark” | Compare the full authorized scope at a common cutoff. Present discrepancies for review. Correct only through a separate authorized owner operation. |
| ARK-07 · History | “Show membership sync history” | `readSyncHistory` returns redacted scope, operator or automatic trigger, time, references, counts, outcomes and unresolved items. |

All manual recovery runs share `reviewSync` and `runSync`. Show consequences before confirmation and record every run from the first release of Sync now. Reject a stale review, wrong outlet or revoked Owner session. Reuse the operation ID on retry, serialize competing runs for the same work and preserve each original business reference. Test cancellation, concurrent automatic delivery, lost reply, restart and a distinct second run. No forced overwrite, skipped queue gap, balance edit or repeat sale is allowed.

Pair each screen with an authorized local prompt in the [action catalogue](../../shared/actions/index.ts). Both call the same typed operation. Recheck staff role, outlet, session and record versions on every request and confirmation. Use identical validation, approval, audit and saved results when switching methods. Keep private inputs, consent, OTPs, comparison, payment confirmation and final approvals with the person. Never send private data or secrets to a model. Background work exposes status and recovery through both paths. Test refusal, stale approval, cancellation, manual use with AI offline and unchanged callers for each brief.

## Demonstration and limits

Use the shared fictional examples in [ARK sync v1](ark-sync-v1.md). Record both Git revisions, test environment, redacted request, quote, sale and event references, before/after balances, receipt totals and replay results. Run the [release checklist](../13-testing/release-checklist.md), `pnpm build`, `pnpm check:drift`, focused tests, the ₹180 and ₹360 regression and the website contract checks. Distinguish expected delivery delay from a confirmed conflict. Pause affected postings on a conflict, preserve events, reconcile and resume from confirmed results. Do not certify the joint demonstration while a required comparison remains pending.

Redemption stays disabled pending a separate primary-member OTP, reservation, commit, cancellation and expiry brief. Hold partial reward adjustments for review until rounding, spent points and recovery are specified. Do not enable affected live transactions. Production cutover, customer-data migration, additional channels and marketplace development require a later decision.
