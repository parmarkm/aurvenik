# Aurvenik and Nu’Ark · Joint membership release plan

2 January 2027 · P10 · Step 1 · [Ownership](ark-continuity.md#ownership) · [Exchange contract](ark-sync-v1.md#exchange-contract) · [Shared cases](ark-sync-v1.md#shared-examples-for-acceptance)

**Priority.** Finish the membership integration before unrelated Aurvenik work. Keep existing task numbers, the two independent applications and the review stops. This step authorizes documentation in both repositories only. **OB-03E is on hold.** A successful lookup alone cannot release it.

## Starting position

| Baseline reviewed | Evidence already available | Still unproven |
| --- | --- | --- |
| [Aurvenik 162246e](https://github.com/parmarkm/aurvenik/commit/162246e3993f7e535b79343f4e0162c576c9cda6) · v0.1.117 | OB-03A–D practice pricing, member review and settlement. A pending reward request can be recorded. OB-02E/F pickup and kitchen handoff. OB-03G non-member retail returns. | Actual card comparison, business sync, reward posting, member receipt, member corrections and joint close. |
| [Nu’Ark 93d3cc5](https://github.com/parmarkm/nuark/commit/93d3cc5f650c030342c777c8e05dc3a1b69d67a1) | Public registration and website-issued cards. [Deployed lookup](https://github.com/parmarkm/nuark/blob/93d3cc5f650c030342c777c8e05dc3a1b69d67a1/horizons/ARK-counter-lookup.md#2-january-2027--read-only-deployment) covers unsigned denial, signed synthetic miss and replay denial. [ARK-01 evidence](https://github.com/parmarkm/nuark/blob/93d3cc5f650c030342c777c8e05dc3a1b69d67a1/horizons/ARK-01-evidence.md) used a simulated device on loopback. | Consenting adult match from the Mac, physical scanner, connected empty pull, authorized financial projections and recovery. |

## Joint acceptance checklist

Use these IDs in the existing release records of both repositories. The **same** rows and cases apply on both sides. Record a result only for the environment actually tested. No V1 case has joint acceptance at the Step 1 baseline.

| Order and status | Observable pass condition | Required evidence and stop |
| --- | --- | --- |
| Step 1 · Documentation | Both handoffs identify the same writers, routes, gates, sample values, permitted roles and next action. Compare all four mirrored documents byte for byte. | Review scoped Markdown diffs, links, examples and unchanged application versions. Record both GitHub heads and workflow outcomes. **Stop before code or deployment.** |
| Step 2 · Next, pending | On the registered Mac an authorized operator privately confirms one consenting adult’s actual Nu’Ark card. The adult agrees with the displayed identity and masked ending. Profile only, `checkout: false`. | Follow the [Mac procedure](https://github.com/parmarkm/aurvenik/blob/main/docs/15-roadmap/ordering-and-billing.md#v01114-practice-and-deployment-evidence). Empty order → Member → private comparison → End check. Stop on any mismatch or unavailability. No payment, customer save, sync or points. Record pass, fail or unavailable only, with technical context. |
| ARK-01 · Connected check pending | With separate approval, prove a [signed empty pull](ark-sync-v1.md#ark-01--empty-pull-for-owner-review) and Owner status across both adapters. Unknown becomes zero only after authenticated success. | V1-05 authentication subset. Reject revoked and replayed requests and wrong outlet. No customer data or business endpoint. |
| ARK-02 · Pending | Nu’Ark issues one digital card while the laptop is off. Aurvenik adopts the same identity after restart. Automatic delivery and Owner **Sync now** converge. | V1-01, V1-06 registration, V1-07 identification and V1-10 initial race. Recover existing and legacy IDs. Resolve competing records before continuing. |
| ARK-03 · Pending | A verified adult accepts a link. A confirmed release changes future eligibility and retires the linked card. Each person keeps private history. | V1-02 and V1-06 family. Verify privacy withdrawal, consent, stale changes and no moved balance. |
| ARK-04 · Pending | Aurvenik quotes one R02 benefit using local confirmed facts. Demonstrate offline limits, revalidation, exact paise allocation and allowance concurrency without posting rewards. | V1-02, V1-05 and V1-07. Test expiry, cap, rolling into a new month, policy replacement, known blocks, unknown status and walk-in fallback. |
| OB-03E · **On hold** | Requires the actual Step 2 result, Owner review and **explicit release of OB-03E**. After release prove local exact-unit earning against eligible fiscal evidence and original beneficiary. | Stop here while held. Neither other gates, a calendar date nor a passing build release this hold. No automatic launch after approval. |
| ARK-05 · Blocked by OB-03E | One settled payment produces one award, even after restart, reprint or website outage. The site displays the authorized projection once. | V1-03, V1-05 and V1-08. Distinguish pending processing from pending delivery. No award for failed, unpaid or advance-only orders. |
| OB-03F, member OB-03G, OB-03H and ARK-06 · Pending | Receipt and reprint use immutable paid facts. Correct the original wallet after release. Compare tax, payout, stock, Books, allowance and exact rewards through the same Night Close cutoff. | V1-04, V1-05 and V1-09. Rehearse partial and full reversals, late refunds, missing evidence and equal totals with different beneficiaries. Append the reconnection result. **Stop for Owner review.** |
| ARK-07 · Separate approval required | Owner previews selective retry, individual resync and a bounded full comparison. Concurrent and interrupted recovery yields one business effect and an audit trail. | V1-10 in full and regression of V1-01–09. Prove stale and revoked access denial, restore and a second clean run. **Stop for independent release review.** |

### Required at every applicable gate

- **Scope and safety.** Verify allowed operator, outlet, session, denied role, wrong device, revoked permission, cancellation, stale review and audit redaction. Test with fictional data except Step 2. No names, contact details, actual card values, scans, raw responses, credentials or screenshots of the adult in evidence.
- **Screen and AI.** Exercise the same typed operation through the screen and a sample prompt, switch in both directions and repeat without a model. Require identical decisions and audit. Model output is untrusted. People supply private inputs, consent and final confirmations. No direct model SQL, device calls, payment or reward writes. Verify background checks use the same scoped reads and cannot approve repairs.
- **Independence.** Test each adapter with fixtures while its peer is stopped. Run the same positive, denial and replay cases across the pair. Change or roll back either adapter without changing the other’s consumers. Reject incompatible versions safely. Keep independent databases, backups, tests, credentials and deployment. Confirm the ordinary POS and website registration remain usable through a peer outage.
- **Delivery and recovery.** Test same ID and changed content, duplicated and out-of-order messages, lost reply, restart, stopped queues, reconnection, revocation and stale projections. Compare one underlying business effect, contiguous checkpoints and linked history. Measure the [connected timing targets](ark-continuity.md#connection-targets-and-exceptions) with both revisions and a common clock.

For each gate record **ID, both commit SHAs, environment, outlet scope, role, UTC time, screen and prompt or trigger, expected and observed results, redacted evidence link, status, reviewer and next action**. Use pass, fail, pending, blocked or inapplicable with reason. The Step 1 document check requires no runtime exercise. A missing observation stays pending. Attach independent release decisions to their evidence. If the two copies disagree, stop the affected handoff and reconcile against the owning record.

## Delivery order and review

Keep one approved brief at a time in each repository. Document and verify shared changes together before coding them. Keep `ark-continuity.md`, `ark-sync-v1.md`, `ark-launch.md` and the independent [SMS-01 contract](sms-01-contract.md) identical across the two documentation directories. A private implementation change that passes the agreed contract should ship independently. Preserve prior [30–31 December evidence and delivery history](https://github.com/parmarkm/aurvenik/blob/162246e3993f7e535b79343f4e0162c576c9cda6/docs/11-integrations/ark-launch.md#delivery-order-and-review). The earlier target and sequencing are superseded.

## ARK by Nu’Ark · Identity update · 1 January 2027

**Artisan Rewards & Kinship.** The original naming decision and ARK-01–07 identifiers remain. The current [ownership rules](ark-continuity.md#ownership) settle the earlier issuer conflict. Support both literal ID formats. Nu’Ark issues and retires personal cards. Aurvenik alone determines a commercial benefit. Preserve existing terms and historic records. The former six-month example has no role in R02.

## Where SMS-01 fits

The [SMS-01 agreement](sms-01-contract.md) remains a separate workstream. W01–W03 isolated results, subsequent website registration and any provider evidence keep their own scope. Verify the current website release before changing delivery. Never infer device access from OTP or SMS delivery. A counter identity read cannot send a message. No SMS, new recipient, provider switch or setting change is authorized here.

| Planned checkpoint | Scope and evidence | Stop |
| --- | --- | --- |
| Historical Nu’Ark rehearsal plan after W03 | SMS-01-W04 through W07 use isolated fixtures. Prove provider independence, recipient controls, one-time verification, redaction, prompt parity and rollback. | Keep real delivery disabled in fixtures. Record every blocked check. |
| Nu’Ark real-message test | Only after separate approval of the account, route, isolated build, allowlisted recipient and spend. W08 compares acceptance, actual delivery and human verification. | Disable sending after the test. ARK-02 may use fictional verified fixtures earlier. A simulated pass cannot establish real registration. |
| Aurvenik after local ARK-01 and separate approval | SMS-01-A01 through A04 use local fixtures. A05 requires both approved read interfaces and delegated Owner authority. Correlate a synthetic attempt without sending another message. | Verify the existing P07 workflow and ordinary checkout. Report any missing hosted evidence. No local provider credentials. |

## Demonstration the Owner should see

Walk through V1-01–09 on a separately approved staging pair. Register and link fictional adults, save a card, disconnect, quote and pay once, reconnect, check the exact award, release the presenter, reverse against the original wallet and compare Night Close. Show what a family member cannot see. After separate approval demonstrate V1-10 recovery. No part of this sale demonstration belongs to Step 2.

## Release decision

Integration is ready for independent development when both sides have passed the applicable joint cases, including authorized recovery, without shared implementation changes. Keep a tested compatibility window, independent backup restore, key revocation and rollback. Require Owner sign-off on unresolved exceptions and block release on missing required evidence.

Go-live requires a separate decision covering the café Qbit W55, scanner and receipt printer, staff permissions, privacy and legal review, verified registration, billing and payment controls, approved terms, safe offline limits and reconciled opening balances. Keep the Mac for development. No redemption, imported bills, physical cards, direct web orders, marketplace work or public change follows from this step. Keep the current site and ordinary POS running if a gate fails.
