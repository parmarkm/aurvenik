# ARK · Membership at the café and on nuark.in

2 January 2027 · Step 1 · [Joint acceptance checklist](ark-launch.md#joint-acceptance-checklist) · [Exchange contract](ark-sync-v1.md#exchange-contract)

**Nu’Ark issues the card. Aurvenik decides what happens on a bill.** This is the agreed operating design. Today the registered Mac can request a read-only identity check. Its result always has `checkout: false`. A successful real-card check is still outstanding. OB-03E remains on hold. No approval here for business traffic, live benefits, deployment or migration.

## Ownership

Keep one writer for each fact. The receiving application stores only its permitted view, the source revision and the time confirmed. While disconnected distinguish pending changes from confirmed facts. Never merge by name, card suffix, phone similarity or latest wall-clock time.

| Authoritative writer | Facts and decisions | Consumer and limit |
| --- | --- | --- |
| Nu’Ark Accounts | Registration, adult and phone verification, OTP challenge, sign-in, terms and consent evidence, privacy choices, account status and closure | Aurvenik Membership imports permitted status and references. Delivery providers report delivery only. P07 customer OTP, staff roles and marketing remain independent. |
| Nu’Ark Membership | Stable person reference, individual member IDs, card design, issue, replacement and retirement, profile facts and withdrawals | Aurvenik keeps a protected lookup index and invalidates superseded credentials. It cannot issue, reactivate or merge Nu’Ark identities. |
| Nu’Ark Family | Invitation, acceptance, link interval, release, family revision, sharing permissions and current primary person | Aurvenik resolves the primary person to its own wallet. A family change affects future sales. Neither app moves previous rewards or reveals another adult’s purchases. |
| Aurvenik Membership and Discounts | Membership binds confirmed facts to the presenter and owns monthly allowance usage and the pending reward request journal. Discounts owns versioned R02 policy, tiers, eligible products, quote and allocation. | Nu’Ark can explain the published policy and show profile estimates. Only confirmed Aurvenik projections may show commercial entitlement or remaining allowance. |
| Aurvenik Billing, Tender, Stock and Books | Billing owns receipts, tax and linked credits. Tender records payment and payout. Stock owns movement. Only Books journals. | Nu’Ark receives authorized receipt history for the presenting person. No payment instruction, fiscal document writer or stock operation crosses this interface. |
| Aurvenik Rewards | Wallet identity, original beneficiary, exact Crumbs ledger, fractional balance, bonus, reversals and posting revision | Nu’Ark shows authorized balances and family totals with an as-of time. No direct website reward, redemption, correction or manual balance writes for integrated accounts. |
| Aurvenik Close | Outlet interval, financial close, comparison result, exceptions and signed history | Nu’Ark supplies immutable comparison evidence from its own records. A retry appends a result without rewriting a signed close. |

Each app owns its storage, encryption, retention controls, credentials, audit, runtime, release and adapter. No shared database, private imports, mandatory model call or synchronous website write on the payment path. Before any cutover reconcile existing identities, policy promises and balances against a signed opening position. Quarantine collisions and unexplained differences. Disable competing site financial writers server-side, including staff routes and retries. Leave Nu’Ark identity issuance enabled. A rollback suspends exchange, preserves queues and restores a compatible reader. Never switch financial authority back automatically.

## What each stage must prove

Follow the [joint checklist](ark-launch.md#joint-acceptance-checklist) and [V1-01 through V1-10](ark-sync-v1.md#shared-examples-for-acceptance) in both repositories. Isolated fixtures, connected staging, the single read-only lookup and live authorization are separate evidence. Keep each application’s own regression checks.

## At registration and at the counter

1. **Register at Nu’Ark.** Use the current website verification and consent flow. Save the confirmed identity, card and delivery obligation durably before success. A pending application confers no benefit. A confirmed card may show **Counter update pending** while Aurvenik is offline. Recover the same identity on retries. Aurvenik acknowledges adoption and never approves website registration.
2. **Present a digital card.** QR, Code 128 and manual entry carry one complete literal ID. Support `NUARK-` plus 6–8 uppercase alphanumerics or the earlier 16 uppercase hex digits. Never truncate, pad or replace a legacy ID to make it fit. Accept exact verified Indian mobile through the private form only. A saved card identifies a person. It cannot grant sign-in, redemption, payment or a rate. Defer physical cards and wallet passes.
3. **Verify privately.** Offer walk-in service first. Obtain permission from the adult, compare the masked result with them and clear the check on dismissal, loss of access, expiry, switch or sale. No automatic customer creation, marketing consent or disclosure to another adult. The [current lookup](ark-sync-v1.md#counter-lookup) ends here. Later offline service requires separately approved local evidence.
4. **Manage a family at Nu’Ark.** Each adult verifies and accepts for themselves. A pending invitation has no effect. The primary confirms an ordinary release. Preserve the independent route for withdrawal, misuse and closure. Import one confirmed change including any retired and replacement card. Preserve the person across reissue. Close the old link interval, invalidate affected quotes and use the new beneficiary only for subsequent eligible sales. Never reset an existing wallet’s allowance.
5. **Quote at Aurvenik.** Use one card and one offer per bill. Bind the quote to actor, outlet, presenter, family, original beneficiary, items, policy, allowance revision, month and validity. Display exclusions, savings, tax and amount due before payment. Recheck all inputs at confirmation. Serialize competing claims on the same remaining allowance. A stale quote requires fresh review. No extra supervisor approval for an ordinary authorized sale.
6. **Earn only after authorization.** Persist the settled bill and pending reward request together locally. Require the applicable fiscal evidence before posting. Show **Reward pending** separately from **Posted locally, web update pending**. Reprint from saved facts. Reverse only the original allocation and beneficiary, even after release. Redemption, imported bills and website ordering stay outside this approval.

### R02 calculation shared by the examples

Use the [R02 customer preview](https://github.com/parmarkm/nuark/blob/93d3cc5f650c030342c777c8e05dc3a1b69d67a1/horizons/ARK-card-terms-v3.md) for the story and the [qualification examples](https://github.com/parmarkm/nuark/blob/93d3cc5f650c030342c777c8e05dc3a1b69d67a1/horizons/ARK-linked-cards-plan.md) for test inputs. These rules replace the historical six-month opening code. Neither a profile read nor this design activates a live offer.

- Active membership gives 10% lifetime on product subtotal before tax. Profile adds 0.5 percentage points each for a permitted birthday and anniversary and 1 for a confirmed linked adult, each once. Apply the higher of profile and qualifying tier. Only eligible lines get the uplift. Limit that extra saving to ₹200 per primary wallet per calendar month in Asia/Kolkata. No carryover of unused allowance.
- Use previous month’s eligible net and distinct days reaching ₹200 across the wallet. ₹1,500/3 days, ₹3,000/5, ₹5,000/7 and ₹8,000/10 yield 13%, 15%, 17.5% and 20%. Corresponding bonuses on new base Crumbs are 5%, 10%, 15% and 25%. Any bonus or rate above 15% requires two qualifying adults with ₹500 each who remain continuously linked. Otherwise cap the tier at 15% and award no bonus.
- Round the lifetime pool and eligible uplift separately half up to paise. Allocate each by largest remainder, ties by ascending stable product ID, one pricing line per product. Use that same key in both adapters. Preserve original line allocations and returnable quantities for corrections.
- Earn one base Crumb per ₹50 eligible net after savings, before tax and fees. Store exact units, including fractional base and bonus, and display two decimals. Never add a separate rupee carry to the exact balance. A same-month refund restores only its original uplift. A later refund never reopens the old allowance. Review effects on qualification without repricing paid bills.

## Connection targets and exceptions

| Event | Measurable target while connected |
| --- | --- |
| Verified registration | At least 95% of eligible requests within five seconds from durable website acceptance to both a readable digital card on nuark.in and confirmed availability in Aurvenik. |
| Verified family addition or authorized release | Within five seconds from a complete accepted request to the confirmed family revision being visible on both sides. |
| Discount | Recalculate locally on confirmation. Invalidate affected quotes immediately and publish the updated entitlement with the confirmed change. |
| Rewards | Within five seconds from paid local commit to the confirmed website wallet update. |
| Reconnection | Start recovery automatically on the first successful authenticated contact. No operator action or nightly batch is required. |

Measure with the same request or event reference at both ends. Record the workload, sample count, clock agreement, elapsed time, misses and slowest case. Include timeouts and retries from connected starts. Report disconnected submissions, conflicts and manual reviews separately, with age and time to recovery. Acknowledging a queue entry alone cannot pass the timing test. Measure these targets in staging before claiming performance.

| Condition | What staff and customers see |
| --- | --- |
| Website or café internet unavailable | Continue local lookup, calculation, billing and earning for confirmed eligible accounts. Store undelivered events durably through restart. Reconnection republishes each outcome without another sale. |
| Aurvenik unavailable | Nu’Ark may capture a verified request if its own services are available. Commit the authoritative card or family change when verified. Show counter delivery pending and keep financial views dated. No temporary identity or promised checkout rate. |
| Unknown member, ambiguous match, invalid policy or unreliable local clock | Never guess a percentage, extend an offer or link a wallet by name. Show the issue and refer for authorized review. Preserve walk-in checkout. No silent reassignment of an earlier bill. |
| Bad credentials, conflicting versions or repeated failure | Quarantine the affected operation and dependent updates, preserve their identifiers and alert the Owner. Continue unrelated work safely. Retry transient failures with bounded backoff. Require fresh authentication and an audited resolution for a conflict. |

**Offline eligibility is a later gate.** Require a complete confirmed local record, valid lookup permission, current policy, one authorized allowance writer and a reliable clock. The earliest of source validity, approved maximum local age, policy end, month rollover and quote expiry bounds use. Missing bounds, gaps, disputed links, known withdrawal or suspension block the benefit immediately. Recheck on reconnect and apply urgent blocks before new quotes. A remote change cannot be known while disconnected. Require Owner approval of age limits, urgent blocking and conflict handling before offline release. Keep ordinary walk-in checkout available. Only a separately approved billing fallback may issue receipts when the POS fails.

## Night Close

ARK-06 adds a **Membership reconciliation** section to every outlet close. Use the existing trading-day window, including its saved cutoff and close revision. Capture each side’s last contiguous acknowledged position and latest published position in both directions. Compare the same period and confirmed records. List later activity and unacknowledged work separately. A matching total alone never establishes agreement.

| Report line | Required comparison |
| --- | --- |
| Members and family | Active member and card counts, new requests, activations, duplicate or missing IDs, family additions, releases, primary wallet and revision. Explain pending registrations separately. |
| Benefits and bills | Policy, month and eligibility revisions, original receipt, presenting member, beneficiary, applied policy, eligible net, discount and any stacked or missing discount. |
| Wallet | Opening units, earned and reversed base and bonus units, closing units, allowance movements and ledger revision. Match each original and correction to the website’s confirmed record. |
| Delivery and exceptions | Pending, rejected, duplicate, missing and out-of-order records per direction, age of oldest item, last successful contact, last complete comparison and retry status. |

Show Aurvenik value, Nu’Ark value and difference per line. For each exception provide masked member and receipt references where applicable, source, event ID, expected and actual values, reason, owner and next action. Restricted drill-down requires authorization. Record each comparison with its cutoff, operator or automatic trigger, time and outcome.

- **Matched** requires both sides to have provided complete evidence through the cutoff with no unresolved difference.
- **Membership reconciliation pending** means one side is unavailable or evidence is incomplete. Show **Unknown** for unavailable figures. Allow the ordinary financial close to proceed if its existing checks pass. Preserve stock counts, payment checks, two-person sign-off and late-sale recount requirements.
- **Discrepancy** identifies a confirmed mismatch. Keep any additional pending items visible. Pause affected postings, investigate and compare again. Never manufacture an adjustment to make totals match.

On reconnect run the comparison again for the original window. Append a linked result and resolution history without rewriting the signed close. A genuine late sale still follows the existing financial recount procedure.

**Practice example.** On a fictional ₹1,000 eligible bill at 13%, the discount is ₹130. The ₹870 net earns 17.40 Crumbs with no bonus from a zero opening balance. Disconnect before delivery. Night Close records the pending reference. On recovery the website must show the same 870,000,000 units once. If the website instead reports 16 after acknowledging the event, flag that receipt for review even if another wallet offsets the difference.

**Illustrative outlet report** · Fictional receipt R-0042 · Primary wallet ending 7P · Same trading cutoff. Only the last two rows have remote evidence.

| Comparison | Aurvenik | Nu’Ark | Local less website | Status and next action |
| --- | --- | --- | --- | --- |
| Earned Crumbs at close during outage | 17.40 | Unknown | Unknown | Membership reconciliation pending. Retry automatically. |
| After delivery, if a mismatch is confirmed | 17.40 | 16.00 | +1.40 | Discrepancy. Owner checks the original event and beneficiary. Never add an arbitrary point. |
| After the confirmed view has been repaired | 17.40 | 17.40 | 0 | Verify the same bill, beneficiary and exact units. Append the result. |

## Owner recovery and AI access

Planned controls use **Aurvenik → Administration → Integration → Nu’Ark**. Human and AI entry points share the same typed operation, scope, validation and audit. The Owner role is required for manual sync and recovery. A website tester cannot operate the local controls.

| Stage and screen | Example prompt | Result |
| --- | --- | --- |
| ARK-01 · Connection status | “Show membership sync health.” | `readSyncStatus` shows last contact and known pending count, or unknown. The website trial uses a simulated device. |
| ARK-02 · Pending requests and Sync now | “Which registrations are waiting?” or “Prepare a sync now.” | `reviewEnrollment` shows age and last result. `reviewSync` previews outstanding work. After explicit Owner confirmation, `runSync` wakes the ordinary worker from its saved position. |
| ARK-03 · Family review | “Review the selected family change.” | `reviewFamilyChange` checks the confirmed revision without creating a website link. |
| ARK-04 · Member and review | “Find a member for this order.” or “Show this order’s member discount.” | `reviewCounterMember` opens private comparison. `reviewMemberDiscount` uses authorized local evidence. The model supplies no rate. |
| ARK-05 · Pending events | “Which rewards are still waiting for delivery?” | `readRewardStatus` lists masked references and distinguishes local processing from web delivery. |
| ARK-06 · Night Close | “Show yesterday’s membership discrepancies.” | `readMembershipClose` reads the authorized report. `compareMembershipClose` compares the selected cutoff without changing financial records. |
| ARK-07 · Retry failed transactions | “Prepare a retry of the failed updates.” | Preview eligible failures by direction and event. Send only the confirmed selection. Keep conflicts separate. |
| ARK-07 · Resync individual member | “Prepare a resync for the selected member.” | Resolve one exact record in the authorized UI. Compare revisions and propose only missing requests or confirmed snapshots. |
| ARK-07 · Full reconciliation and history | “Compare all membership records.” or “Show the last recovery run.” | Review a bounded, resumable comparison by outlet. Show differences first. Review and approve repairs separately. `readSyncHistory` shows prior runs and outcomes. |

The Owner checks the preview, reason and scope before any manual recovery. Recheck role, outlet and versions at confirmation. Cancel or stale review makes no change. Log the run ID, actor, time, scope, original references, outcome and remaining exceptions. A retry resumes the same run. Overlapping manual and automatic attempts must produce one business effect. A fresh intentional run may find no work. Never reset a cursor blindly, overwrite a newer record, replay checkout or credit points a second time.

Nu’Ark’s member screens and guided prompts use the same account, consent and family operations. “Help me link an adult” opens the private invitation flow. “Show my rewards” reads the permitted projection and its update time. “Find a member” opens the cashier’s private form. “Explain this saving” uses the authorized quote. Only a committed eligible sale or confirmed correction can trigger `applyPaidSale` or `applySaleCorrection`. The prompt can review the same authorized result. No model sees the identity, proofs or private ledger. An authorized background worker can flag stale queues or mismatched receipts through the same status reads. The model may explain redacted reason codes. It cannot resolve a conflict or schedule privileged repairs.

Every business feature also needs its own permitted screen and prompt, including the future website order channel. Enforce the same role, outlet, session, object ownership and evidence revision in the server operation on every request and confirmation. Keep sensitive identifiers in the authorized application. No direct model access to storage, OTP, keys or payments. Test both directions of handoff, denial and manual operation with AI offline. Only people confirm consequential actions.

## Future direct orders on nuark.in

Plan the website as an independent first-party order channel. Use the same documented order intake operations as other channels, with a separate website adapter. Neither Zomato nor Swiggy access is a prerequisite. Preserve the verification of each channel independently.

- Aurvenik publishes a versioned catalogue of products, descriptions, images, variants, prices, sellable availability, preparation and delivery estimates, cake options and applicable membership benefits. The website retains a dated copy for browsing during an outage.
- Nu’Ark captures one order reference and selected versions. Show **Pending confirmation** while the POS is unavailable. Recheck price, availability, benefit and fulfilment slot, reserve stock once and obtain customer agreement to changes before confirming or capturing payment.
- Publish the decision, fulfilment status and permitted purchase history. Repeated submissions must recover the same order and reservation. Cancellation and correction follow the owning modules. Confirm one paid order earns once. Require a dedicated brief for checkout, payment recovery and fulfilment before enabling this channel.

Aurvenik is the only planned POS on the single café Qbit W55. Only a settled, authorized Aurvenik sale can originate integrated earnings. No imported receipt or practice sale qualifies. Keep the development laptop isolated. If the release gates fail, defer activation for Owner review.
