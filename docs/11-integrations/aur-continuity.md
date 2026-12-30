# AUR · Membership at the café and on nuark.in

30 December 2026 · Operating requirements for review · [Delivery plan](aur-launch.md) · [Interface and test cases](aur-sync-v1.md)

**The cashier can serve a confirmed member when nuark.in or the café internet is down.** After a paid bill the primary member earns once. The website catches up automatically. When the counter is unavailable, the website accepts verified requests and shows what is still pending.

These are planned behaviours. Today the two applications operate independently. The Owner has authorized OB-02B and private website AUR-01 in parallel. AUR-01 proves only device identity, an empty pull and a status read. No change to live service, card issuance or billing is authorized.

## What each stage must prove

| Stage | Review scope | Shared practice cases |
| --- | --- | --- |
| AUR-01 | Test identity, empty pull and status. No real member traffic. | [Empty pull](aur-sync-v1.md#aur-01--empty-pull-for-owner-review) and applicable authentication checks in V1-05 |
| AUR-02–03 | Deliver registrations, issue digital cards, confirm family changes and offer basic Owner sync. | V1-01, V1-02, V1-06 and the initial Sync now check in V1-10 |
| AUR-04–05 | Quote and earn during an outage. Publish once after reconnect. | V1-03, V1-05, V1-07 and V1-08 |
| AUR-06 | Reverse the original credit and reconcile Night Close. Stop for Owner review. | V1-04, V1-05 and V1-09 |
| AUR-07 | After separate approval, prove advanced recovery before release. | V1-10 in full and regression of prior cases |

All [shared cases](aur-sync-v1.md#shared-examples-for-acceptance) are pending. Preserve each application's own acceptance checks as well. Future website orders need independent approval and tests.

## Who decides each fact

Both systems must agree on the last confirmed version of every shared fact after delivery. While disconnected, show the last update time and any pending changes. Keep only the minimum data needed by each side. Never copy whole databases, share credentials or resolve a conflict by choosing the latest wall-clock timestamp.

| Business fact | Authority | What the other side receives |
| --- | --- | --- |
| Website sign-in, phone verification and consent | Nu’Ark verifies the person and records the request, timestamps and notice version. | Aurvenik receives the verified reference and permitted fields. OTPs, login secrets and raw proofs stay out of sync. |
| Identity, member status, family and beneficiary | Aurvenik Membership issues the permanent ID and confirms the relationship and primary wallet. | Nu’Ark displays the permitted profile and individual digital card after confirmation. Profile and family changes remain requests until accepted. |
| Offer and expiry | Aurvenik Discounts owns the rate, rules, effective dates and eligibility. | Nu’Ark shows the confirmed rate, validity and shared opening code where eligible. A proposed change to the bar is labelled as an estimate. |
| Bill, payment, correction and rewards | Aurvenik Billing and Tender own the paid bill. Rewards owns Crumbs, carry and adjustments. | Nu’Ark shows authorized purchase history and confirmed wallet revisions. The web staff desk cannot independently post or reverse integrated rewards. |
| Future catalogue, stock and orders | Aurvenik owns products, prices, reservations and fulfilment. Nu’Ark owns the customer's submitted order request. | The site receives published availability, order decisions and progress. The counter receives one request per website order. |

In integrated mode disable the website’s standalone member issuance, offer calculation and purchase, redemption and reversal writes for integrated accounts at the server. Prove the separation before enabling any integrated member. Keep standalone tests isolated. Never auto-merge overlapping records.

## At registration and at the counter

1. **Register.** Nu’Ark verifies each supplied mobile and saves the application before showing **Pending activation**. Keep submission, verified registration and confirmation times separately. Send the verified request for processing immediately. Aurvenik initiates frequent outbound requests over authenticated HTTPS. No inbound café port is required. Resume from the last acknowledged position after interruption.
2. **Activate.** Aurvenik resolves duplicates or flags a conflict. One accepted application produces one permanent member ID with a NUARK prefix and 6–8 alphanumeric characters. Publish the confirmed card once. A member can start passwordless sign-in by ID or phone, with OTP to the verified mobile. A counter lookup never grants account access.
3. **Present a digital card.** Give each eligible person a separate card, saveable on a phone for offline presentation. Its QR code and barcode identify the same member. Include a readable ID for manual entry. Exclude phone, date of birth, discount authority and wallet data from the scan. If the phone or site is unavailable, look up the exact member ID or verified mobile locally. A scan or saved image cannot authorize payment or redemption. No physical card production at launch. Later physical cards and optional Apple Wallet or Google Wallet passes reuse the identity.
4. **Manage a family.** A verified relative accepts the invitation and has their own login. Only the primary member starts an ordinary release. Preserve the separate privacy and withdrawal process. Apply the new family revision only after confirmation. Each person’s opening period starts at their own verified registration instant, including delayed activations. A family edit never restarts it.
5. **Quote at the till.** Use the current confirmed local member status, family revision, applicable policy, sale time and basket. One bill, one card, one discount. The family shares the opening code. Each eligible person receives the current family rate until their own six-calendar-month boundary in India. At the boundary the opening code disappears for that person and the lifetime rate becomes 10%. A disconnected website may hide an expired code using its confirmed expiry. It cannot extend the offer. Recheck at payment if an edit, expiry or revision invalidated the quote.
6. **Earn.** Persist the paid sale and its pending reward event together locally. Credit the primary wallet recorded on the sale once, then publish the resulting balance. Show **Reward pending** if local processing has not finished. Distinguish a posted local award awaiting web delivery from an unposted award. A pending payment earns nothing. Reverse against the original beneficiary even after a family change. Redemption stays disabled until a separate approved authorization and recovery workflow exists.

## Connection targets and exceptions

| Event | Measurable target while connected |
| --- | --- |
| Verified registration | At least 95% of eligible requests within five seconds from durable website acceptance to the confirmed digital card being readable on nuark.in. |
| Verified family addition or authorized release | Within five seconds from a complete accepted request to the confirmed family revision being visible on both sides. |
| Discount | Recalculate locally on confirmation. Invalidate affected quotes immediately and publish the updated entitlement with the confirmed change. |
| Rewards | Within five seconds from paid local commit to the confirmed website wallet update. |
| Reconnection | Start recovery automatically on the first successful authenticated contact. No operator action or nightly batch is required. |

Measure with the same request or event reference at both ends. Record the workload, sample count, clock agreement, elapsed time, misses and slowest case. Include timeouts and retries from connected starts. Report disconnected submissions, conflicts and manual reviews separately, with age and time to recovery. Acknowledging a queue entry alone cannot pass the timing test. Measure these targets in staging before claiming performance.

| Condition | What staff and customers see |
| --- | --- |
| Website or café internet unavailable | Continue local lookup, calculation, billing and earning for confirmed eligible accounts. Store undelivered events durably through restart. Reconnection republishes each outcome without another sale. |
| Aurvenik unavailable | Nu’Ark may capture a verified request if its own services are available. Show pending activation or change, retain the last confirmed view and timestamp. Do not issue a temporary active ID or promise an unconfirmed benefit. |
| Unknown member, ambiguous match, invalid policy or unreliable local clock | Never guess a percentage, extend an offer or link a wallet by name. Show the issue and refer for authorized review. Preserve walk-in checkout. No silent reassignment of an earlier bill. |
| Bad credentials, conflicting versions or repeated failure | Quarantine the affected operation and dependent updates, preserve their identifiers and alert the Owner. Continue unrelated work safely. Retry transient failures with bounded backoff. Require fresh authentication and an audited resolution for a conflict. |

The last confirmed local change remains effective during a simple outage. A known suspension or release must be respected. A request still waiting on the other system cannot be assumed to have arrived. Before live use agree the maximum safe age of eligibility data, any urgent blocking process, month-end expiry examples and exception handling. No automatic fallback to a guessed discount. If the POS itself fails, only the separately approved billing fallback may issue receipts.

## Night Close

AUR-06 adds a **Membership reconciliation** section to every outlet close. Use the existing trading-day window, including its saved cutoff and close revision. Capture each side’s last contiguous acknowledged position and latest published position in both directions. Compare the same period and confirmed records. List later activity and unacknowledged work separately. A matching total alone never establishes agreement.

| Report line | Required comparison |
| --- | --- |
| Members and family | Active member and card counts, new requests, activations, duplicate or missing IDs, family additions, releases, primary wallet and revision. Explain pending registrations separately. |
| Benefits and bills | Rate and expiry revisions, original receipt, presenting member, beneficiary, applied policy, eligible net, discount and any stacked or missing discount. |
| Wallet | Opening balance and carry, earned and reversed Crumbs, carry changes, closing balance and ledger revision. Match each original and correction to the website’s confirmed record. |
| Delivery and exceptions | Pending, rejected, duplicate, missing and out-of-order records per direction, age of oldest item, last successful contact, last complete comparison and retry status. |

Show Aurvenik value, Nu’Ark value and difference per line. For each exception provide masked member and receipt references where applicable, source, event ID, expected and actual values, reason, owner and next action. Restricted drill-down requires authorization. Record each comparison with its cutoff, operator or automatic trigger, time and outcome.

- **Matched** requires both sides to have provided complete evidence through the cutoff with no unresolved difference.
- **Membership reconciliation pending** means one side is unavailable or evidence is incomplete. Show **Unknown** for unavailable figures. Allow the ordinary financial close to proceed if its existing checks pass. Preserve stock counts, payment checks, two-person sign-off and late-sale recount requirements.
- **Discrepancy** identifies a confirmed mismatch. Keep any additional pending items visible. Pause affected postings, investigate and compare again. Never manufacture an adjustment to make totals match.

On reconnect run the comparison again for the original window. Append a linked result and resolution history without rewriting the signed close. A genuine late sale still follows the existing financial recount procedure.

**Practice example.** On a fictional ₹1,000 eligible bill at 13%, the discount is ₹130. The ₹870 net earns 17 Crumbs with ₹20 carry from a zero opening balance. Disconnect before delivery. Night Close records the pending reference. On recovery the website must show the same 17 and ₹20 once. If the website instead reports 16 after acknowledging the event, flag that receipt for review even if another wallet offsets the difference.

**Illustrative outlet report** · Fictional receipt R-0042 · Primary wallet ending 7P · Same trading cutoff. Only the last two rows have remote evidence.

| Comparison | Aurvenik | Nu’Ark | Local less website | Status and next action |
| --- | --- | --- | --- | --- |
| Earned Crumbs at close during outage | 17 | Unknown | Unknown | Membership reconciliation pending. Retry automatically. |
| After delivery, if a mismatch is confirmed | 17 | 16 | +1 | Discrepancy. Owner checks the original event and beneficiary. Never add an arbitrary point. |
| After the confirmed view has been repaired | 17 | 17 | 0 | Verify the same bill, beneficiary and ₹20 carry. Append the result. |

## Owner recovery and AI access

Use **Aurvenik → Administration → Integration → Nu’Ark**. Human and AI entry points share the same typed operation, scope, validation and audit. The Owner role is required for manual sync and recovery. A website tester cannot operate the local controls.

| Stage and screen | Example prompt | Result |
| --- | --- | --- |
| AUR-01 · Connection status | “Show membership sync health.” | `readSyncStatus` shows last contact and known pending count, or unknown. The website trial uses a simulated device. |
| AUR-02 · Pending requests and Sync now | “Which registrations are waiting?” or “Prepare a sync now.” | Show age and last result. `reviewSync` previews outstanding work. After explicit Owner confirmation, `runSync` wakes the ordinary worker from its saved position. |
| AUR-05 · Pending events | “Which rewards are still waiting for delivery?” | List affected references and distinguish local processing from web delivery. |
| AUR-06 · Night Close | “Show yesterday’s membership discrepancies.” | `readMembershipClose` reads the authorized report. `compareMembershipClose` compares the selected cutoff without changing financial records. |
| AUR-07 · Retry failed transactions | “Prepare a retry of the failed updates.” | Preview eligible failures by direction and event. Send only the confirmed selection. Keep conflicts separate. |
| AUR-07 · Resync individual member | “Prepare a resync for member NUARK-A7K92P.” | Resolve one exact record in the authorized UI. Compare revisions and propose only missing requests or confirmed snapshots. |
| AUR-07 · Full reconciliation and history | “Compare all membership records.” or “Show the last recovery run.” | Review a bounded, resumable comparison by outlet. Show differences first. Review and approve repairs separately. `readSyncHistory` shows prior runs and outcomes. |

The Owner checks the preview, reason and scope before any manual recovery. Recheck role, outlet and versions at confirmation. Cancel or stale review makes no change. Log the run ID, actor, time, scope, original references, outcome and remaining exceptions. A retry resumes the same run. Overlapping manual and automatic attempts must produce one business effect. A fresh intentional run may find no work. Never reset a cursor blindly, overwrite a newer record, replay checkout or credit points a second time.

Every business feature also needs its own permitted screen and prompt, including the future website order channel. Keep sensitive identifiers in the authorized application. No direct model access to storage, OTP, keys or payments. Test both directions of handoff, denial and manual operation with AI offline. Only people confirm consequential actions.

## Future direct orders on nuark.in

Plan the website as an independent first-party order channel. Use the same documented order intake operations as other channels, with a separate website adapter. Neither Zomato nor Swiggy access is a prerequisite. Preserve the verification of each channel independently.

- Aurvenik publishes a versioned catalogue of products, descriptions, images, variants, prices, sellable availability, preparation and delivery estimates, cake options and applicable membership benefits. The website retains a dated copy for browsing during an outage.
- Nu’Ark captures one order reference and selected versions. Show **Pending confirmation** while the POS is unavailable. Recheck price, availability, benefit and fulfilment slot, reserve stock once and obtain customer agreement to changes before confirming or capturing payment.
- Publish the decision, fulfilment status and permitted purchase history. Repeated submissions must recover the same order and reservation. Cancellation and correction follow the owning modules. Confirm one paid order earns once. Require a dedicated brief for checkout, payment recovery and fulfilment before enabling this channel.

No additional café computer is assumed. During the transition Petpooja alone issues real bills. Aurvenik practice receipts never award real points. Any interim receipt intake needs separate approval, proof of settlement and reconciliation against the original reference without another bill.
