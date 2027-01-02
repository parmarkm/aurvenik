# 017 · Close POS gaps and prepare ARK in parallel

30 December 2026 · Owner direction · Target 1 January 2027, India time · See current authorization below

The Owner requested parallel development of the two applications to bring forward direct POS billing with ARK membership. Keep the existing gap fixes. Finish one brief per repository before taking the next. This decision allows independent work in the two repositories once authorized. It preserves [Decision 013](013-module-boundaries.md) and the [existing kitchen brief](../16-tasks/foundation/OB-02A.md) in full.

## What changed in the plan

- [53f1a03](https://github.com/parmarkm/aurvenik/commit/53f1a03d88763a2cf417b34f2e4522823c330a47) recorded the [OB-01 audit](../18-progress/ob01-ordering-billing-audit.md). [f8f3521](https://github.com/parmarkm/aurvenik/commit/f8f3521a34473be5f9fb496391c955c07f59c8df) added OB-02A and paused implementation and partner onboarding. Neither changed executable behaviour. The [planning review](../18-progress/ark-planning-review.md) preserves the gaps and current evidence.
- Keep [P10](../16-tasks/foundation/P10.md). Finish OB-02A, then the other OB-02 gaps separately and OB-03 direct billing. Nu’Ark can prepare its own side against examples while those local gaps close. Demonstrate [ARK-01–06](../11-integrations/ark-counter.md) together before marketplace intake. Stop at the reconciled bill and reversal for Owner review. No partner onboarding, marketplace implementation or production activation is authorized here.
- Retain [open P09 work](../16-tasks/foundation/P09.md#p09-work-after-pay-06), including prepaid money separately from loyalty rewards, and the numbering of P11–P15. A newly discovered prerequisite requires a reason, a separate documented brief and an updated handoff. Preserve the original requirement and evidence.

## 30 December addendum · Continuity and recovery

The Owner asked for the same membership experience at the till and on nuark.in, including during an interruption. This extends the original walk-in requirement to **confirmed members**. A copied balance cannot establish which receipt earned it. The [shared operating rules](../11-integrations/ark-continuity.md) therefore require one authority per fact, a durable reference for every change, automatic catch-up and a per-receipt comparison at Night Close. Keep these rules with the [wire agreement](../11-integrations/ark-sync-v1.md) and [joint plan](../11-integrations/ark-launch.md) in both repositories.

- Keep OB-02B separate from membership. Website ARK-01 still tests a simulated empty pull and read-only status. Local integration follows OB-03. At the time of this addendum both briefs awaited Owner approval.
- ARK-02 introduces individual digital cards, automatic registration delivery and Owner **Sync now**. ARK-03 confirms family changes. ARK-04 and ARK-05 retain eligible discounts and primary-wallet earning locally. Publish confirmed results after commit. The website cannot authorize a second reward. Defer redemption and physical cards.
- ARK-06 adds the reconciliation report to the existing reversal demonstration. Preserve the Owner stop. A pending website comparison cannot certify joint acceptance. It may accompany a valid local financial close under the existing [trading-day rules](004-trading-cutoffs.md).
- **Proposed sequence for review.** After a separate go-ahead, ARK-07 proves controlled retry, scoped resync and audit before live ARK or OB-04. Stop again for review. Treat [direct website orders](../15-roadmap/ordering-and-billing.md#future-nuark-website-orders) as a separately authorized channel. Keep existing P10 and P11–P15 identifiers.

The Owner authorized this documentation update and its GitHub commits only. The timing targets need measurement. Testable changes to the sync, membership, discount, reward and closing interfaces each require a scoped brief before wiring. Do not widen either current coding task.

## 30 December addendum · Membership SMS

The Owner asked for SMS-01 documentation for both applications. SMS delivery and recipient verification have different authorities. A delivery receipt says nothing about who entered a code. Assign membership challenge generation and verification to Nu’Ark. Limit StartMessaging to delivery and provider status. Never transfer a provider key to the counter or accept a delivery status as evidence of identity.

The existing [P07 gateway](../16-tasks/foundation/P07-OTP.md) accepts a different request, credential and acknowledgement. Preserve it as an independent counter workflow. The [SMS-01 brief](../16-tasks/foundation/SMS-01.md) proposes two new, read-only Owner diagnostics through the [shared agreement](../11-integrations/sms-01-contract.md). Keep both operations outside the current ARK-01 contract. The existing ARK-01 device identity cannot confer staff privileges.

Record both application revisions and separate simulated, connected and real-delivery evidence. No SMS work changes the P10 priority of OB-02B or private website ARK-01. The [joint sequence](../11-integrations/ark-launch.md#where-sms-01-fits) requires separate implementation approval. No approved test or release follows from a credential being present.

## Current authorization

**Owner request · 2 January 2027.** Simplify [POS settings](../15-roadmap/ordering-and-billing.md#ob-03d-t--guided-pos-settings) first, then implement [private suggestions](../15-roadmap/ordering-and-billing.md#ob-03d-u--private-counter-suggestions). Permit reviewed correction and retirement of unused site records, preserving fixed assignments and prior releases. Customer email must stay hidden from the cashier and customer mobile must be masked. This supersedes the full cashier contact disclosure in the earlier practice edit workflow. No change to Nu’Ark or OB-03E.

**Step 2 blocker · 2 January 2027.** Resolve the reported local company and outlet setup confusion first under [OB-03D-S](../15-roadmap/ordering-and-billing.md#ob-03d-s--counter-outlet-setup). Keep the original Owner-only fixed site assignment and require explicit review. No authority to write shop records on the Owner’s behalf, access a private card, change Nu’Ark or release OB-03E.

**2 January 2027 · Step 1 · Integration first.** The Owner prioritized the Nu’Ark and Aurvenik integration before further unrelated work. Update and publish the existing documents in both repositories only. The [joint checklist](../11-integrations/ark-launch.md#joint-acceptance-checklist) replaces the earlier requirement to complete every local OB-03 task before preparing ARK. Keep P10, OB and ARK identifiers, prior evidence and the Owner stops after ARK-06 and ARK-07. No implementation, credential, deployment, commercial or live authority changes.

**[Ownership](../11-integrations/ark-continuity.md#ownership) and [exchange](../11-integrations/ark-sync-v1.md#exchange-contract).** Nu’Ark remains the issuer and authority for people, verification, consent, status, digital cards and family relationships. Aurvenik owns commercial eligibility, allowance, billing, settlement, corrections and exact rewards. This supersedes earlier POS issuance and opening-period examples. Keep independent storage and deployments. Each business action uses one authorized operation for its screen and prompt. The model cannot perform the private comparison or confirm a financial action.

**Next and stop.** The existing read-only permission covers one adult’s voluntary card comparison on the registered Mac. Stop before checkout. Plan ARK-01 through ARK-04 under separate briefs. **Keep OB-03E on hold until the actual comparison is reviewed and the Owner explicitly releases OB-03E.** A match or a successful sync check alone grants no authority to award points or settle a member bill.

### Earlier approvals on 2 January

**2 January 2027 · Independent sale returns.** The Owner authorized [OB-03G for completed sales](../15-roadmap/ordering-and-billing.md#ob-03g--completed-sale-refunds-and-returns) ahead of the membership steps. This supersedes the earlier ordering restriction only for non-member refunds and food disposition. Keep OB-03E on hold for the actual card check and Owner approval. Leave member returns, reward reversal and carry pending. No Nu’Ark, integration or deployment changes.

**2 January 2027 · Parallel kitchen work.** The Owner authorized [OB-02F](../15-roadmap/ordering-and-billing.md#ob-02f--kitchen-preparation-and-handoff) for ordinary kitchen tickets. OB-03E remains on hold pending actual card review and explicit Owner approval. No change to Nu’Ark, exchange contracts, deployment or live authority.

**2 January 2027 · Parallel work after OB-03D.** The Owner explicitly kept OB-03E on hold and authorized the next independent Aurvenik ordering and billing task alongside Nu’Ark. This supersedes the instruction to defer all remaining OB-02 work until after OB-03. [OB-02E](../15-roadmap/ordering-and-billing.md#ob-02e--record-pickup-once) records a confirmed pickup under the existing outlet pickup grant. No new membership, website, marketplace or deployment scope. Await the Owner’s actual card comparison and release of the hold before earning rewards.

**2 January 2027 · Owner direction.** [OB-03D](../15-roadmap/ordering-and-billing.md#ob-03d--settle-the-reviewed-bill) may settle local practice sales. The Owner also permits a protected read-only lookup from the development laptop to Nu’Ark, with the necessary Hostinger gateway and backend release after testing. This replaces only the earlier settlement and lookup holds for that scope. Production matches may show a profile rate for information. They confer no live payment, points, allowance debit or sales authority. Keep public terms, registration, admin and all other holds intact.

### Previous authorization for ARK-ID

**1 January 2027 · [ARK-ID](../11-integrations/ark-counter.md#ark-id--membership-identity).** The Owner authorized the name **ARK by Nu’Ark**, expanded as **Artisan Rewards & Kinship**. Use ARK for the programme and document references, preserving their numbers. Earlier decisions and evidence are indexed under the new name. [Original record](https://github.com/parmarkm/aurvenik/tree/fe404d42c9189884099ad4f1a38e4caa43900c17/docs). The website owns card artwork. The Aurvenik task is limited to naming. The settlement and connected-service holds continue.

### Previous authorization for OB-03C

**31 December · OB-03C.** The Owner lifted the Aurvenik pause to progress membership alongside Nu’Ark N01–N06. Complete [local quotation](../15-roadmap/ordering-and-billing.md#ob-03c--review-a-member-discount) next in P10. Keep the independent website work in its own repository. OB-03B proves an identity check only. The [R02 plan at Nu’Ark](https://github.com/parmarkm/nuark/commit/c52e98f711f6e5f90ed9c75a4050d85a09664f5f) replaces the six-month rule for this work. Keep the 10% lifetime saving separate from the monthly allowance for increases. Never infer a rate from registration age or from a scan.

[Legacy V1-02](../11-integrations/ark-sync-v1.md#shared-examples-for-acceptance) and the opening-code examples in the shared continuity documents remain historical for pricing. Update the mirrored contract on both sides before connected acceptance. A fictional confirmed snapshot is sufficient to prove this single counter read. No website traffic, live account or cash movement. Stop before settlement and earning.

The [OB-03C brief](https://github.com/parmarkm/aurvenik/commit/da7eb20ba1c33c27153cb546721876a8ccfb31e1) preceded the [v0.1.113 practice checks](../15-roadmap/ordering-and-billing.md#v01113-practice-review). The quote is read-only. A later settlement must recheck the exact card, policy and available allowance at payment and save the actual allocation with the paid receipt.

### Previous authorization for OB-03B

**31 December · OB-03B only.** The Owner authorized [local member identification and verification](../15-roadmap/ordering-and-billing.md#ob-03b--identify-and-verify-a-member) at `ec1587a`. Use confirmed fictional records in the separate practice counter. Check one consenting adult’s masked membership locally. Keep entitlement, member billing, website work, SMS and connected acceptance pending. Preserve the P07 customer boundary and OB-03A price read.

The [brief](https://github.com/parmarkm/aurvenik/commit/80aadc83118573ade38df76d6c84160fede09f2d) preceded the [v0.1.111 practice implementation](../15-roadmap/ordering-and-billing.md#v01111-practice-review). The [v0.1.112 prompt correction](../15-roadmap/ordering-and-billing.md#ob-03b-prompt-compatibility-correction) preserves this scope. Stop here for Owner review before OB-03C. The temporary check grants no entitlement or account access.

### Previous authorization for OB-03A

**31 December · OB-03A only.** The Owner approved implementation of [the read-only pricing, discount and GST review](../15-roadmap/ordering-and-billing.md#ob-03a--review-the-payable-amount) at `a1e3c5c`. The [approved brief](https://github.com/parmarkm/aurvenik/commit/fa2a5e4558e6e194941f440f2c5ef458b3f9cf92) precedes the [v0.1.110 practice review](../15-roadmap/ordering-and-billing.md#v01110-practice-review). Its pricing reference gives no authority to take payment. At that checkpoint OB-03B and later work remained pending.

### Billing priority before implementation

**31 December 2026 · Aurvenik billing first.** Following OB-02D, the Owner brought [direct POS billing with Nu’Ark membership](../15-roadmap/ordering-and-billing.md#billing-and-membership-at-the-counter) ahead of the remaining OB-02 work. A complete local bill must apply the correct discount and print membership and earned rewards. Keep this sequence in the existing P10 plan. The first proposed task is [OB-03A](../15-roadmap/ordering-and-billing.md#ob-03a--review-the-payable-amount). This direction updates documentation only. Wait for approval before coding.

This replaces the earlier requirement to finish all ordering gaps before starting OB-03. Keep future production, custom cakes and fulfilment pending. Rehearse the local parts of ARK-04–06 with fictional confirmed records through the existing module boundaries. The connected ARK-01–07 sequence and shared contracts remain unchanged. Local evidence cannot pass a joint check. Website work, SMS, synchronization, partner access and release remain outside this update.

### Previous authorization for OB-02D

**31 December · Owner correction to OB-02D.** The [original matrix](https://github.com/parmarkm/aurvenik/blob/5668296988ac215431e9c540f7b6c3ef73878863/docs/16-tasks/foundation/OB-02D.md) fixed business actions to job titles and required both buyer fields. The Owner requires configurable permissions, including final billing and pickup, and configurable address and postal PIN at booking. Future production and custom cakes move to a separate OB-02 task. The [revised brief](../16-tasks/foundation/OB-02D.md) supersedes those restrictions. The Owner approved wiring at `ff9f3d9`. Review [v0.1.109 practice evidence](../18-progress/ob02d-evidence.md) before the next brief.

**Approved practice boundary.** The Owner administers a local policy by outlet and role under [Decision 015](015-employees-and-access.md). Staff supplies one authorization decision to every caller. The policy sets the role ceiling for pre-order actions only. Workforce validates assignment, Billing determines invoice requirements and each financial owner retains its transaction rules. AI can review and prepare changes. A human confirms them. The previous permissions remain until the first confirmed outlet revision. [W03](https://github.com/parmarkm/nuark/blob/main/horizons/SMS-01-W03-evidence.md) is independent. No deployment or real delivery.

### Superseded permission proposal and original review

**31 December · Documentation only.** The Owner requested an [OB-02 permission brief](../16-tasks/foundation/OB-02D.md) and [Nu’Ark SMS-01-W03](https://github.com/parmarkm/nuark/blob/main/horizons/SMS-01-W03.md) in parallel. At Aurvenik `6af79a3` a counter operator can receive money against an eligible booking but cannot create one. Consider one scoped booking operation for mapped Café and Barista accounts. Leave general Billing, cancellation and fulfilment protected. At Nu’Ark `81ce6f5` consider an isolated challenge rehearsal using the current Membership handlers. Both proposals include manual and local AI access with human confirmation. No new role, provider call, code, deployment or connection is approved. Stop at publication for Owner review.

### Previous implementation and results

**30 December · Practice result.** [OB-02C](../18-progress/ob02c-evidence.md) and [Nu’Ark W02](https://github.com/parmarkm/nuark/blob/main/horizons/SMS-01-W02-evidence.md) were exercised independently. The counter enforces current recipe clearance without a website call. The website response adapter runs only in isolated tests. Stop for Owner review before the next brief in each repository.

**30 December · Implementation.** The Owner approved [OB-02C](../16-tasks/foundation/OB-02C.md) at `ec52f9e` and Nu’Ark SMS-01-W02 at `98084d1` in parallel. Apply the exact recipe and stock rule to fresh made-to-order sales, preserve historic settlement and keep the website adapter offline. The earlier documentation hold is lifted only for these tasks. Stop before any further work or release.

### Previous review

**30 December · OB-02C and website W02 documentation.** With recipe decisions in `36dda58` and the website delivery lock in `137f799`, the Owner requests the [checkout brief](../16-tasks/foundation/OB-02C.md) and [offline adapter brief](https://github.com/parmarkm/nuark/blob/main/horizons/SMS-01-W02.md) in parallel. Only documents may change. The earlier implementation authorization ended at those practice results. Decisions on the two briefs are independent.

The issue recorded in OB-01 was a sale without material use. The [counter workflow](../10-modules/18-pos/sale-readiness.md) requires exact current clearance before a new made-to-order payment and again on issue. Review its effect on older unpaid carts and the proposed decision reference for each sale. Retain existing paid history and the separate booking permission decision. Until the Owner approves implementation, [Decision 006](006-recipe-yield.md) and v0.1.107 behaviour continue. No W02 wiring, live sending, deployment or POS connection.

### Previous implementation authorization

**30 December · OB-02C-P and website SMS-01-W01.** The Owner authorized [recipe clearance](../16-tasks/foundation/OB-02C-P.md) and independent offline website isolation work. Include manual and local AI access. The earlier documentation pause is lifted only for these tasks. Stop before payment enforcement, sending, connecting or deployment.

[Practice evidence](../18-progress/ob02cp-evidence.md) now covers the four recipe clearance cases. The joint release remains conditional.

### Earlier documentation authorization

**30 December · Documentation only.** OB-02B and the private website side of ARK-01 have isolated results at `ef65817` and `888645f`. The Owner now requests the [OB-02C brief](../16-tasks/foundation/OB-02C.md) and a separate Nu’Ark SMS-01 review, with AI access documented for every action. Stop for Owner review before any implementation. The missing proof of sale clearance is described in [OB-02C-P](../16-tasks/foundation/OB-02C-P.md). The proposed Owner-only approval is an open decision. Do not start it alongside enforcement.

Aurvenik is the only planned POS. The scope excludes external bill intake, alternative POS operation and a second reward writer. Existing live service is unchanged. The development laptop and the future café Qbit W55 remain distinct. The [joint launch plan](../11-integrations/ark-launch.md) requires a separate release decision.

### Earlier implementation authorization

On 30 December the Owner lifted the implementation pause for OB-02B in Aurvenik and private website ARK-01 in Nu’Ark. Retire the unused website SMS provider before ARK-01. Keep the existing independent P07 gateway. The implementation baselines are `e590264` and `ae96864`. This prior approval expired at the end of the isolated tasks. Verify the documentation commits before wiring. Local membership sync, SMS-01, actual delivery and rollout remain paused.

## Environments

| Stage | Local | Hosted | Billing authority |
| --- | --- | --- | --- |
| Development | Local Aurvenik on the laptop with isolated practice data and loopback access | Private Nu’Ark Node.js app and separate test MySQL on Hostinger | Aurvenik issues fictional bills only |
| Café rehearsal | One Qbit W55. Rehearse memory, disk, scanner, printing, restart, offline service and restore on this machine | Separately approved test environment, data and device identity | Isolated Aurvenik practice only |
| Later cutover | Local Aurvenik on that Qbit after explicit release approval | Nu’Ark stays on Hostinger | Aurvenik alone issues café bills |

Keep the café independent of the development laptop. No extra computer, public laptop port, shared database, alternative POS dependency or imported bills.

## Mandatory development rules

1. Start from current GitHub heads and read the handoff, decisions, source, tests and evidence. Record discrepancies. Document the owner, one outcome, inputs, results, errors, permissions, retry behaviour, allowed edits, exclusions, acceptance IDs and stop. Commit the brief to GitHub first. The Owner’s go-ahead is still required before implementation.
2. One active brief per repository. Close it fully before moving on. Independent website work may use fictional contract examples. It cannot mark local work complete. Do not start a second Aurvenik feature while a gap remains active.
3. Each module owns its data, rules and writes. Use stable typed module operations only. No cross-module tables, private imports, duplicated rules or cross-repository runtime dependencies. Keep consumer edits minimal, review additive public names and demonstrate unchanged callers.
4. Every feature needs screen and authorized AI access to the same operation with the same validation and result. Compare both directions of handoff, denied access, stale approval and manual operation during model failure. Keep OTP entry, evidence, consent and final confirmation human. No model access to secrets or direct database writes.
5. Prove safe retry, concurrent submission, restart, audit, rollback and a distinct intentional second action. Separate financial writes from network delivery and printing. Apply [module checks](../13-testing/module-checks.md) and the [release checklist](../13-testing/release-checklist.md). Record every acceptance result, failures and outstanding field checks. Finish with an updated handoff, commit and verified GitHub revision for each repository changed.
6. The deadline does not waive acceptance, security, privacy, fiscal, recovery or shop checks. A go-ahead to develop and approval to launch are separate decisions. Use the [joint release plan](../11-integrations/ark-launch.md) at each checkpoint.
