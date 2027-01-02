# ARK at the counter · First integration plan

**2 January 2027 · [OB-03D](../15-roadmap/ordering-and-billing.md#ob-03d--settle-the-reviewed-bill).** Nu’Ark issues ARK identifiers and confirms active adult status, family linkage and R02 profile rate. A versioned read-only device adapter is the only connected reader. It must validate scope, authenticity, freshness and replay and must never expose marketing consents. Keep staff verification and service details private. Website profiles have no confirmed POS activity, spending allowance or checkout terms acceptance. Display their profile rate separately and prohibit charging them. Only isolated practice evidence can authorize practice settlement. The old opening window and future sync proposals do not define this exchange.

30 December 2026 · P10 · Planned only · [Decision 017](../17-decisions/017-ark-counter.md) · [Active task](../18-progress/current-status.md) · [Shared contract](ark-sync-v1.md)

## ARK-ID · Membership identity

**1 January 2027 · P10 · One outcome.** The Owner requested **ARK by Nu’Ark** with **Artisan Rewards & Kinship** throughout the counter project, including documentation, paths and tests. See [Decision 017](../17-decisions/017-ark-counter.md#current-authorization). Retain original checkpoint numbers, evidence references and the runnable v0.1.113 baseline. Earlier sections below are historical.

**Review before implementation.** Aurvenik `fe404d4` proved [OB-03C](../15-roadmap/ordering-and-billing.md#v01113-practice-review) in local practice. The [website revision](https://github.com/parmarkm/nuark/commit/fa787c685c09d30475fe55dcd2926ece043a8475) and POS had identical copies of all four joint documents. Only the website renders the card. Both [manual and AI checks](../../tests/counter-member.spec.ts) already name the action **Member**. The only former programme token outside documentation was the temporary directory prefix in the [restart fixture](../../tests/counter-member.test.ts). This brief covers project naming only. The independent Aurvenik and Auregrain names stay intact.

**Contract and access.** Membership keeps the [counter verification service](../../server/ports/members.ts). With a mapped outlet and permitted Owner, Café or Barista session, add an item and select **Member** or ask “Find a member for this order.” Both paths open private entry. With permission use fictional `NUARK-A7K92P`. Expect the same masked family result ending in **92P**. Human verification remains mandatory. Review the discount by screen or “Show this order’s member discount.” Preserve role denial, masked audit, retry, cancellation and restart handling. No AI receives a scan, identifier or additional authority.

**Scope and exclusions.** Change the programme name, corresponding document paths and links, and that test directory prefix. Repeating the rename should yield no further changes. Do not change release version, runtime UI, action catalogue, public module interfaces, payment paths, identity format or data. The website’s ARK-R02/1 marker is outside the local verification interface. Keep [unresolved compatibility work](ark-launch.md#ark-by-nuark--identity-update--1-january-2027) pending. No POS deployment or integration.

| ID | Acceptance |
| --- | --- |
| ARK-ID-01 | Scan tracked paths and text for the retired programme token. Retain only unrelated names. Check document links, anchors and all four mirrored files. |
| ARK-ID-02 | Verify unchanged manual and prompt operations, redacted practice lookup by QR, barcode and ID, repeats, restart, unavailable source and ordinary sale. Use `pnpm check:drift` with the brief as base, lint, build and the [counter test commands](../15-roadmap/ordering-and-billing.md#v01113-practice-review). |

**Stop.** Record results in [current status](../18-progress/current-status.md). Leave OB-03D, hosted credentials, website activation, device trials, LAN model and actual bills to their respective approvals.

## Entry gate

**31 December · Aurvenik only.** The [OB-03 counter plan](../15-roadmap/ordering-and-billing.md#billing-and-membership-at-the-counter) now includes local identification, discounts, [member receipts](../15-roadmap/ordering-and-billing.md#member-receipt), earnings and corrections before any connection. Use fictional confirmed members behind the same Membership, Discounts and Rewards operations required for ARK-04–06. No second ledger or website dependency. Implementation awaits approval.

**Connected acceptance stays separate.** See the [joint checkpoints](ark-launch.md). WEB-01 passed in isolation. The Nu’Ark ARK-01 isolated build implements a [private empty pull](ark-sync-v1.md#ark-01--empty-pull-for-owner-review) using a simulated device. The Owner authorized that website work alongside [OB-02B](../16-tasks/foundation/OB-02B.md). Neither isolated result completes a connected case. Revisit open OB-02 work and obtain a separate decision after OB-03 before connecting.

OB-03 must prove a generic discount decision bound to one order revision. Billing calculates the eligible amount, tax, rounding and net tender from that decision. Reprice after an edit and invalidate an earlier payment attempt. Retain one receipt, stock movement and balanced posting on retry, reprint or lost reply. Verify rejected stacking, reviewed exceptions, refunds, drawer and clearing against Books and Night close. Verify an anonymous sale with the integration disabled. Record evidence against OB-03 before opening the local ARK-01 brief.

## Continuity at the café

The Owner requested [consistent service during outages](ark-continuity.md) on 30 December. Keep an authorized member’s discount and earning available when the site or café internet fails. Synchronize confirmed changes automatically when service returns. One local installation owns these decisions for this rehearsal. Aurvenik is the sole planned billing authority. Development bills are fictional and cannot earn real points. Never ring up a second sale to award points.

At the original review revision `ab19526`, [customer lookup](../../server/ports/customers.ts), [ordinary checkout and closing](../../server/ports/counter.ts) and [signed Night Close](../../server/store/closing.ts) exist. They provide no ARK membership ledger, device sync or website comparison. The [practice shift](../../tests/practice-day.spec.ts) remains a regression check. No connected ARK acceptance case has passed.

## Owners and handoffs

- [Customers](../../server/ports/customers.ts) owns permission and identity links. Apply [P07 privacy](../10-modules/26-customers/privacy.md) before lookup, save and visit linking. An exact match never silently merges profiles. Membership owns active IDs, verified family links and the primary wallet reference. Discounts owns the entitlement and rate. Rewards owns the Crumbs ledger.
- The sync adapter owns transport, delivery receipts and retry. It calls public operations only. The website owns authentication, consent capture and pending requests. It displays authorized confirmed views. It cannot issue a second card, change a rate or independently post points in integrated mode.
- The order workflow binds one member and quote to one basket. Billing consumes a generic discount through its public contract. Tender confirms payment. Only Books posts journals. Rewards consumes the committed sale or correction via a durable local event. Persist the event with the sale. A failed delivery leaves visible pending work and never repeats checkout.
- Keep the [joint release plan](ark-launch.md) identical to the website copy at `horizons/ark-launch.md`. No cross-repository imports or shared database. Keep the [wire agreement](ark-sync-v1.md) identical to the website copy at `horizons/ark-sync-v1.md`. Review compatibility and contract examples on each side before changing a version. Keep [continuity requirements](ark-continuity.md) identical to the website copy at `horizons/ark-continuity.md`. Walk-in checkout stays available throughout.

## Sequential acceptance plan

Each row is an outcome to specify and test separately. Before coding, write its brief with allowed files, typed contract, permission, errors, confirmation, test command and stop. Operation names below are proposals. Use the [stage-to-case mapping](ark-continuity.md#what-each-stage-must-prove) for V1-01 through V1-10. All results are pending.

| ID and prerequisite | Screen and equivalent prompt | Shared operation and observable stop |
| --- | --- | --- |
| ARK-01 after OB-03 | Administration → Integration → Nu’Ark → Status · “Show membership sync health” | `readSyncStatus` distinguishes never connected, last successful contact and current availability. Unknown pending counts remain unknown. Prove one authenticated empty pull from the laptop. Deny an invalid device, wrong outlet, stale signature or replay without business effects. No member data or resync control yet. |
| ARK-02 after 01 | Membership → Pending requests · “Review pending registrations” | `reviewEnrollment` shows pending, confirmed or conflicting submissions. Membership issues one stable digital card per confirmed person. Exact ID and verified mobile resolve the same account. Prove automatic recovery and the separate Owner action below. |
| ARK-03 after 02 | Family → Review changes · “Review this family change” | `reviewFamilyChange` verifies each phone proof, invitation and acceptance. Only the primary member initiates an ordinary release. A pending edit cannot alter the rate. Confirmed changes revise the shared benefit and refresh web and counter views. |
| ARK-04 after 03 | Order → Member → Review discount · “Show this order’s member discount” | `quoteBenefit` resolves an exact lookup, QR or barcode locally. Return masked identity, policy and family revisions, rate, expiry and quote ID. Reject inactive membership, stale approval, a second card and a second discount. Prove offline expiry and a fresh quote on edit. |
| ARK-05 after 04 | Charge → Confirm payment → Rewards · “Show rewards for this receipt” | `applyPaidSale` credits the original primary wallet once from the paid bill, even offline. `readRewardStatus` distinguishes the local credit from web delivery. Reconnect and compare receipt, balance and carry. An unpaid bill earns zero. |
| ARK-06 after 05 | Corrections → Review linked reward · “Review the reward reversal for this bill” | `applySaleCorrection` consumes an authorized full reversal once, even after family release. Complete the Night Close comparison below. Stop at the reconciled bill and reversal for Owner review. |
| ARK-07 after separate approval | Administration → Integration → Nu’Ark → Recovery · “Prepare a resync for this member” | Verify controlled retry, comparison and audit through the recovery operations below. Prove that no recovery path can create a second card, repeat checkout, double-credit a wallet or change the signed close. Stop for review before live ARK or OB-04. |

## Counter acceptance details

**ARK-02 and ARK-03 · Confirmation.** Nu’Ark saves a verified submission immediately. Aurvenik pulls automatically over its outbound connection. Measure the connected target of at least 95% within five seconds from the saved verified application to its confirmed card being readable on Nu’Ark. Record slow and failed requests. These targets remain unverified. If the laptop is off, keep the original verified registration instant, show pending and recover once on restart. A replay or conflict never silently merges two identities. Show the customer the last confirmed family benefit while a change is pending. Measure additions and releases against the five-second online target and apply the revised rate immediately on confirmation.

**ARK-02 and ARK-04 · Digital cards.** Issue individual NUARK IDs with 6–8 alphanumeric suffix characters. Support a saved digital card for presentation when the site is unavailable. The QR and barcode identify the member without encoding phone, balance or discount authority. Defer Apple Wallet and Google Wallet support. A future physical card would use the same identity. Verify lookup by scan, ID and verified phone with the network disconnected. Recheck eligibility at sale time from the local confirmed status, family and approved policy. Apply the shared opening code only during that person’s first six calendar months in India. From the expiry instant, apply the 10% lifetime rate. Verify sales on both sides of expiry during the same outage. If identity or eligibility cannot be proved, show the reason and offer ordinary checkout. Never guess a rate from a screenshot.

**ARK-05 · Delayed publication.** Disconnect before charging the shared V1-03 basket. Keep one paid receipt, one discount, one primary-wallet credit and a durable pending website update. Interrupt delivery, restart and retry. The eventual web balance must match the original local result. Separately measure a connected paid sale against the five-second website update target. Report pending and failed work to the Owner. Reconnect automatically with bounded retries and preserve unresolved conflicts for review.

**ARK-06 · Membership reconciliation at Night Close.** The Closing owner attaches the result of `compareMembershipClose` to the outlet and trading day using the saved cutoff and acknowledged positions on both sides. **Night Close → Membership** and “Show yesterday’s membership discrepancies” call `readMembershipClose` within the same role and outlet scope.

- Compare active and new members, family links, benefit revisions, bill discounts, Crumbs earned, carry and reversals. List missing or duplicate references, pending, rejected and failed deliveries. A matching total cannot hide different bills. For each discrepancy show masked member, bill or event reference, expected and actual results, reason, age and follow-up.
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

No new feature ships without equivalent authorized AI and screen access. Use the same validation, approval and saved result when switching methods. Keep private inputs, OTPs, payment confirmation and final approvals with the person. Never send personal data or secrets to a model. Background work exposes its status and recovery through both paths. Test refusal, stale approval, cancellation, manual use with AI offline and unchanged callers for each brief.

## Demonstration and limits

Use the shared fictional examples in [ARK sync v1](ark-sync-v1.md). Record both Git revisions, test environment, redacted request, quote, sale and event references, before/after balances, receipt totals and replay results. Run the [release checklist](../13-testing/release-checklist.md), `pnpm build`, `pnpm check:drift`, focused tests, the ₹180 and ₹360 regression and the website contract checks. Distinguish expected delivery delay from a confirmed conflict. Pause affected postings on a conflict, preserve events, reconcile and resume from confirmed results. Do not certify the joint demonstration while a required comparison remains pending.

Redemption stays disabled pending a separate primary-member OTP, reservation, commit, cancellation and expiry brief. Hold partial reward adjustments for review until rounding, spent points and recovery are specified. Do not enable affected live transactions. Production cutover, customer-data migration, additional channels and marketplace development require a later decision.
