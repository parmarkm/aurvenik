# Aurvenik and Nu’Ark · First joint release plan

31 December 2026 · Target 1 January 2027 IST, subject to evidence and Owner release. OB-02D and SMS-01-W03 have separate practice results. The target date grants no approval for deployment or a connected release.

Read the [membership operating requirements](ark-continuity.md), [shared test cases](ark-sync-v1.md#shared-examples-for-acceptance) and [SMS-01 contract](sms-01-contract.md). The four documents are mirrored. The counter checks made-to-order sales locally. Only the website test process can simulate provider responses. No real SMS, connection or deployment.

## ARK by Nu’Ark · Identity update · 1 January 2027

**Artisan Rewards & Kinship.** Nu’Ark owns the digital card design. Each card carries one individual member ID. The QR and Code 128 barcode encode the same literal ID. They do not authorize a discount, payment or redemption. Family relationships and shared balances stay with their existing owners. Keep the private registration password in place.

The ARK-01 through ARK-07 references below keep the original sequence and evidence. The new name does not alter sync v1 routes, schemas, credentials or ownership. At website `fa787c6` the renderer also accepts older 16-hex suffixes. At Aurvenik `fe404d4` the practice counter accepts six to eight alphanumerics. Never shorten an identifier. Resolve the legacy mapping, identity ownership and R02 pricing contract before a connected rehearsal.

The baseline and sequencing below describe earlier checkpoints. The current counter can verify a fictional card and quote a discount locally. Paid membership settlement and connected acceptance remain pending. Historical opening-window examples do not override the current lifetime policy.

## Starting position

| System | Verified baseline | Remaining work |
| --- | --- | --- |
| Aurvenik on development laptop | OB-01 recorded gaps at `53f1a03`. OB-02A and OB-02B added kitchen amendments and cancellation. v0.1.107 records recipe clearance. v0.1.108 checks that clearance and stock before a new payment and at issue. v0.1.109 adds configurable pre-order access at the mapped outlet. | Review the practice evidence and resolve remaining OB-02 gaps, then finish OB-03 direct billing before local ARK. |
| Nu’Ark on Hostinger | WEB-01 and website ARK-01 have isolated evidence. W01 locked five packages. W02 at `0b31638` exercises simulated acceptance and rejection. W03 exercised one-time membership verification on an isolated database. Hosted revision unverified. | Review the simultaneous phone claim before W04. Verify hosted configuration, TLS, database isolation and device identity before any connection. |
| Café | Aurvenik is the only planned POS on the single Qbit W55. The laptop remains for development. | Rehearse capacity, scanning, printing, outage, reconciliation and restore on the W55. Only an explicit release may enable real bills. |

## Delivery order and review

| Checkpoint | Aurvenik · one active brief | Nu’Ark · one active brief | Evidence to exchange |
| --- | --- | --- | --- |
| 30 Dec · completed independently | OB-02A passed four practice checks. | WEB-01 passed four isolated checks. | No joint acceptance ID has passed. |
| 30 Dec · Isolated checks | OB-02B cancels a whole unpaid order and releases its reservation once. | The unused SMS adapter was removed. ARK-01 verifies a simulated device, an [empty pull](ark-sync-v1.md#ark-01--empty-pull-for-owner-review) and a read-only Owner status view. | See each release report. No hosted change or connected POS. SMS work at that checkpoint was limited to retiring the unused adapter. |
| 30 Dec · Practice baselines | OB-02C-P stores the decision across one installation. A new recipe revision needs fresh review. Existing payments are unchanged. | W01 rejects or locks conflicting settings. Local sign-in help cannot issue an OTP. | No joint acceptance case passed at this checkpoint. |
| 30 Dec · Independent implementations | [OB-02C evidence](https://github.com/parmarkm/aurvenik/blob/main/docs/18-progress/ob02c-evidence.md) covers cashier and local AI review, payment recovery, Billing and stock. | [SMS-01-W02 evidence](https://github.com/parmarkm/nuark/blob/main/horizons/SMS-01-W02-evidence.md) covers six isolated cases with the original sender contract, manual and local AI guidance. | No new shared API, key, hosted change or joint acceptance. Stop for Owner review. |
| 31 Dec · Earlier design review | [OB-02D](https://github.com/parmarkm/aurvenik/blob/main/docs/16-tasks/foundation/OB-02D.md) revised after `5668296`. The Owner requires configurable pre-order permissions, including separate billing and pickup rights, and configurable address and postal PIN at booking. Future production and custom cakes are a separate OB-02 task. | [SMS-01-W03](https://github.com/parmarkm/nuark/blob/main/horizons/SMS-01-W03.md) at baseline `81ce6f5` proposes isolated registration, login and phone-change checks with simulated delivery. | Eight pending cases per brief. Review manual and local AI access, human confirmation, privacy and repeat requests. No implementation approval or joint result. |
| 31 Dec · Independent practice | [OB-02D evidence](https://github.com/parmarkm/aurvenik/blob/main/docs/18-progress/ob02d-evidence.md) covers seven configurable grants, reservation, final billing and a separate handover check. | [W03 evidence](https://github.com/parmarkm/nuark/blob/274b73a5068ff2424b403172bf226bf3373aefe8/horizons/SMS-01-W03-evidence.md) covers eight isolated cases. A competing claim returned 503, then 409 on deliberate retry. | Neither side exchanged customer data. No connected acceptance case, deployment, provider limits or live delivery established. Stop for Owner review. |
| Integration when ready | After OB-03, approve the local adapter and ARK-01 through ARK-06 in order. Stop for Owner review of the reconciled bill and reversal. | Replace fixtures with the approved API operations one stage at a time. | Prove connected timings, local benefits during outage, once-only credit and linked Night Close. An isolated test cannot close a connected ID. |
| Recovery review | After the ARK-06 review and separate approval, complete ARK-07. | Support the same recovery cases without opening a second reward writer. | Prove selective recovery, comparison, permissions, retries and audit. Stop for Owner review before live use or OB-04. |
| 1 Jan · release decision | Reconcile the paid sale and reversal. Check devices, staff permissions, independent backup restore and manual fallback. | Verify approved OTP delivery, notices, access, data isolation, recovery and the intended public routes. Remove all test transports from live builds. | Record pass, fail or unknown for every gate, with both revisions and Owner decision. No automatic cutover. |

Dates are checkpoints. The joint trial requires the actual prerequisites even if they extend past 1 January. Do not skip a gap or start another task in the same repository to meet a date.

**Scope of each approval.** Finish the active brief and verify its GitHub revision before starting another in that repository. Keep ARK-01 limited to authentication and status. Introduce Owner **Sync now** with queued practice requests in ARK-02. Separate each additional behaviour into its own reviewed brief. Future website ordering requires a separate channel decision after ARK-07. Physical cards and online ordering are outside this launch.

## Where SMS-01 fits

W01 through W03 passed in isolation with external delivery disabled. W04 requires a separate decision. Keep the [SMS-01 contract](sms-01-contract.md) separate from the empty pull. No new device route belongs in ARK-01. A real text, paid trial and public registration each need approval.

| Planned checkpoint | Scope and evidence | Stop |
| --- | --- | --- |
| Nu’Ark after W03 and separate approval for each brief | SMS-01-W04 through W07 use isolated fixtures. Prove provider independence, recipient controls, one-time verification, redaction, prompt parity and rollback. | Keep real delivery disabled. Record every blocked check. |
| Nu’Ark real-message test | Only after separate approval of the account, route, isolated build, allowlisted recipient and spend. W08 compares acceptance, actual delivery and human verification. | Disable sending after the test. ARK-02 may use fictional verified fixtures earlier. A simulated pass cannot establish real registration. |
| Aurvenik after local ARK-01 and separate approval | SMS-01-A01 through A04 use local fixtures. A05 requires both approved read interfaces and delegated Owner authority. Correlate a synthetic attempt without sending another message. | Verify the existing P07 workflow and ordinary checkout. Report any missing hosted evidence. No local provider credentials. |

Review each side separately, then record both revisions and observed status. Keep the ARK-06 and ARK-07 review points unchanged. Do not move into another approved brief in the same repository until the current one is closed or a new Owner decision records how a blocked test will be handled.

## Demonstration the Owner should see

1. Register a fictional adult on private staging. With the laptop offline show pending. Reconnect, recover one card and sign in using ID or mobile plus OTP. A fixture alone cannot prove login.
2. Verify and add a family member. Confirm the changed discount on both screens. Save the individual digital card on a phone. Show the shared code while eligible. Use a separate test clock to check the 10% rate after their own six calendar months. Keep the relative linked for the sale.
3. In a separate trial before expiry, with nuark.in unavailable, present the saved card on one direct order. Review one approved rate, collect the correct amount once and verify the primary wallet. Use the shared ₹1,000 example. Reprint and reconnect without a second award.
4. Release the relative, verify that the family rate updates and reverse the original bill against the original wallet. Compare receipts, settlement, stock, Books, close and website balance. A confirmed mismatch stops affected reward posting and requires reconciliation.
5. Close while the website is unavailable. Show **Membership reconciliation pending**. Reconnect and compare at the original cutoff. Link the result to the signed close. Complete the ARK-06 review.
6. After separate approval, race manual and automatic recovery. Prove one member, one original award and one reversal. Verify an unauthorized retry is denied and each authorized run can be audited.

## Release decision

The target covers direct POS billing with ARK. Production readiness is unproven. Block the affected launch if any required result is missing, including verified registration, digital card lookup, approved offer rules, offline service, tested ARK-07 recovery, prevention of duplicate credits, live billing review, physical devices, secure sync, restoration or explicit Owner approval. Keep redemption disabled pending its own tested authorization and reversal flow.

If the joined release is blocked, keep the existing public site unchanged, membership private and practice data fictional. Report the open gates for an Owner decision. No release by default, alternative POS integration, receipt import, second bill, simulated live verification or switch of reward writer.
