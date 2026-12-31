# P10 delivery plan · Ordering and billing

[P10 phase brief](../16-tasks/foundation/P10.md) · [Development roadmap](development.md#phase-numbering-after-p09) · [Current handoff](../18-progress/current-status.md) · [Operating rules](../00-index/nuark-operational-decisions.md) · [OB-01 baseline audit](../18-progress/ob01-ordering-billing-audit.md)

**31 December 2026 · Current priority.** Finish [Aurvenik counter billing with Nu’Ark membership](#billing-and-membership-at-the-counter). The Owner authorized [OB-03A](#ob-03a--review-the-payable-amount) at `a1e3c5c`. [v0.1.110 practice results](#v01110-practice-review) are recorded here alongside the original acceptance criteria. The Owner authorized [OB-03B identification](#ob-03b--identify-and-verify-a-member) at `ec1587a`. See the [v0.1.111 verification results](#v01111-practice-review) and the [v0.1.112 prompt correction](#ob-03b-prompt-compatibility-correction). [Decision 017](../17-decisions/017-aur-counter.md#current-authorization) records the scope.

**30 December 2026.** The Owner moved ordering and billing, including Zomato and Swiggy, to the top of the delivery queue after v0.1.104. P10 draws on the existing P08, P08-A and P09 foundations. Remaining P09 work keeps its existing task and release history. The current release has a practice counter, saved carts and kitchen tickets, sales documents, tenders, advances and pre-order refunds. Billing can label an order as Zomato or Swiggy. Automated intake and marketplace settlement are pending. The UPI QR uses Aurvenik’s built-in practice simulator.

**Later update · 30 December.** [Decision 017](../17-decisions/017-aur-counter.md) records the implementation pause in `f8f3521`. The [first pair](../11-integrations/aur-launch.md) passed independently. The Owner requested documentation of [membership continuity](../11-integrations/aur-continuity.md) and future website orders. The Owner approved OB-02B and private website AUR-01. No deployment is authorized.

## Delivery order

| Order | Deliver | Demonstrate before advancing |
| --- | --- | --- |
| 1 · OB-01 and OB-02 · Baseline | Retain the audit and practice results through OB-02D. Keep menu, recipe, packaging, expiry, reservation, kitchen, hold and pre-order checks in force. | Recheck an edited order, a cancelled ticket and two competing claims for the last unit. Track [remaining order work](#work-queued-after-the-audit) separately. |
| 2 · OB-03 · Current priority | Finish the [local counter sequence](#billing-and-membership-at-the-counter) for café and bakery sales. Use fictional confirmed membership records in isolation. | Match the reviewed amount, settlement, receipt, stock, Books, reward, correction and close. Demonstrate walk-in service alongside member service. Stop for Owner review. |
| 3 · [AUR-01–06](../11-integrations/aur-counter.md) · Later connected checks | After direct billing and separate approval, connect the existing local operations to the agreed exchange in order. | Prove registration, digital cards, family changes, Owner Sync now and continued service through outages. Reconcile one card, one discount, one paid bill, one primary-wallet credit and a reversal at Night Close. Stop for Owner review. |
| 3A · [AUR-07](../11-integrations/aur-counter.md#owner-recovery-controls) · Recovery | After separate approval, add controlled retry, individual resync, full comparison and history through the same screen and AI operations. | Prove safe concurrent retry, audit and resolution of exceptions without replaying payments or rewriting balances. Require this evidence before live membership or step 4. Neither is automatically authorized. |
| 4 · OB-04 · Marketplace workflow | Prove one shared delivery inbox with test orders or authorized manual entry. Map external outlets, items and modifiers to reviewed internal records. Preserve the platform’s order prices, discounts and payment facts and send discrepancies to review. Show accept or reject, prep and ready time, handoff and cancellation with a visible exception queue. Use existing stock, kitchen and Billing operations. | One prepaid test order reserves and consumes stock once through normal operations, even after duplicate delivery or restart. Unknown items and unavailable stock go to review. Cancellation releases eligible reservations and an already prepared item or issued bill follows the existing waste or correction review. Receipt or invoice responsibility follows reviewed rules. Marketplace collections stay outside drawer cash. |
| 5 · OB-05A and OB-05B · Zomato and Swiggy adapters | Resume partner access checks only after explicit approval. Use an approved direct API or supported integration provider based on merchant access and documented capabilities. Connect the first approved channel, prove its lifecycle, then connect the other through the same intake boundary. Verify menu and availability sync, status updates and outage recovery within each channel’s approved capabilities. | Each channel independently passes a partner test order through intake, acceptance, kitchen, ready status, handoff and cancellation. Verify duplicate and out-of-order events, retries, mismatches and reconnection. An authorized manual workflow covers downtime. |
| 6 · OB-06 and OB-07 · Marketplace settlement and pilot | Develop settlement matching with fictional statements after the relevant channel work. Verify each channel’s actual statement format, then match gross order amounts, discounts, fees and their taxes, refunds or adjustments, applicable withholdings and net bank payout. Rehearse one outlet first, then activate each channel separately after its checks pass. | Each channel’s statement matches orders, clearing and bank totals. Duplicate imports post once. Unexplained differences stay open for review. A payout clears the platform receivable and preserves the original sale and cash drawer. |

## Billing and membership at the counter

**Cashier outcome.** Take an ordinary walk-in order or identify a Nu’Ark member, show the saving before taking money, collect the exact balance once and hand over a receipt showing membership and rewards. The Owner approves the policy and both layouts in advance. Routine bills need only the usual cashier confirmation. Only exceptions go for authorized review.

**Starting point in [v0.1.109](../18-progress/ob02d-evidence.md).** [Direct Billing](../../shared/billing/issue.test.ts) accepts line discounts. [POS checkout](../../server/store/checkout.ts) totals menu prices, [automatic issue](../../shared/posBilling/issue.ts) sets discounts to zero and [conversion](../../shared/billing/orders.ts) rejects a new discount on a paid receipt. [Saved sales](../../shared/contracts.ts) carry no membership or reward print facts. Changing the printed total alone would leave payment, tax and Books inconsistent.

Use the existing [module boundaries](../17-decisions/013-module-boundaries.md) and [membership rules](../11-integrations/aur-counter.md). Each row is a separate outcome, in order. OB-03A and OB-03B passed in practice. The Owner authorized [OB-03C](#ob-03c--review-a-member-discount) as the next local step. Use the same authorized operation from the screen and local assistant. Each brief must prove role and outlet checks, manual use without AI, switching input methods and safe retries. A prompt never supplies a trusted rate, confirms money, writes points or starts the printer.

| P10 step | Operator action and prompt | Evidence required in Aurvenik |
| --- | --- | --- |
| OB-03A · Price | Current order → Review total beside Charge · “Explain this bill.” | [v0.1.110 practice review](#v01110-practice-review). The ordinary checkout amount is unchanged. |
| [OB-03B · Identify](#ob-03b--identify-and-verify-a-member) | Order → Member · “Find a member for this order.” | [Practice review](#v01111-practice-review) · [v0.1.112](#ob-03b-prompt-compatibility-correction). With [permission](../10-modules/26-customers/privacy.md), scan a saved QR or barcode, or privately enter an exact ID or verified mobile. Membership returns the same masked individual and confirmed status locally. Keep the presenting member separate from the primary wallet. Never enrol, merge profiles or opt into marketing at checkout. |
| OB-03C · Apply | Member → Review discount · “Show this order’s member discount.” | The Discounts module supplies one quote bound to the person, family and policy revisions, outlet and basket. Show eligible lines, exclusions, rate, savings and final amount. Changing the card or basket invalidates the quote. Reject stacking. Verify the expiry and refusal cases below. |
| OB-03D · Settle | Charge → Payment · “Review split payment for this bill.” | Recheck the reviewed facts at payment. Match cash, UPI, card or split to the amount due. Save the sale, discount allocation, applicable fiscal issue, stock effects and one durable reward request for an eligible paid bill in the local transaction. Only Books posts journals. Manual conversion preserves the saved values. A lost reply recovers the original result. |
| OB-03E · Earn | Receipt → Rewards · “Show rewards for this receipt.” | Rewards applies the paid event once to the original primary wallet. Keep whole Crumbs and remaining eligible spend for the next award. Test prior carry, a separate second sale, duplicate delivery and restart. An unpaid order, advance alone, failed payment or cancellation before payment earns nothing. |
| OB-03F · Print | Sales → Receipts · “Print receipt 42.” | Verify the [saved member receipt](#member-receipt) on thermal and A4. Only a person starts printing. Reopen after restart and reprint after a policy or family change without another sale or credit. |
| OB-03G · Correct | Corrections → Review · “Review the reversal for this bill.” | Keep the original bill. Link the authorized credit note, actual refund and stock disposition separately. Reverse the original award and carry once even after a family change. With no intervening activity the example wallet returns to zero. Keep partial adjustments under review until their rules are approved. |
| OB-03H · Reconcile | Night Close → Membership · “Show today’s membership differences.” | Trace each receipt and correction to Sales, Books, tax, cash drawer, digital clearing, stock, discounts, rewards and carry. Compare bakery lots and café ingredient and packaging counts. Keep the second signature. Show missing external evidence as pending. A local close cannot certify a connected comparison. |

Preserve walk-ins, held orders, pre-order advances applied once at final billing, wholesale credit, mixed tax restrictions and unpaid cancellations. Verify one deduction for finished outlet stock or one issue of ingredients and packaging for café preparation. Completed-sale refunds and return disposition remain open [billing gaps](../18-progress/ob01-ordering-billing-audit.md#operating-coverage-and-remaining-gaps). Scope partial cases separately. No automatic extension of member benefits to wholesale, advances or delivery partners. Keep prepaid funds separate and redemption disabled.

### OB-03A · Review the payable amount

**Approved practice brief.** An authorized counter operator can see the price breakdown for the current dine-in or takeaway basket, with or without a trusted test discount. Limit this first change to a read-only Billing operation, a narrow counter adapter, review UI, local prompt and tests. Use an injected fictional decision for tests. No live enrolment, offer editor, tender, fiscal serial, reservation change, reward, printing or new storage.

**Implementation boundary · 31 December.** At v0.1.109 Charge can take a payment claim. Put **Review total** alongside it so the cashier can check prices before claiming payment. The manual control and “Explain this bill” use the same local read. Return to the basket to edit or start the existing Charge flow. No added request during ordinary payment. Website work remains excluded.

- **Authority.** Add an optional counter service and strict `POST /api/checkout/total` query. Use the authenticated counter permission (Owner, Café or Barista), current assignment, outlet and active session. Validate the current saved cart command or held revision and contents. A local unsaved basket can be priced from item IDs and quantities at the current menu revision. Reject closed, stale or foreign orders and untrusted prices, rates or multiple discount references.
- **Calculation.** With active POS approval, use Billing’s existing approved item classification, dated GST and preview operations. Show gross, eligible savings, net before tax, tax components, rounding and payable. Block missing coverage or a conflicting rule. With automatic billing off, show menu amounts labelled **GST unavailable**. Never infer a zero rate or apply a discount without sufficient evidence.
- **Discount boundary.** Accept at most one opaque reference. An injected local source resolves a decision for the operator, outlet, basket, menu and policy versions with an expiry. The normal installation has no offer source in this step. For the practice example, round the total saving on eligible inclusive prices to the nearest paisa, half up. Allocate remaining paise by largest remainder, breaking ties by product ID. Excluded lines keep their full prices. This is a test convention pending live policy approval.
- **Repeat and stop.** Identical reads over unchanged inputs return the same reference. An optional previous reference detects stale decisions. Closing the review or receiving a late reply must leave the current order alone. No review result can authorize checkout. All four cases below require evidence before moving on.

**[Counter contract](../../shared/counterTotal.ts).** `reviewCounterTotal` resolves the authenticated operator, outlet, basket revision, menu, applicable billing and tax rules and optional discount reference on the server. The Discounts module decides eligibility. Billing allocates the approved saving to eligible lines and uses the [existing tax calculation](../../modules/tax/index.ts). Return the original amounts, allocated savings, taxable bases, tax components, rounding, payable and review reference, or an actionable reason to stop. Use integer paise and basis points. Neither the caller nor the model sets prices. A review grants no authority to collect.

| Check | Expected result |
| --- | --- |
| OB-03A-01 | Without a discount the original ₹120 coffee and ₹60 loaf total ₹180. Repeating the review or switching from screen to prompt leaves the basket, stock, receipt sequence, ledger and wallet unchanged. |
| OB-03A-02 | Reproduce the [inclusive example](#member-receipt). Add an excluded ₹105 item at the same illustrative rate. Savings stay ₹136.50, payable becomes ₹1,018.50 and eligible net stays ₹870. Test a multi-quantity line with a paise remainder. Allocations must add up exactly. |
| OB-03A-03 | Reject unauthorized or wrong-outlet requests, altered amounts, stacked discounts, expired decisions and stale basket, menu or policy revisions. Recheck after a change. Preserve ordinary checkout when no membership is requested. |
| OB-03A-04 | Compare authorized manual and local prompt results in both directions, including AI unavailable, cancellation and blocked tax coverage. Replacing the discount source must leave Billing callers unchanged. |

**Stop.** Run focused pricing tests, the [counter regression](../00-index/working-agreement.md#3-use-one-demonstration-to-judge-progress), `pnpm build` and `pnpm check:drift`. Record all four results under the [release checklist](../13-testing/release-checklist.md). Do not enable discounted collection through this review alone.

#### v0.1.110 practice review

[Approved brief](https://github.com/parmarkm/aurvenik/commit/fa2a5e4558e6e194941f440f2c5ef458b3f9cf92) · [Module boundaries](../TECHNOLOGY-ARCHITECTURE.md#counter-pricing-before-payment) · [Prompt guide](../07-ai/action-guide.md#counter--pricing)

**Try it.** On an isolated practice installation, sign in as Owner, Café or Barista. Add a Cappuccino and a Sourdough Loaf. On a phone open **View order**. Select **Review total** or use **Ask AI** with “Explain this bill.” Check ₹180 at the original menu prices. The [dialog](../../web/pricing/Review.tsx) shows the included components under an active, approved POS policy. A paused or absent policy shows **GST unavailable**. If coverage is missing on an active policy, have the Owner check the item and dated rule. Split incompatible supplies before trying again.

**Return or recover.** Use Escape or **Back to basket**. Correct the basket or reopen it from Held orders or the current saved cart if another operator changed it. Retry a missed read from **Try again**. After a restart, recover the order first and request a fresh total. **Charge** runs the [existing sale checks](../10-modules/18-pos/sale-readiness.md) independently. A review never starts a payment attempt. If a separate payment is already in progress, recover that attempt before taking money.

| Check | Operation and scope | Observed result in practice |
| --- | --- | --- |
| [OB-03A-01](../../tests/counter-total.test.ts) | [Billing read](../../server/store/billing/totals.ts) for the authorized counter | Repeated and concurrent ₹180 reviews agreed. The basket, holds, stock, material balances, sales, fiscal history and ledger were unchanged. The subsequent ordinary sale received receipt 1 and TI/2026/000001. There is no wallet operation in this read. |
| [OB-03A-02](../../modules/pricing/allocation.test.ts) | [Saving allocation](../../modules/pricing/allocation.ts) and [approved GST preview](../../shared/posBilling/pricing.ts) | The [fictional decision](../../tests/total-fixture.ts) saved ₹136.50 on ₹1,050. The ₹870 base plus ₹21.75 each CGST and SGST gave ₹913.50. With ₹105 excluded, the base became ₹970, eligible net stayed ₹870 and the total was ₹1,018.50. Three ₹10.01 units and a ₹10.03 item shared ₹5.21 as ₹3.90 and ₹1.31 even in reverse order. |
| [OB-03A-03](../../tests/counter-total-api.test.ts) | [Session and role](../../server/counterTotal.ts), [current basket](../../server/store/counterBasket.ts) and [decision validation](../../server/store/billing/discount.ts) | Missing or ended session, wrong role, outlet or cart owner, changed hold, menu, policy, expired decision, stacked references and caller prices were rejected. A pricing reference could not clear payment. An exempt line was distinguishable from missing GST. Mixed taxable and exempt lines stopped review. |
| [OB-03A-04](../../tests/counter-total.spec.ts) | [Counter prompts](../../shared/actions/pricing.ts) and [manual control](../../web/pricing/useTotalReview.ts) | Without a model, desktop button → prompt and mobile Barista prompt → button sent identical queries and displayed matching amounts. Blocked tax, Escape, a late reply after editing, connection loss and retry preserved the order. No claim, provider order request or sale occurred during review. [Replacing the source](../../tests/counter-total.test.ts) changed eligibility through the same caller. |

**Verification notes.** The first drift run found the GST registration guard also claimed “Show the GST breakdown.” The pricing parser now resolves only exact counter reads ahead of that guard. The remaining Owner requests keep their permission checks. One original store case exceeded its 15-second limit under concurrent load. All 157 focused cases passed with one worker and unchanged limits. During the practice shift the existing test observed zero material issues because it could match “In progress” in the stage selector before saving. Require the [shift helper](../../tests/practice-day/setup.ts) to observe the saved status and deduction before reading inventory. Keep all quantity and restart assertions.

**Local checks.** Linux, Node 24.22.3, pnpm 11.25.0 and Chromium 156, with disposable practice stores and no external model.

- Drift passed 23 architecture and tooling tests, eight ownership and service checks, 1,063 action and workflow checks and compatibility with `6504a925f6`, `7a492fdd9a` and `fa2a5e4558`. No runtime file or module cycles. The [generated guide](../07-ai/action-guide.md) and route coverage include the pricing read. The [workflow](../../.github/workflows/architecture.yml) selects its browser tests.
- Build passed, with a Vite chunk warning above 500 kB. Lint reported zero errors and the existing 64 length warnings.
- The original [lost reply and restart](../../server/store/index.test.ts) preserved one ₹180 sale, then a separate identical basket brought sales to ₹360. The checkout, tender, counter prompt, POS billing and sale readiness browser cases passed. The initial regression run passed 15 of 16 cases. After the test correction, all five cases in the final browser run passed, including the [signed shift](../../tests/practice-day.spec.ts), [piece and bulk handoffs](../../tests/operational-foundation.spec.ts) and the three pricing scenarios. The shift recorded 10 produced, seven received and five sold, then checked waste, close, restart and expiry. In total, 20 distinct browser cases passed across runs. Inspected desktop and 375 px phone layouts and checked keyboard operation. These are focused local checks.

Reproduce the scoped checks from the project root after installation.

```sh
AURVENIK_BASE_SHA=fa2a5e4558e6e194941f440f2c5ef458b3f9cf92 pnpm check:drift
pnpm lint
pnpm build
pnpm exec vitest run --maxWorkers=1 --testTimeout=90000 --hookTimeout=90000 \
  server/store/billing/discount.test.ts modules/pricing tests/counter-total.test.ts \
  tests/counter-total-api.test.ts tests/readiness-api.test.ts server/store/billing/pos.test.ts \
  shared/billing/issue.test.ts server/staff-policy.test.ts server/store/index.test.ts server/store/checkout/automatic.test.ts
pnpm exec playwright test --workers=1 --timeout=90000 tests/counter-total.spec.ts \
  tests/checkout.spec.ts tests/sale-readiness.spec.ts tests/pos-billing.spec.ts tests/checkout-tender.spec.ts \
  tests/counter-prompts.spec.ts tests/practice-day.spec.ts tests/operational-foundation.spec.ts
```

**Verified in practice · 4 of 4 acceptance cases.** This review adds no payment, reward, print job, schema migration, external delivery or durable write to restore. Discounts are exercised only with a local test source. Live policy, physical equipment and connected acceptance still require separate evidence.

### OB-03B · Identify and verify a member

**Approved Aurvenik practice brief · 31 December 2026.** On the current order an authorized operator can check a consenting adult’s presented membership against confirmed local records, compare the masked result privately and verify one match. [Decision 017](../17-decisions/017-aur-counter.md#current-authorization) limits this change to OB-03B. At `ec1587a` the counter has a [price review](#ob-03a--review-the-payable-amount) and separate [customer profiles](../10-modules/26-customers/customers.md). Neither establishes membership. Keep the existing billing and customer workflows independent.

**At the till.** Choose **Member** in a nonempty, editable order, or ask “Find a member for this order.” Both open one private form even with the model disabled. Explain the [notice](../10-modules/26-customers/privacy.md) and confirm adult status and permission for this exact search before entry. Scan a saved QR code or barcode with a keyboard reader, enter the full NUARK ID, or enter the exact previously verified mobile. The operator compares the masked card with the presenter and confirms the match separately. Show whether the presenting person is the primary member or uses the family wallet. Never disclose another person’s details or treat the scan as account authentication.

**Contract and ownership.**

- Membership owns the typed `reviewCounterMember` operation, confirmed status, unique card and beneficiary checks. Use a replaceable local reader. Only the separate practice counter and tests supply fictional records. An installation without a reader reports the service unavailable and keeps ordinary checkout open. No online dependency, import of customer profiles, enrolment or second member ledger.
- The strict `POST /api/checkout/member` boundary checks the live Owner, Café or Barista identity, recorded company, mapped outlet, staff assignment and current cart or held revision. Reuse the counter basket and menu checks. Require notice version, adult attestation, explicit permission and one exact method. Scan content is the ID alone, with a NUARK prefix and 6–8 letters or digits. Use the existing phone normalization. Reject instructions, payment data, multiple identifiers, user-supplied status, wallet, outlet or benefit.
- Return only masked identity, status, wallet relationship and an opaque review reference, or a safe reason to stop. Confirm against fresh evidence for that operator, session, basket, person and family revision. Reject substitutions, stale confirmation and a second card. A temporary check expires after five minutes in practice. End it explicitly to change members. An edit or account change clears the displayed check. A restart needs fresh verification. Repeating a check cannot link a customer, award a benefit or create a sale.
- Log each authorized disclosure with actor, purpose and notice version only. Keep identifiers, match counts, phones, codes and wallet references out of activity details, URLs, AI, browser storage and receipts. Never send a member request to a model. Keep ordinary checkout available after cancellation, failed verification or missing evidence. Mark checks as verification only. No effect on prices, claims, payment, stock, invoices, points, printed output or marketing.
- Limit implementation to Membership, its private view and prompt, existing public counter and privacy operations, composition, access and audit adapters, contracts, tests and documentation. Leave Nu’Ark, website verification, SMS, synchronization, discounts and OB-03C onwards untouched. This covers the local identification portion of [V1-07](../11-integrations/aur-sync-v1.md#shared-examples-for-acceptance) only.

| Check | Expected result |
| --- | --- |
| OB-03B-01 | With no website or model, both scanner inputs, a full ID and the verified mobile resolve the same masked active individual. Distinguish a family member from the primary beneficiary. Repeat on a replacement reader without changing consumers. |
| OB-03B-02 | Require consent and human comparison. Refuse partial, unknown, pending, suspended, unverified, ambiguous, malformed and conflicting evidence. Preserve an explicit ordinary checkout path. Reject a second card, a stale result or a changed family. |
| OB-03B-03 | Enforce matching role, live session, company, outlet, basket and hold on every request. Deny foreign carts, altered claims and unauthorized roles. Prove redacted audit and no disclosure through AI, storage or receipts. |
| OB-03B-04 | Compare manual → prompt and prompt → manual on desktop and phone. Cover keyboard input, cancellation, late replies, duplicate and concurrent requests, outage, expiry, restart and recovery. No automatic profile, permission, sale, wallet, stock or ledger change. |

**Stop.** Record all four outcomes here under the [release checklist](../13-testing/release-checklist.md). Run the original ₹180 → retry → restart → ₹360 demonstration, pricing and counter regressions, build, lint and drift against the approved brief. Stop for review before member discount decisions.

#### v0.1.111 practice review

[Approved brief](https://github.com/parmarkm/aurvenik/commit/80aadc83118573ade38df76d6c84160fede09f2d) · [Membership boundary](../TECHNOLOGY-ARCHITECTURE.md#private-counter-membership-checks) · [Prompt guide](../07-ai/action-guide.md#counter--membership)

**Try it with fictional data.** Use the separate `pnpm dev:demo` counter. If needed, have the Owner record a practice company and [map the outlet](../00-index/employees.md#try-a-shift) first. Use the existing mapping if present. Sign in as Owner, Café or Barista. Add an item to an editable order. On a phone select **View order**. Choose **Member** beside **Customer**, or ask “Find a member for this order.” The prompt only opens the form. Never put a card or phone in a prompt.

1. Explain the check to the adult presenting their own card, privately and in a language they understand. Without permission, select **Continue without membership**. Otherwise confirm permission for this search.
2. In the private form, select **Member ID** and enter `NUARK-A7K92P`. Alternatively select **Scan QR** or **Barcode** and use a keyboard reader containing just that ID, or select **Mobile** and enter `+1 202 555 0103`. All four options should show the same family card ending **92P**. Only fictional records are installed in this rehearsal.
3. Compare the displayed ending against the presented card. If it matches, select **Verify member → Back to basket**. A verified check leaves the ordinary total in place. To change members, select **Verified → End check**, then start again with fresh permission. The primary example is `NUARK-P4M8CX`. Pending `NUARK-T6J3BZ` should stop without identifying anyone.

**Recover safely.** A missing reader, unclear match or refusal leaves the regular sale available. Retry a lost verification response on the same screen. For a changed order, expired check, changed operator or restart, recover the current order and repeat the private search. An active check on the same basket must end or expire before another person is verified. A check lasts at most five minutes. Never ring another sale to resolve a member check.

| Check | Operation and scope | Observed result in practice |
| --- | --- | --- |
| [OB-03B-01](../../tests/counter-member.test.ts) | [Membership](../../modules/membership/index.ts) via an injected [local reader](../../server/ports/members.ts) | The four exact inputs resolved the masked family card. The primary appeared as a separate person. A replacement reader received the mapped scope and detected member and family revision changes without consumer edits. |
| [OB-03B-02](../../modules/membership/index.test.ts) | [Strict request](../../shared/membership.ts) and [temporary check](../../server/store/membership/checks.ts) | Missing consent or comparison, extra fields, partial or unknown IDs, ambiguous contacts, unverified, inactive, pending or suspended records and invalid beneficiaries failed closed. A second card was refused until the first check ended. The previous reference failed after expiry or restart. |
| [OB-03B-03](../../tests/counter-member-api.test.ts) | [Private route](../../server/counterReviews/member.ts), [all seven roles](../../server/staff-policy.test.ts) and [store](../../server/store/membership/index.ts) | Only Owner, Café and Barista had matching prompt and route access. Foreign carts, wrong outlet, stale held or menu versions, invalid origin, missing context, claimed payments, revoked accounts and substituted sessions were refused. A lost session rolled back the audit transaction. Access details held the purpose and notice only. Pasted identifiers and mixed requests were blocked from model routing. |
| [OB-03B-04](../../tests/counter-member.spec.ts) | [Member](../../web/membership/Member.tsx) and the [local command](../../shared/actions/membership.ts) | On desktop the keyboard scan and prompted lookup agreed. On a 375 px phone the Barista started by prompt, then checked manually. Cancellation ignored a late response. The unavailable reader preserved walk-in checkout. Concurrent retries agreed, edited orders cleared the display, and the isolated restart required a new check. No profile, wallet, stock, payment or ledger changes came from verification. Retrying a lost verification response returned the same reference and an account switch removed the check. A separate cash confirmation recorded one ₹120 sale with no membership on the receipt. |

**What the checks caught.** The first API run assumed the existing branding preset was a local prompt and attempted to claim a coffee without its recipe approval. Preserved the preset’s model route and used the existing recipe, stock and readiness fixture. A broad activity search also matched the route ending in `member` followed by the event name **Access denied**. The test now checks the exact action, the absence of a disclosure and the presence of the denial. Reviewed the shared route composition and split browser helpers to keep the new units small. A final review also found that closing the dialog during **End check** could leave an obsolete **Verified** badge. The UI now removes that badge on close during a pending or failed end request.

**Inherited browser check.** The [v0.1.110 workflow](https://github.com/parmarkm/aurvenik/actions/runs/52976554922) and [OB-03B brief workflow](https://github.com/parmarkm/aurvenik/actions/runs/52977797900) failed in the screen and prompt step. Hosted logs were unavailable. A local replay of [GST-004,007](../../tests/tax-rules.spec.ts) found an obsolete assumption that nothing separates the label **Total** from ₹120. Since OB-03A, **Review total** sits between them. The corrected test reads the payable in that row separately. It passed with ₹120, zero saved tax checks and zero sales. The workflow keeps the full test selection and adds GitHub annotations for failures. The local reproduction does not establish every cause of the earlier hosted failures.

**Local environment.** Linux, Node 24.22.3, pnpm 11.25.0 and Chromium 156, isolated databases and the model disabled. The [CI workflow](../../.github/workflows/architecture.yml) includes the new browser suite.

- Drift passed 23 tooling tests, eight ownership and service tests and 1,066 AI and workflow tests. There were no runtime import cycles between files or modules. Compatibility passed against `6504a925f6`, `7a492fdd9a` and `80aadc8311`.
- Build passed with the Vite warning for a chunk above 500 kB. Lint reported zero errors and the existing 64 length warnings. The membership and role run passed 127 tests. The pricing, readiness and [original counter](../../server/store/index.test.ts) run passed 17. The original ₹180 receipt survived retry and restart. A separate order brought sales to ₹360.
- Both [startup paths](../../server/main.ts) ran against one isolated store. Only `--practice-stock` verified the fictional member. The standard process reported an unavailable reader on the same request.
- All 30 broader browser checks passed. These included customer permissions, order edits and retries, the earlier three pricing cases and the [practice shift](../../tests/practice-day.spec.ts) with 10 produced, seven received, five sold, waste, a signed close and restart. Inspected the desktop basket and private form and the phone comparison screen.
- After the late-response fix, all six membership and both GST browser cases passed on the rebuilt client. The delayed end check cleared the badge and allowed a different card. The two runs covered 33 distinct browser cases.

```sh
AURVENIK_BASE_SHA=80aadc83118573ade38df76d6c84160fede09f2d pnpm check:drift
pnpm lint
pnpm build
pnpm exec vitest run --maxWorkers=1 --testTimeout=90000 --hookTimeout=90000 \
  tests/counter-member*.test.ts modules/membership server/staff-policy.test.ts
pnpm exec vitest run --maxWorkers=1 --testTimeout=90000 --hookTimeout=90000 \
  tests/counter-total.test.ts tests/counter-total-api.test.ts tests/readiness-api.test.ts server/store/index.test.ts
pnpm exec playwright test --workers=1 --timeout=90000 tests/counter-member.spec.ts \
  tests/counter-total.spec.ts tests/checkout.spec.ts tests/customer-checkout.spec.ts \
  tests/customers.spec.ts tests/customer-prompts.spec.ts tests/counter-prompts.spec.ts \
  tests/practice-day.spec.ts tests/sale-readiness.spec.ts
pnpm exec playwright test --workers=1 --timeout=90000 --reporter=list,github \
  tests/counter-member.spec.ts tests/tax-rules.spec.ts
```

**Verified in practice · 4 of 4 acceptance cases.** This covers local identification in V1-07 with simulated scanner keystrokes. No live directory, phone ownership challenge, physical device, connected service, membership pricing, reward, printer or shop rollout was exercised. There is no storage migration or external delivery. The only durable effect of the check is redacted staff activity. Stop for Owner review before OB-03C.

#### OB-03B prompt compatibility correction

[The v0.1.111 hosted check](https://github.com/parmarkm/aurvenik/actions/runs/52982381323) passed drift, lint and build, then failed the [existing production advice test](../../shared/advice/prompt.test.ts). This reopened the local review. Removing all punctuation and spaces joined the brand and the next word in “Show production advice for Nu’Ark Café 2.0”. The membership guard then captured an unrelated product request. This is an OB-03B-03 regression, with no change to the approved business scope.

Keep the boundary between a brand and the next ordinary word. Preserve local forecast reads, role checks and preset prompts. Continue to block explicit membership requests, card IDs, disguised IDs and mixed requests before model inference. Exercise both the counter composer and the existing advice route. Make the existing production advice regression part of the automatic action checks. Repeat drift, build, lint, the counter demonstration and the affected browser tests before release. Keep OB-03C paused.

**v0.1.112 · OB-03B-03.** Reproduced the original failure and four failed [brand and product examples](../../shared/memberPrompt.test.ts) on `2aa6bfa`. The [membership guard](../../shared/memberPrompt.ts) now distinguishes the next product word from a card suffix. The production advice parser, consumers, access decisions and private review contract are unchanged. The automated [action check](../../package.json) now runs the original advice tests and the new cases. Four brand examples reached local production advice. Eleven pasted card examples stayed local and produced no action.

The six affected test files passed all 297 cases, including assistant routing, staff authorization, private API access and the original ₹180 → retry → restart → ₹360 counter check. The rebuilt client passed the six [membership cases](../../tests/counter-member.spec.ts), two [production advice cases](../../tests/production-advice.spec.ts) and both [GST cases](../../tests/tax-rules.spec.ts). Build and lint passed with the existing large chunk warning and 64 length warnings.

**Local review complete · 4 of 4 practice cases.** Drift passed 23 tooling tests, eight service and ownership tests and 1,124 action and workflow tests. The current graph has no runtime cycles. Contracts remained compatible with `6504a925f6`, `7a492fdd9a` and `2aa6bfa0b6`. The [hosted suite](https://github.com/parmarkm/aurvenik/actions/workflows/architecture.yml) checks the published commit separately. The practice limits and stop before OB-03C still apply.

```sh
AURVENIK_BASE_SHA=2aa6bfa0b602cecd4b19d25cc3a1b5226d86f7a2 pnpm check:drift
pnpm lint
pnpm build
pnpm exec vitest run --maxWorkers=1 --testTimeout=90000 --hookTimeout=90000 \
  shared/advice/prompt.test.ts shared/memberPrompt.test.ts tests/assistant-routing.test.ts \
  tests/counter-member-api.test.ts server/staff-policy.test.ts server/store/index.test.ts
pnpm exec playwright test --workers=1 --timeout=90000 --reporter=list,github \
  tests/counter-member.spec.ts tests/production-advice.spec.ts tests/tax-rules.spec.ts
```

### OB-03C · Review a member discount

**P10 · 31 December 2026 · Approved local practice brief.** After verifying one adult, a cashier can review one current R02 saving and the resulting bill without collecting payment. [Decision 017](../17-decisions/017-aur-counter.md#current-authorization) supersedes the old opening period. This is the next dependency for OB-03D.

**Baseline review.** In `137d69c`, [Member checks](../../server/store/membership/checks.ts) hold an expiring comparison for the order. [Billing](../../server/store/billing/totals.ts) supports a single test percentage through [DiscountSource](../../server/ports/discounts.ts). [Pricing](../../modules/pricing/allocation.ts) distributes one pool. Those paths cannot express two eligibility sets, separate rounding and a shared monthly limit. Keep the existing operations compatible. The [private form](../../web/membership/Member.tsx), [pricing cases](../../tests/counter-total.spec.ts) and [verification cases](../../tests/counter-member.spec.ts) have no member quotation. Reviewed the plan, ownership inventory, authorization, rehearsal limits, links and diff. No software change or version bump in this brief.

**One shared read.** As Owner, Café or Barista with the existing counter permission, choose **Member → Verify member → Review discount** or ask “Show this order’s member discount.” If verification is missing, open the same private comparison. Require human permission, matching and verification. The prompt contains no credentials or member details and invokes no model. A verified operator may switch input methods. Close to dismiss the quote. Regular checkout still takes the original price. Show this explicitly.

- **Contract.** `POST /api/checkout/member-discount` calls `reviewMemberDiscount` with an editable basket, its verified check reference and optionally the previous quote digest. Accept no client rates, prices, card, tender or second discount. Check same origin, session, role, outlet, order, menu, assignment and held revision again. Audit the purpose and notice just as for a member check. Never store lookups, rates or member details in activity or send them to AI.
- **Membership** rechecks the presenting record, its primary and both revisions against the original short-lived comparison. A replaceable local reader supplies one confirmed R02 snapshot for that person, wallet, policy, outlet and India calendar month. Unknown, mismatched, stale or conflicting evidence stops the quote. Use fictional records only in practice. No backfill of missing history.
- **Discounts** owns R02. Accept a confirmed profile rate from 10% to 12% in half-point steps, or a confirmed tier of 13%, 15%, 17.5% or 20%. This read does not award tiers. Round lifetime savings on covered item prices at 1,000 bps and increases on eligible items at the additional basis points separately, half up in paise. Limit only the increase to the confirmed wallet remainder, at most ₹200 per IST month. Distribute each final pool by gross qualifying value, largest fractional remainder first and ascending product ID on ties. A line excluded from increases retains its lifetime saving. No registration deadline.
- **Billing** supplies current item prices. Use its existing dated GST calculation when approved. With automatic billing off show a labelled menu estimate and GST unavailable, with no payment authority. Show the quoted rate, increase eligibility by line, savings, cap impact and resulting total. The digest covers verification, scope, entitlement revisions and resulting prices. Repeating the same review returns the same digest until either check or evidence expires. Reject a stale previous digest. Do not reserve or consume allowance.
- **Boundary.** Limit edits to Discounts, private counter review, typed ports, Billing’s read adapter, practice composition, UI, prompt, authorization, architecture allowlists, tests, version and evidence. No new dependency, schema, cross-module table access, production credentials, network, account linkage, paid sale, discount collection, points, print or OB-03D work. Earlier price and verification callers stay unchanged.

| ID | Required evidence |
| --- | --- |
| OB-03C-01 | Prove R02 examples in integer paise. At 17.5%, ₹180 saves ₹18 + ₹13.50, or ₹18 + ₹5 with ₹5 left. If only ₹120 qualifies for increases, save ₹18 + ₹9. At 20% on 1,005 paise save 101 + 101. Cover exhausted cap, exclusions, rounding ties, invalid amounts and repeatability. |
| OB-03C-02 | Recheck the person and primary, entitlement, policy, outlet, operator, session, order, menu and month. Reject unverified, changed, expired, missing, unauthorized, forged, stacked and stale requests. A lost reply, parallel read, end check and restart cannot grant a benefit. |
| OB-03C-03 | Prove equal manual and local prompt access on phone and desktop, keyboard, switching, model outage, missing verification, cancellation, late reply and error recovery. Keep identities private. |
| OB-03C-04 | Compare menu estimate and approved GST practice results, replace the entitlement source and preserve prior consumers. Check redacted activity, untouched basket, no allowance spend or fiscal write, ordinary checkout and the ₹180 → retry → restart → ₹360 regression. |

**Stop.** Follow the [release checklist](../13-testing/release-checklist.md). Run focused Vitest and Chromium checks plus build, lint and drift against the brief. Record each result and the next decision, then verify the implementation commit on GitHub. Real LAN model, connected comparison, settlement and shop use remain separate.

#### v0.1.113 practice review

**Implementation candidate · GitHub checks pending.** [Approved brief](https://github.com/parmarkm/aurvenik/commit/da7eb20ba1c33c27153cb546721876a8ccfb31e1) · [Module contracts](../TECHNOLOGY-ARCHITECTURE.md#private-discount-review).

Before the workspace disconnected, the local build and 168 focused tests passed. Manual and local AI checks passed at desktop and mobile widths. The initial compatibility run flagged the nominal comparison class and required UI extension. The candidate uses an adapter around the original class and an optional review extension. Reconstructed changes require a fresh full run before release. Original checkout prices remain unchanged.

### Member receipt

Apply the [confirmed individual’s entitlement](../11-integrations/aur-continuity.md#at-registration-and-at-the-counter) at sale time. One bill, one card, one discount. Use the [lifetime R02 rule](#ob-03c--review-a-member-discount) with confirmed monthly evidence. Recheck across the IST month boundary even while offline. Unknown, inactive, ambiguous or unprovable status must show a reason and offer walk-in checkout explicitly. Never silently remove a promised saving. If payment may have moved, recover the original attempt before repricing or collecting again.

**Proposed practice printout.** The [V1-03 example](../11-integrations/aur-sync-v1.md#shared-examples-for-acceptance) uses ₹1,000 before tax, a fictional 13% discount and zero prior carry. With an illustrative 5% inclusive tax, ₹130 off the base reduces tax by ₹6.50. The customer saves ₹136.50 in total. Use the dated tax rules for the actual item. Neither example rate is a default.

```text
Nu’Ark member                    ••••92P
Items incl. tax                ₹1,050.00
Member discount 13%             −₹136.50
Taxable value                    ₹870.00
CGST ₹21.75  ·  SGST ₹21.75       ₹43.50
Total paid                       ₹913.50
Crumbs earned on this bill            17
```

At one Crumb per ₹50 of eligible net before tax, ₹870 earns 17 Crumbs and leaves ₹20 toward the next Crumb. Keep the primary wallet, balance and carry private. In the membership block omit names, phone numbers, full IDs, codes and family details. Preserve statutory particulars, original item prices, payment breakdown, branding and the small [receipt footer](../10-modules/20-billing/receipt-printing.md#bill-004--keep-the-merchant-at-the-top). Omit the block for walk-ins and historical receipts without member data.

Use one saved, privacy-filtered result for [thermal](../../web/branding/ThermalReceipt.tsx) and [A4](../../web/branding/Invoice.tsx). Show **Reward pending** if local credit is unconfirmed at issue. A posted local credit counts as earned even if external delivery is pending. Preserve the original on reprint and show later status through the authorized reward lookup. Never calculate a new benefit while printing.

**Open decisions before activation.** Confirm eligible items and channels, family weights and cap, date precedence and month-end expiry, rounding and allocation, stale evidence limits, partial returns, receipt masking and the approved print samples. Test actual printers separately. Use fictional records only. The website, SMS, connected acceptance and live operation are outside this update.

## First task · OB-01 counter rehearsal and gap list

Use v0.1.104 or the current verified baseline with `pnpm dev:demo`, existing practice data, and separate counter and Owner accounts. Walk one edited dine-in order from hold and kitchen ticket to payment, receipt, Sales and Night close. Retry after losing the reply, reprint the receipt and repeat the order separately. Compare the local prompt with the screen and repeat manually with the model disabled. Trace a bakery batch and a linked café recipe through sale and closing stock. Rehearse a phone or pickup pre-order as a second fixture to check advance credit and cancellation. Check what the saved kitchen ticket shows after an edit and how the cashier can recover an unconfirmed step.

Stop with a short evidence table showing what passed, what was reproduced as a gap, and which gaps need the first small release. Record printer and live GST checks separately where the practice environment cannot prove them. Prepare a separate brief and acceptance test for each blocking gap before changing code.

## Work queued after the audit

The Owner authorized the first pair of tasks on 30 December. [OB-02A · Kitchen amendment](../16-tasks/foundation/OB-02A.md) passed the [practice checks](../18-progress/ob02a-evidence.md). The [OB-02B cancellation brief](../16-tasks/foundation/OB-02B.md) is implemented for practice in [v0.1.106](../18-progress/ob02b-evidence.md). Keep kitchen cancellation, menu and recipe readiness, and pre-order booking permissions as separate OB-02 briefs. The existing sequence then covers direct billing and payments, stock and closing checks, the AUR demonstration, Owner review, separately approved recovery, a further Owner decision, shared delivery intake, the two provider adapters, settlement and the pilot. Partner access remains a dependency for each provider test.

**OB-02 checkpoint.** [OB-02C](../18-progress/ob02c-evidence.md) closes the unlinked ₹99 sale gap in v0.1.108 practice. The [cashier and local AI review](../10-modules/18-pos/sale-readiness.md) checks the current recipe, decision and stock. Preserve finished batches and purchased stock. [OB-02D](../16-tasks/foundation/OB-02D.md) covers configurable pre-order rights, separate final billing and pickup permissions, and configurable billing address and postal PIN at booking. Retain the [walkthrough](../10-modules/18-pos/preorder-permissions.md) and [v0.1.109 results](../18-progress/ob02d-evidence.md). Future production, custom cakes, adding or cancelling individual kitchen lines, preparation status and recorded physical handover stay open under OB-02. Resume them after the local billing review unless a specific dependency blocks billing.

## Partner access and launch prerequisites

- Confirm Nu’Ark’s outlet IDs and authorized merchant access for each service. Record the approved integration route, eligible capabilities, test access, order and catalog identifiers, event and retry contracts, and sample invoices and settlement statements. Keep credentials and real customer information out of Git and model input. Track the two providers separately. A marketplace label, fixture or manual entry does not satisfy the partner integration test.
- Keep provider-specific authentication, payload mapping and event recovery in independent adapters. Use one intake identity per provider, outlet and external order. Route duplicates to the original record and review conflicting or out-of-order changes. Authenticate provider messages through the approved interface. Keep the LAN POS usable if the internet or channel is down. Choose hosting or a bridge only after the approved provider connection requirements are known.
- Give counter staff only the actions permitted for their site and role. Owner-only controls cover connection settings, fiscal policy and settlement approval. Screen and prompts use the same validated operations. For example, “Show pending Swiggy orders” reads the scoped inbox and “Review Zomato order 123” opens the same review. External order text is data. The model cannot accept orders, assert payment, choose tax treatment or post money on its own.
- Before live use, review the invoice issuer and GST responsibility for each activity, including restaurant service through an e-commerce operator and separately classified goods where applicable. Confirm discounts, refunds, fees, clearing and withholding treatment from qualified review and partner documents. Verify physical printing, customer data handling, backup recovery and shift fallback. Keep the Owner’s go-live approval separate from approval of routine billing rules.

## Future Nu’Ark website orders

Plan a separate direct website channel after AUR-07 review when the shared order intake contract is available. This requires its own brief and Owner approval. It has no dependency on partner credentials or either marketplace adapter. Keep P11–P15 numbering intact.

- **Browse.** Aurvenik publishes versioned product names, descriptions, images, variants, cake customization options, prices, sellable availability and preparation and delivery estimates. Nu’Ark can display the last published catalogue with its update time during an outage. Keep membership benefits and purchase history scoped to the signed-in account.
- **Place and fulfil.** Persist one website order reference. Show pending while disconnected. The local adapter retrieves requests outbound. The ordering owner rechecks identity, pricing, discount and availability, then reserves stock before confirming fulfilment or capturing funds. Route price or availability changes to review. Publish acceptance, preparation, collection or delivery status and the permitted invoice view. Reuse the same cancellation, correction and paid-sale reward operations.
- **Prove independence.** Pair **Orders → Website → Review** with “Review pending Nu’Ark website orders” using the same authorized operation. Keep final confirmation human. Test two customers seeking the last unit, a stale price, an interrupted handoff, a retry and a cancellation. One accepted order can produce only one reservation, one sale and one eligible reward. Manual counter service must continue if the website, model or a marketplace is unavailable.

## Deferred work

Resume [P11–P15](development.md#phase-numbering-after-p09) in order after the priority work. Payroll, expenses and assets, production costing, statements and compliance, and financial intelligence retain their original requirements and prerequisites. Growth features remain on their existing backlog. Pull forward any specific accounting, stock, privacy, tax or device control required for these transactions. The [remaining P09 payment work](../16-tasks/foundation/P09.md#p09-work-after-pay-06) stays queued under P09. Bring forward a payment slice if the counter rehearsal finds it is required for the intended pilot. Marketplace confirmation and reconciliation are part of the priority above.
