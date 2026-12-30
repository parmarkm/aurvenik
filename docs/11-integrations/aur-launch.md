# Aurvenik and Nu’Ark · First joint release plan

30 December 2026 · Target 1 January 2027 IST · Documentation ready for review. Await Owner go-ahead before code.

## Starting position

| System | Verified baseline | Remaining work |
| --- | --- | --- |
| Aurvenik on development laptop | P09 PAY-06 v0.1.104 is the last runnable practice release. P10 OB-01 audited gaps at `53f1a03`. `f8f3521` documented OB-02A and paused implementation. | Kitchen amendments and other order gaps, direct POS discount and correction handling, stock and close checks, then connected membership. |
| Nu’Ark on Hostinger | Repository `3015e0e` includes the standalone website, staff desk, membership and MySQL backend. On 30 December the public home page answered 200 and membership answered 404. The private member page answered 200 for an authorized tester. Its API reported SMS unavailable. | A private integration profile, verified test enrolment, compatible card and family views, access controls and a single source of rewards. No hosted integration demonstrated. |
| Café | Petpooja remains the independent issuer on the single Qbit W55 during transition. | Separate device, outage, reconciliation and recovery rehearsal before any change of issuer. |

## What starts after approval

| Checkpoint | Aurvenik · one active brief | Nu’Ark · one active brief | Evidence to exchange |
| --- | --- | --- | --- |
| 30 Dec · first pair | Implement only the existing OB-02A kitchen amendment. Preserve OB-02A-01 through OB-02A-04. | WEB-01 proves a private test deployment can report membership readiness without exposing customer data or sending SMS. | Independent evidence and both GitHub revisions. No dependency between these two tasks. |
| 31 Dec · readiness review | If OB-02A passes, address each remaining OB-02 gap under its own brief, then OB-03. Show a discounted direct bill, tender, receipt, stock, Books and close. | Once WEB-01 passes, prepare the website side of AUR-01, then each subsequent website brief against the v1 examples. Keep simulated results labelled. | Compare the same examples and contract version. Advance only on observed evidence. If a gap remains, keep it open and report its launch impact. |
| Integration when ready | After OB-03, implement the local adapter, membership and rewards through the AUR briefs in order. | Replace fixture responses with the matching approved API operations one stage at a time. | Exercise both ends for AUR-01 through AUR-06. An isolated test cannot close a connected acceptance ID. |
| 1 Jan · release decision | Reconcile the paid sale and reversal. Check devices, staff permissions, independent backup restore and manual fallback. | Verify approved OTP delivery, notices, access, data isolation, recovery and the intended public routes. Remove all test transports from live builds. | Record pass, fail or unknown for every gate, with both revisions and Owner decision. No automatic cutover. |

Dates are checkpoints. The joint trial requires the actual prerequisites even if they extend past 1 January. Do not skip a gap or start another task in the same repository to meet a date.

## Demonstration the Owner should see

1. Register a fictional adult on private staging. With the laptop offline show pending. Reconnect, recover one card and sign in using ID or mobile plus OTP. A fixture alone cannot prove login.
2. Verify and add a family member. Confirm the changed discount on both screens. Give that person an individual card linked to the shared code. After their own six calendar months the rate is 10%. Keep the relative linked for the sale.
3. Present the relative’s card on one direct order. Review one approved rate, collect the correct amount once and verify the primary wallet. Use the shared ₹1,000 example. Reprint and reconnect without a second award.
4. Release the relative, verify that the family rate updates and reverse the original bill against the original wallet. Compare receipts, settlement, stock, Books, close and website balance. A mismatch stops further reward posting and requires reconciliation.

## Release decision

The target covers direct POS billing with AUR. Production readiness is unproven. Block the affected launch if any required result is missing, including verified registration, approved offer rules, prevention of duplicate credits, live billing review, physical devices, secure sync, restoration or explicit Owner approval. Keep redemption disabled pending its own tested authorization and reversal flow.

If the joined release is blocked, retain independent Petpooja billing and the existing public site. Keep membership testing private and use fictional data. Record the exact outstanding checks and the next brief. Never use simulated OTPs, duplicate the bill, switch reward writers or silently treat test activity as live.
