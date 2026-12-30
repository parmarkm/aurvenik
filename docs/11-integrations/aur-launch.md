# Aurvenik and Nu’Ark · First joint release plan

30 December 2026 · Target 1 January 2027 IST · Owner approved OB-02B and website AUR-01 in parallel. No deployment or SMS activation.

Read the [membership operating requirements](aur-continuity.md) and [shared test cases](aur-sync-v1.md#shared-examples-for-acceptance) with this plan. Both repositories carry identical copies of these three documents and the separate [SMS-01 contract](sms-01-contract.md). Scheduling AUR-07 before OB-04 is proposed for Owner review. The continuity review started from Aurvenik `ab19526` and Nu’Ark `0cdba24`. The SMS-01 review starts from `f2bc31a` and `30ed052` respectively. The later implementation decision below supersedes the earlier pause for the named work only.

## Starting position

| System | Verified baseline | Remaining work |
| --- | --- | --- |
| Aurvenik on development laptop | P10 OB-01 recorded gaps at `53f1a03`. The OB-02A brief at `f8f3521` preceded practice release v0.1.105 at `f68cd8d`. | OB-02B adds reviewed kitchen cancellation in practice. Finish the remaining order gaps and OB-03 direct billing before any local AUR work. |
| Nu’Ark on Hostinger | Website `2a97aad` passed WEB-01 in isolation. The hosted private preview reported simulated verification and no live SMS. Its Git revision remains unknown. | Website AUR-01 uses a separate loopback package. Confirm hosted TLS support, database isolation, identity and readiness before connected tests. |
| Café | Petpooja remains the independent issuer on the single Qbit W55 during transition. | Rehearse device operation, outage, reconciliation and recovery on that same machine before any change of issuer. |

## Delivery order and review

| Checkpoint | Aurvenik · one active brief | Nu’Ark · one active brief | Evidence to exchange |
| --- | --- | --- | --- |
| 30 Dec · completed independently | OB-02A passed four practice checks. | WEB-01 passed four isolated checks. | No joint acceptance ID has passed. |
| 30 Dec · Isolated checks | OB-02B cancels a whole unpaid order and releases its reservation once. | The unused SMS adapter was removed. AUR-01 verifies a simulated device, an [empty pull](aur-sync-v1.md#aur-01--empty-pull-for-owner-review) and a read-only Owner status view. | See each release report. No hosted change, connected POS or SMS-01 implementation. |
| 31 Dec · readiness review | After OB-02B passes, address each remaining OB-02 gap under its own brief, then OB-03. Show a discounted direct bill, tender, receipt, stock, Books and close. | After approval, test website AUR-01 against the v1 example. Stop for review before AUR-02. Keep simulated results labelled. | Compare the same examples and contract version. Advance only on observed evidence. If a gap remains, keep it open and report its launch impact. |
| Integration when ready | After OB-03, approve the local adapter and AUR-01 through AUR-06 in order. Stop for Owner review of the reconciled bill and reversal. | Replace fixtures with the approved API operations one stage at a time. | Prove connected timings, local benefits during outage, once-only credit and linked Night Close. An isolated test cannot close a connected ID. |
| Recovery review | After the AUR-06 review and separate approval, complete AUR-07. | Support the same recovery cases without opening a second reward writer. | Prove selective recovery, comparison, permissions, retries and audit. Stop for Owner review before live use or OB-04. |
| 1 Jan · release decision | Reconcile the paid sale and reversal. Check devices, staff permissions, independent backup restore and manual fallback. | Verify approved OTP delivery, notices, access, data isolation, recovery and the intended public routes. Remove all test transports from live builds. | Record pass, fail or unknown for every gate, with both revisions and Owner decision. No automatic cutover. |

Dates are checkpoints. The joint trial requires the actual prerequisites even if they extend past 1 January. Do not skip a gap or start another task in the same repository to meet a date.

**Scope of each approval.** Finish the active brief and verify its GitHub revision before starting another in that repository. Keep AUR-01 limited to authentication and status. Introduce Owner **Sync now** with queued practice requests in AUR-02. Separate each additional behaviour into its own reviewed brief. Future website ordering requires a separate channel decision after AUR-07. Physical cards and online ordering are outside this launch.

## Where SMS-01 fits

The Owner requested documentation for review only. Keep the [SMS-01 contract](sms-01-contract.md) separate from the empty pull. No new device route belongs in AUR-01. Approval to change software does not authorize a real text, paid trial or public registration.

| Planned checkpoint | Scope and evidence | Stop |
| --- | --- | --- |
| Nu’Ark after website AUR-01 and separate approval | SMS-01-W01 through W07 use isolated fixtures. Prove provider independence, recipient controls, one-time verification, redaction, prompt parity and rollback. | Record any blocked check. Keep real delivery disabled. |
| Nu’Ark real-message test | Only after separate approval of the account, route, isolated build, allowlisted recipient and spend. W08 compares acceptance, actual delivery and human verification. | Disable sending after the test. AUR-02 may use fictional verified fixtures earlier. A simulated pass cannot establish real registration. |
| Aurvenik after local AUR-01 and separate approval | SMS-01-A01 through A04 use local fixtures. A05 requires both approved read interfaces and delegated Owner authority. Correlate a synthetic attempt without sending another message. | Verify the existing P07 workflow and ordinary checkout. Report any missing hosted evidence. No local provider credentials. |

Review each side separately, then record both revisions and observed status. Keep the AUR-06 and AUR-07 review points unchanged. Do not move into another approved brief in the same repository until the current one is closed or a new Owner decision records how a blocked test will be handled.

## Demonstration the Owner should see

1. Register a fictional adult on private staging. With the laptop offline show pending. Reconnect, recover one card and sign in using ID or mobile plus OTP. A fixture alone cannot prove login.
2. Verify and add a family member. Confirm the changed discount on both screens. Save the individual digital card on a phone. Show the shared code while eligible. Use a separate test clock to check the 10% rate after their own six calendar months. Keep the relative linked for the sale.
3. In a separate trial before expiry, with nuark.in unavailable, present the saved card on one direct order. Review one approved rate, collect the correct amount once and verify the primary wallet. Use the shared ₹1,000 example. Reprint and reconnect without a second award.
4. Release the relative, verify that the family rate updates and reverse the original bill against the original wallet. Compare receipts, settlement, stock, Books, close and website balance. A confirmed mismatch stops affected reward posting and requires reconciliation.
5. Close while the website is unavailable. Show **Membership reconciliation pending**. Reconnect and compare at the original cutoff. Link the result to the signed close. Complete the AUR-06 review.
6. After separate approval, race manual and automatic recovery. Prove one member, one original award and one reversal. Verify an unauthorized retry is denied and each authorized run can be audited.

## Release decision

The target covers direct POS billing with AUR. Production readiness is unproven. Block the affected launch if any required result is missing, including verified registration, digital card lookup, approved offer rules, offline service, tested AUR-07 recovery, prevention of duplicate credits, live billing review, physical devices, secure sync, restoration or explicit Owner approval. Keep redemption disabled pending its own tested authorization and reversal flow.

If the joined release is blocked, retain independent Petpooja billing and the existing public site. Keep membership testing private and use fictional data. Record the exact outstanding checks and the next brief. Never use simulated OTPs, duplicate the bill, switch reward writers or silently treat test activity as live.
