# Technology and integration decisions

### Guided outlet settings

[OB-03D-T](15-roadmap/ordering-and-billing.md#ob-03d-t--guided-pos-settings) composes the existing Settings and Workforce operations through callbacks. A guided editor has no separate approval or writer. Organization owns append-only changes to unused sites. Project the current set through the existing site reader and keep original create replay stable. Protect referenced sites through owning services in the same transaction, keep an operation-bound revision and actor, and exclude retired sites from new choices. No new external API or provider.

### Counter outlet setup

[OB-03D-S](15-roadmap/ordering-and-billing.md#ob-03d-s--counter-outlet-setup) keeps all setup reads inside Aurvenik. Counter exposes only the missing prerequisite and reader mode to authenticated counter operators at `GET /api/checkout/member-setup`. The existing private comparison still rechecks the actor, basket, company and outlet. Navigation passes no identifier. Settings consumes a public Workforce panel with an Owner-only site projection at `GET /api/settings/pos`. Keep personnel, history and credentials out of this response. Workforce remains the only writer through the existing reviewed site command. Model access, consent, payment and Nu’Ark exchanges are unchanged.

**Architecture baseline for one business and up to three users.** Keep one local application and one source of business records. Give each feature a narrow interface so it can be built and tested independently inside that application.

[Decision 013](17-decisions/013-module-boundaries.md) defines replacement compatibility, ownership of writes and AI access for each module. Continue to apply [P02-A](16-tasks/foundation/P02-A.md) with the [module change procedure](13-testing/module-checks.md). Run `pnpm check:drift` before a code release.

### Local sale readiness · v0.1.108

[Counter](../server/store/readiness.ts) validates the authorized order and returns a versioned, read-only result. The local prompt and manual review share the same operation. [Recipes](../server/store/recipes.ts) resolves the current installation, identity and approval using the caller's transaction. [Inventory](../server/store/saleMaterials.ts) plans one pool of eligible stock across the basket. Its ordinary movement JSON now carries optional clearance evidence for new applicable sales. The plan is recalculated under the settlement transaction.

A review reference compares the actor, outlet, day, order version, menu and exact decisions. It grants no authority. [Billing](../server/store/billing/review.ts) binds the same decisions to its existing preview proof. Sandbox attempts keep the original order reference. An exact paid retry reads the original receipt before fresh eligibility checks. No new table, network dependency, provider or privilege. See [payment recovery](10-modules/18-pos/sale-readiness.md) and [release checks](18-progress/ob02c-evidence.md).

<a id="ark-integration-planned-for-p10-after-direct-billing"></a>
### P10 · ARK integration boundary

[Decision 017](17-decisions/017-ark-counter.md#current-authorization) and the [counter entry gate](11-integrations/ark-counter.md#entry-gate) supersede the earlier plan to finish all direct billing first. Step 1 fixes the contracts in documentation only. Next is the private, read-only Mac comparison with a consenting adult. ARK-01–04 readiness needs separate approval. OB-03E remains on hold until the Owner explicitly releases it, even if the comparison passes. ARK-05–07 follow later under the [joint checklist](11-integrations/ark-launch.md#joint-acceptance-checklist).

**[Single writer per fact](11-integrations/ark-continuity.md#ownership).** Nu’Ark owns registration, membership OTP, consent, status, permanent identities, digital cards and family links. Aurvenik owns commercial policy, eligibility, allowance, discounts, billing, payments, refunds and the rewards ledger and balances. Preserve the full ID, including legacy IDs. Map the primary `personRef` to one wallet in Aurvenik. Reissuing a card at the counter or running two commercial writers is prohibited.

**Existing boundary.** The local process initiates authenticated HTTPS and listens on loopback. The [signed device read](#ark-practice-settlement-and-connected-lookup) exposes a profile with an informational rate and `checkout: false`. The separate [ARK-01 practice pull](11-integrations/ark-sync-v1.md#ark-01--empty-pull-for-owner-review) carries no business data. Neither enables rewards or member checkout. Keep manual walk-in service available when the website, connection or model is down.

**Future [exchange contract](11-integrations/ark-sync-v1.md#exchange-contract).** The adapter pulls Nu’Ark’s confirmed state notifications via `/pull`, acknowledges the local copy via `/results` and publishes Aurvenik’s commercial facts via `/events`. Use `/compare` and `/snapshot` for reconciliation and recovery. Separate databases and runtimes communicate through versioned adapters only. Verify compatible fixtures on both sides and replace an adapter with unchanged callers. Version breaking changes and retain a transition adapter.

**Future local processing.** Apply confirmed revisions through the owner’s typed operations. Allow offline benefits only with valid local identity, family, clock, policy and allowance evidence. Persist the reward trigger with the paid sale and publish after commit. Corrections use the original beneficiary and exact Crumb units. The sync worker retries queued work automatically or on approved Owner request with the original business identifiers. It cannot create a sale or recalculate a wallet.

**Screen and AI.** Pair each action with an authorized local prompt and the same typed operation. Recheck role, session, outlet and current revisions on every request and confirmation. Share validation, redacted audit, denial and retry outcomes. Keep consent, OTPs, comparison, approvals and payment confirmation with the person. Models receive no private inputs, lookup results or secrets. Verify switching paths, cancellation, stale review and manual fallback.

Closing consumes a versioned membership comparison through a public read. Preserve the signed financial record and attach a separate follow-up when remote evidence arrives. Compare the saved trading period and acknowledged positions. Detailed [recovery and AI operations](11-integrations/ark-counter.md#owner-recovery-controls) belong to the integration module. No additional till or shared runtime is assumed.

### SMS-01 membership delivery and diagnostics

The [membership SMS decision](17-decisions/017-ark-counter.md#30-december-addendum--membership-sms) keeps the local P07 gateway separate. Nu’Ark owns the membership code. Only its server-side adapter talks to StartMessaging. The proposed [diagnostics port](16-tasks/foundation/SMS-01.md) reads redacted evidence through outbound HTTPS after device and Owner authorization. Provider outages cannot interrupt counter billing or confirmed offline benefits. A fresh verification waits for delivery. Never queue an OTP for replay after reconnection. See the [shared modes and error rules](11-integrations/sms-01-contract.md).

### Ordering and marketplace integration planned for P10

[P10](16-tasks/foundation/P10.md) applies the existing ownership and compatibility rules to marketplace intake. Keep provider-specific translation and recovery in separate adapters. Route normalized orders through stable operations for ordering, stock, Billing and payments. Only Books posts journals. Authorized screen and prompt paths share the same operations. Existing local checkout stays usable when a provider or model is unavailable. Confirm the connection requirements before choosing how to connect the provider to the local installation.

Future [orders on nuark.in](15-roadmap/ordering-and-billing.md#future-nuark-website-orders) use a separate adapter and published catalogue. Availability at browse time is advisory. Confirm a reservation through the stock owner before making a promise. Reuse the existing order, billing and reward contracts independently of partner onboarding.

### Site stock, recipe development and costing

[Decision 016](17-decisions/016-purchasing-and-stock.md) adds site lots, exact material quantities, private evidence, split invoice matches and trial movements within the same application. Preserve historical quantities and expose compatible read models. [P05-A](16-tasks/foundation/P05-A.md) owns recipe development and release. [P13](16-tasks/foundation/P13.md) consumes versioned evidence for valuation. Neither writes physical quantities directly.

The [supply port](../server/ports/supply.ts) exposes read, save and authenticated original retrieval. [Shared rules](../shared/supply/index.ts) validate commands, units, pack calculations and matching. [Inventory management](../web/supply/index.ts) and [local assistant routing](../shared/actions/supply.ts) share the review. [Receiving](../server/store/supply/index.ts) scopes access and checks the current site revision in a transaction under the existing procurement lock. [Site events](../server/store/supplyRows.ts) own the physical and trial facts. Their business projection omits attachment bytes. Matched financial lines enter the existing bill register within that same transaction. One redacted activity links to the source.

[Stock projection](../server/store/supplyProjection.ts) combines accepted site arrivals, actual trial picks and safe returns with legacy movements. Saved picks determine which part of a mixed consumption belongs to each location. Production and checkout select their own operational scope. Reporting across sites is read-only. Procurement uses physical arrivals for order quantities and accepted invoice lines for price comparisons and credit exposure. Do not re-insert site stock through the legacy receipt path. The operational handoff is in [Site stock](10-modules/08-inventory/site-stock.md).

The [recipe development port](../server/ports/studio.ts) keeps the [Recipes workspace](../web/studio/Studio.tsx) and [local prompts](../shared/actions/trials.ts) independent of persistence. The [R04 reader](../server/store/reference/index.ts) validates private inputs. [Formula rules](../shared/formula/index.ts) own precise quantities and method revisions. [Trial rules](../shared/trials/index.ts) own the execution, evaluation and publication checks. The [store](../server/store/studio/index.ts) resolves role, employee duty and site, keeps source data and media separate from lists, and writes a versioned effect, operation receipt and redacted activity together. Never put those records in the model context. Sessions and grants are checked server-side. Equipment targets and observed results remain distinct.

The [supply adapter](../server/store/supply/index.ts) verifies the frozen run and lot before a managed issue. At a site with a managed run, new trial issues need a permanent run ID. Legacy receipts remain replayable. An Owner can link an earlier issue without moving the balance. Maintain the [operating and recovery procedure](10-modules/06-recipes/trials.md) with this boundary.

### Sales and billing

[P08](16-tasks/foundation/P08.md) adds the optional [Billing service](../server/ports/billing.ts). [Owner-only routes](../server/billing.ts) reuse company access checks and non-cacheable responses. The [workspace](../web/billing/Billing.tsx) and [local commands](../shared/actions/billing.ts) use the same approval flow. The register exposes no buyer details. A full saved document requires a separate audited read. The dedicated [print view](../web/billingPrint/index.tsx) uses the immutable document and branding. No private draft is saved in browser storage.

[Billing rules](../shared/billing/index.ts) use P03 for dated classification and place of supply. The [journal adapter](../shared/billingJournal/index.ts) uses P02 for accounts, periods and balance checks. The [transaction](../server/store/billing/index.ts) rechecks authority and the exact operation before repeating a committed result. It reconstructs the proposal using server facts and binds approval to the actor, directory, company, day, menu, ledger, tax, allocation and proposal. It locks the private history and Books. Replay of the same proposal by the same authorised actor remains possible after period changes. A stale or altered proposal cannot consume a fiscal number. One transaction posts operational effects, the source journal, the billing record and the activity trail.

Checkout retains its original entry point. Separate [checkout operations](../server/store/checkout.ts) reserve stock under a private key, release it or use the same settlement for approved billing. Credit sales count towards demand and stock depletion while the paid report and its cash total exclude them. Close checks these sales when reviewing late activity. A converted receipt is a reference to one existing payment. It cannot consume stock or make another payment. The optional P07 profile plays no part in billing eligibility. Billable buyer facts and the P07 profile have separate purposes and retention.

### Automatic counter issue

[P08-A](16-tasks/foundation/P08-A.md) makes format approval a separate, Owner-only operation in [Billing](../server/store/billing/pos.ts). Its optional service exposes read, preview, save and a cashier check. The [policy](../shared/posBilling/index.ts) binds a version, seller, outlet, registration, product rules and printable business details. The server rebuilds the reviewed facts from trusted data, including the operator and directory revision. A sample reserves no serial. Another terminal can continue selling during review. Approval and pause append immutable entries in `company_pos_approvals`. Repeating an operation returns the earlier result without changing the active version.

[Checkout](../server/store/checkout.ts) accepts an injected [issuer](../server/store/billing/automatic.ts). **Charge** checks billing alongside the latest menu. A fresh **Confirm cash** recomputes the document inside the stock and materials transaction. Only the checkout service supplies receipt lines, quantities, batches, prices and the operator. The issuer uses the P08 journal and document functions with the existing sale as source. Manual issues stay outside the automatic path. Failure rolls back the writes. A committed retry reads the saved sale before invoking the issuer. A missing initial approval or explicit pause keeps manual mode. A failed active rule cannot switch modes.

The [counter read](../server/store/billing/review.ts) projects the latest billing terms and revision, last committed serial per GSTIN, series and fiscal year, posting chart, periods, locks and sale rules at the selected site. Full Books history remains available to authorised reports. [FiscalReceipt](../shared/contracts.ts) is optional on older sales. Thermal and A4 reuse this restricted snapshot and the approved branding. No customer identity, reviewer evidence or journal travels with that snapshot. Physical printing is a separate user action.

### Collections at close

[P09 PAY-01](16-tasks/foundation/P09.md) keeps the calculation of confirmed payment amounts in [Tender](../shared/tender.ts). The [Sales adapter](../server/store/saleRows.ts) validates and projects paid cash, UPI and card within the close's trading window. Legacy paid receipts supply cash. Credit-sale identifiers travel separately for stock. Sales owns the receipt allocation. The paid receipt and print flow can carry amounts by method while keeping the existing receipt fields.

[Closing](../server/store/closingReview.ts) consumes the projection through its injected sales reader. New snapshots carry the totals by method and preserve the existing `cash` field for drawer comparison. Older snapshots retain their signed values. The closed trading interval and distinct signer continue to govern recount and sign-off. The local collections prompt opens the same current-trading-day read with counter permissions.

### Counter pricing before payment

[OB-03A](15-roadmap/ordering-and-billing.md#ob-03a--review-the-payable-amount) adds an optional `reviewCounterTotal` read on the [counter service](../server/ports/counter.ts). **Review total** and the [local pricing prompts](../shared/actions/pricing.ts) share the [same browser request](../web/pricing/useTotalReview.ts). The [route](../server/counterTotal.ts) takes the identity from the current counter session. [Basket checks](../server/store/counterBasket.ts) reuse existing cart, hold, outlet and payment-claim checks. The [strict query](../shared/counterTotal.ts) accepts a menu revision and product quantities. It excludes customer information, prices, tax amounts, payment authority and user-supplied rates.

[Billing](../server/store/billing/totals.ts) reads a consistent local snapshot. It prices the active menu with the existing checkout helper. A replaceable [discount source](../server/ports/discounts.ts) can answer for that basket, actor, outlet, day and policy. Only isolated tests supply one. [Allocation](../modules/pricing/allocation.ts) distributes the eligible saving in paise. The [POS preview](../shared/posBilling/pricing.ts) reuses the approved item classification and dated Billing tax assessment. The response excludes private rule evidence, sample serials and journal details. An absent or paused policy permits menu prices alone. An active policy with incomplete coverage stops review.

The review fingerprint detects an outdated result on repeat. It cannot clear a sale. [Charge](10-modules/18-pos/sale-readiness.md) retains its own review, claim and posting checks. No additional database tables, external calls, durable events or dependencies are required.

### Private counter membership checks

[OB-03B](15-roadmap/ordering-and-billing.md#ob-03b--identify-and-verify-a-member) exposes the optional [`reviewCounterMember` service](../server/ports/members.ts). The [counter dialog](../web/membership/Member.tsx) and [local prompt](../shared/actions/membership.ts) share one [browser operation](../web/api/membership.ts). [Strict schemas](../shared/membership.ts) exclude tender, discount authority and profile linkage. A [separate route](../server/counterReviews/member.ts) requires the authenticated staff session and its browser context. OB-03B alone made no change to the customer editor or sale payload. For the later payment contract see [OB-03D](#ark-practice-settlement-and-connected-lookup).

[Membership](../modules/membership/index.ts) resolves exactly one confirmed adult presenter’s card and its current primary wallet from a scoped snapshot. Adult status and consent are human attestations. The [store adapter](../server/store/membership/index.ts) uses existing public reads for the live directory, [basket and outlet](../server/store/counterBasket.ts), company and menu. It commits a redacted staff-access event before any disclosure. A revoked session or failure in that transaction prevents the lookup. The [temporary check](../server/store/membership/checks.ts) retains an opaque reference, fingerprints, expiry and verification state in process memory. It compares both current revisions before accepting a repeat. There is one active check per order. A replacement local reader can supply the same typed contract without changes to the UI, prompts, POS or billing.

Only [practice mode](../server/main.ts) installs the [fictional reader](../server/practiceMembers.ts). The original OB-03B rehearsal excluded external lookup and settlement. Each entitlement decision must revalidate the evidence. A masked view or review reference alone conveys no authority.

### Private discount review

[OB-03C](15-roadmap/ordering-and-billing.md#ob-03c--review-a-member-discount) adds the optional [reviewMemberDiscount operation](../server/ports/members.ts). The [screen](../web/membership/Discount.tsx) and local prompt share [one request](../web/api/membership.ts). The [query and result schemas](../shared/memberDiscount.ts) accept a basket and references only and exclude identifiers from the quote. The [route](../server/counterReviews/member.ts) reuses the counter permission and checks the browser session. [Membership](../server/store/membership/index.ts) checks authorization and records the access purpose in one transaction. A lost session during pricing rolls it back.

[Verification evidence](../server/store/membership/evidence.ts) wraps the unchanged comparison. It fingerprints the same directory snapshot at human confirmation and compares both current records at quotation. A new check, end, edit or five-minute deadline invalidates that evidence. No additional stored identifier, private table or second member database is required.

The [injected reader](../server/ports/discounts.ts) supplies one confirmed R02 entitlement for the authenticated context and IST month. Only [practice startup](../server/main.ts) supplies the [fictional example](../server/practiceMembers.ts). [Discounts](../modules/discounts/index.ts) alone rounds and distributes two pools. [Billing](../server/store/billing/totals.ts) supplies current prices, rejects a competing decision and checks each allocation before applying its GST preview. Its additional operation accepts a generic function with priced lines and returns an allocation-bound total. No dependency on a membership table or human-readable code. The existing total, check, receipt and payment contracts remain available.

The [coordinator](../server/store/membership/discount.ts) keeps provider exceptions private, binds revisions and pricing to the digest and limits validity to the earliest of consent check, evidence deadline or month boundary. Review never authorizes payment, updates a wallet or touches a printer. OB-03D adds separate financial validation and receipt allocation for practice orders.

### ARK practice settlement and connected lookup

[OB-03D](15-roadmap/ordering-and-billing.md#ob-03d--settle-the-reviewed-bill) separates two modes at [startup](../server/main.ts). The private form and authorized local prompt share the same review. Consent, comparison and payment confirmation stay with the operator.

- In local practice, [Membership](../server/store/membership/payment.ts) rechecks the session, outlet, basket and quote inside checkout. The saved receipt includes masked membership facts and line savings. A single [pending request](../server/store/membership/journal.ts) records allowance use with the sale. Retry returns the original receipt. No points move.
- On the connected laptop, the [reader](../server/arkLookup.ts) obtains a profile with `checkout: false`. [Confirmation](../server/store/membership/connected.ts) rechecks the match outside the database write. A failed lookup leaves walk-in service available. The read never substitutes a fictional entitlement, changes a customer record or authorizes payment. The planned two-way exchange remains separate.

### Confirmed payments at checkout

[P09 PAY-02](16-tasks/foundation/P09.md#pay-02--record-the-payment-at-pos-checkout) validates the cashier's allocation against the priced basket in paise. [Tender](../shared/tender.ts) owns that calculation, and [Checkout](../server/store/checkout.ts) saves the allocation with the receipt. The operation fingerprint binds new allocations to the submitting actor. A cash payload from an older version follows its original retry identity. The response includes only the amounts by method. Checkout does not accept payment credentials, bank references or provider tokens.

The existing issuer gives [Billing's journal adapter](../shared/billingJournal/index.ts) the verified amounts. Billing debits the approved cash and digital clearing accounts for an issued paid document. Manual conversion links the immutable receipt and uses the same debit calculation. The [local prompts](../shared/tenderPrompt.ts) prepare an editable review while the confirmation and retry use the existing authorized checkout route.

### Proposed pre-order permissions

[OB-02D](16-tasks/foundation/OB-02D.md) implements an Owner-managed, versioned policy for the one mapped selling outlet in v0.1.109. A remap stops delegated work until the outlet is reconciled. Staff owns grant decisions and history. Workforce verifies the assignment. The same typed decision applies to screen, AI, direct requests and recovery, including scoped actions from Owner Billing. Recheck at commit against the current revision. Keep full Billing and Settings protected. Grants for final billing and release are separate. The pickup check cannot trigger a second invoice.

[Staff](../server/store/preorders/index.ts) publishes a policy event and matching marker in one local transaction. The authenticated staff session includes only the current operator’s effective grants. [Billing](../server/store/billing/pickups.ts) validates a narrow command and records its origin in the existing order event. [Settings](../web/settings/preorders/Panel.tsx) receives the number of open orders through the composition root. No staff module reads billing tables. [Scoped Sales](../web/pickups/Panel.tsx) and the local assistant use the same review. PAY-03 and PAY-04 continue owning settlement. See [practice checks and rollback](18-progress/ob02d-evidence.md).

Billing owns the booking identity, estimate and complete invoice. Address and PIN can be optional at booking independently. Preserve the original field settings with the reservation and gather missing invoice details privately before issue. Stock owns the dated reservation. Retain current money, approval and posting rules. No website dependency. Persistence and migration need their own review before implementation.

### Pre-order advance receipts

[P09 PAY-03](16-tasks/foundation/P09.md#pay-03--receive-and-apply-pre-order-advances) keeps immutable receipts in the [advance register](../server/store/billing/advanceRows.ts). The cashier’s [service](../server/store/billing/advances.ts) reads a masked booking and checks its saved terms, current estimate and confirmed amounts. The method debits cash or clearing and credits the customer advances liability. The server binds the reviewed amount, estimate, account and operator. The approval and journal commit in one transaction, and the existing operation ID recovers a lost result.

The existing Owner [fulfilment](../server/store/billing/post.ts) reads the advance once against the booking. It keeps the full invoice and tax, clears the liability, then posts the remaining cash or receivable. Stock and recipe deductions still use the original fulfilment reservation. The read-only [close projection](../server/store/closingReview.ts) adds receipt-day advances and excludes the applied portion of a later pickup. A funded cancellation retains its amount as due for refund with the liability intact.

### Customer operations

[P07](16-tasks/foundation/P07.md) keeps an optional customer service behind the counter's authenticated boundary. The customer owner handles private records, versioned permissions, proof and links to paid sales. Checkout coordinates stock, receipt and optional association in one transaction. Prompts open the same local reviews. The only external capability is explicit code delivery to an operator-configured HTTPS adapter. Neither an assistant nor a client may assert verification. Exclude personal fields from receipts, carts, audit summaries and model inputs.

The [service contract](../server/ports/customers.ts) exposes lookup, save, verification target and proof acceptance. [Customer rules](../shared/customers/index.ts) and [private storage](../server/store/customers/index.ts) own profile versions. The [HTTP adapter](../server/customers.ts) binds a [challenge](../server/customerOtp/index.ts) to the authenticated session, operator, profile, revision and normalized phone. It accepts only a code in the confirmation request. The timestamp comes from the verifier. Keys, codes and open challenges stay outside business storage.

The [counter dialog](../web/customers/index.ts) and [local commands](../shared/actions/customers.ts) use the same review. The [basket coordinator](../web/customerOrder.tsx) limits a selection to the active order. [Checkout](../server/store/checkout.ts) recovers the original receipt first. For a fresh payment it checks the selected revision before allocating a receipt number. [The customer-owned link](../server/store/customers/orders.ts) is inserted in that sale transaction. History requests only the paid order projection from the sales owner. Holds, receipt snapshots, prior sale hashes and anonymous checkout retain their original formats. See [Customer practice and recovery](10-modules/26-customers/customers.md).

[Customer privacy](16-tasks/foundation/P07-privacy.md) adds an explicit notice and adult attestation at the HTTP boundary. New approvals store the applicable version. Legacy records have no inferred consent. Ordinary lookups fetch no paid orders and return an allow-listed summary. Authorised detail and history reads use separate requests. A contact or marketing choice update contains just two choices, approval evidence and the opaque reference. The customer owner merges those choices with the current profile in its write transaction. The activity log records the operator, purpose and version without a name, phone, profile key or result count. The production store rechecks the current revision in the access log transaction. Alternative adapters must provide equivalent evidence before use with real data.

Only a new linked payment requires the current link consent version. An already committed sale can replay without it. The [customer store](../server/store/customers/erasure.ts) serialises erasure with customer writes and new links. It removes profile and proof fields and replaces fingerprints across every revision, preserving opaque references. The [OTP runtime](../server/otpSettings/runtime.ts) orders this operation against pending deliveries and confirmation. After a successful erasure it forgets matching challenges. The [privacy procedure](10-modules/26-customers/privacy.md) covers physical media, backups and processors. Access loss on an open sensitive view triggers a session check and a locked view when identity cannot be confirmed. API checks apply to each request independently.

[OTP configuration](16-tasks/foundation/P07-OTP.md) belongs to the Owner under the admin permission. Keep the versioned gateway settings contract and credentials separate from general settings. Runtime consumers see availability, and only the delivery adapter needs the secret. An explicit saved switch takes precedence over the original environment configuration. Replacing or disabling the gateway invalidates pending codes. No settings command initiates external delivery.

[Owner configuration](../server/otpSettings/index.ts) uses a [private port](../server/ports/otpSettings.ts) and [per-installation credential storage](../server/store/otpSettings/secrets.ts). Each new token belongs to one exact endpoint. A save writes a new private credential first and changes the database reference, approval and redacted activity in one transaction. A retry checks the authenticated actor and original command and returns the current public state. A retired slot is never used by the new revision. After a credential failure, the Owner can replace the unavailable key.

[The runtime](../server/otpSettings/runtime.ts) serializes configuration changes, sending and confirming within the server instance. The revision selects the current verifier. A new revision cannot use the previous challenge. The separate counter status endpoint returns one boolean. [Operational preferences](../server/settings.ts) supply the service default, logo and AI availability to signed-in screens. Production also needs the printable identity for purchase documents. The ordinary counter does not receive stored AI or OTP connection details.

### Supplier payables and input tax

[P06](16-tasks/foundation/P06.md) adds an optional Owner-only service to Books. Local prompts and manual entry share typed review operations. One transaction composes the existing Books and settlement owners. A private source link protects the paired journals, settlement and lot. Inventory keeps physical authority. Separate input-credit rules track use and evidence without external calls. Retain all historical identifiers and refuse stale approvals. Actual filing and bank execution remain separate from the practice ledger.

[Books](../web/books/Books.tsx) opens the [payables workspace](../web/payables/index.ts) on demand. A [local intent](../shared/payablePrompt.ts) can select a read or prepare the same draft. No model can supply an authenticated actor or the posting result. The [route](../server/payables.ts) accepts an optional [service](../server/ports/payables.ts). The [store](../server/store/payables/index.ts) reads the original sources through their owners and checks the same [preview](../shared/payables/preview.ts) as the screen. Its token covers the current actor, directory revision, day, chart, payments, registration evidence, posted history and available return quantities. The transaction records `company_payables` by company revision and unique operation ID. The settlement owner enforces `managed_supplier_bills`. The ledger owner alone appends journals and marks those linked to Payables. The source, accounting and audit writes succeed together. An identical retry by the original authorized operator recovers the saved result even after period close.

### Employees and staff

[Decision 015](17-decisions/015-employees-and-access.md) keeps employment separate from credentials. A pure policy intersects role, explicit duty and operating site. The private employee service reads the company, sites and directory through published operations. A named account and an authorized location are resolved by the server. Screen and local prompt use one policy. The stock owner retains shortage decisions and existing replay rules. No employee service owns stock, closing, ledger or password writes.

The [workforce port](../server/ports/workforce.ts) sits beside the account directory. Its [store](../server/store/workforce.ts) owns `company_workforce_history`. A read combines the current directory, company, sites and versioned assignments in one snapshot. Writes compare company and directory revisions, verify Owner authority and commit one private entry with a redacted audit event. A committed link or duty change revokes the affected sessions.

The [assignment policy](../shared/workforce/authority.ts) supplies the effective scope to the session and [local action checks](../shared/workforce/operations.ts). [Request checks](../server/staffScope.ts) narrow role-based access. The [transaction guard](../server/store/assignedAccess.ts) checks the session and current account again before the write and retrieves the saved report location for shortage decisions. It is injected at store composition. Materials and stock services keep their existing call signatures. The [prompt pack](../shared/actions/workforce.ts) contains no employee records or passwords.

### Practice tax

[Decision 014](17-decisions/014-practice-gst.md) keeps exact calculations and dated selection independent from storage. The tax service reads the organization through named operations. It owns its rule revisions and confirmed assessments. Both the Books workspace and local prompt actions use the same validated drafts. Existing checkout, ledger and purchase entries remain independent until their posting phases.

[Integer line and total arithmetic](../modules/tax/index.ts) depends on no application service. [Shared assessment](../shared/tax/index.ts) combines typed document facts, dated company data and reviewed rules. [Books](../web/books/Books.tsx) hosts the [practice workspace](../web/tax/TaxWorkspace.tsx). The counter can pass a read-only copy of the current item values. The [tax action pack](../shared/actions/tax.ts) resolves supported prompts locally. The client can preview a proposed calculation but cannot submit a calculated result.

[Owner routes](../server/tax.ts) consume the optional [tax service](../server/ports/tax.ts). Its [PGlite adapter](../server/store/tax.ts) owns `company_tax_history`. A read returns one repeatable snapshot. A confirmed write locks the history, checks operation ID and actor, revalidates against current company data and records the result and redacted activity atomically. The revision covers both kinds of approval. A changed input or different actor cannot reuse an ID. A retry of the same approval returns the stored result. [Historical reviews](10-modules/30-finance/gst.md) use their own saved facts even after a brand or rate change. Revisit full-history read costs before automated document volumes.

### Replacing a service

[Server service contracts](../server/ports/index.ts) describe the operations available at composition. Route handlers consume the relevant capability, for example [Books](../server/books.ts) uses only the [ledger contract](../server/ports/organization.ts). The [database composition root](../server/store/index.ts) verifies its implementation against those contracts. It supplies a separate ledger and preserves the original combined company interface for callers upgrading from P02. [Checkout](../server/store/checkout.ts) coordinates hold, stock, material and sale operations within the original transaction. The owning adapters keep their table handles private. A new adapter must preserve error classes, actor checks, ordering, transactional effects and replay behaviour.

Run `pnpm check:contracts` from a full Git checkout. It compares TypeScript contracts against P02 and v0.1.79, including generic parameters. The previous push or pull request base is also checked in CI. Add an earlier release hash after the command to check its exports too. Compiler compatibility and the [adapter replacement test](../server/ports.test.ts) complement the business workflow tests.

### Connecting a feature to the assistant

The [action packs](../shared/actions/index.ts) bind one feature’s parser, access, review policy and examples. The shared dispatcher checks claims in a fixed order. A claimed but incomplete sensitive request stays local. Feature forms use the existing command, validation, version check, audit and retry rules. The [browser API](../web/api.ts) preserves its named functions and delegates to separate capability clients.

[Report projections](../server/assistant/insights/project.ts) receive only named reads. The signed-in account determines access on each request. Follow-ups carry a topic, mode and optional cursor. A report can change while paging, so refresh before acting. The one opt-in model ranking accepts only a permutation of known dashboard signals. It never changes the underlying counts. See [examples and controls](07-ai/action-guide.md).

### First runnable boundary

The [counter sale](10-modules/18-pos/v0.1-counter-sale.md) uses one Fastify process serving a React build. Drizzle connects to PGlite, embedded PostgreSQL with a single connection and a private, persistent directory. This keeps the sample counter runnable without a separate database service. The server locks its data directory. Checkout transactions save one immutable receipt per operation ID, including the price snapshots and the request fingerprint. Today's report uses the outlet's local day in Asia/Kolkata.

The service binds to loopback by default. Both the regular and practice counters require [staff accounts](00-index/staff-accounts.md). An empty directory permits first-owner creation on the counter computer. Each authenticated session carries an HttpOnly cookie and a separate context identifier that prevents requests from stale tabs from changing another operator's records. Switching verifies the target account, rotates the session and reopens its permitted workspace. Database changes and the signed-in operator's activity share one transaction.

For a [made-to-order sale](10-modules/08-inventory/materials-workspace.md), checkout checks the saved recipe and available materials before cash review. At settlement it computes the current eligible lot picks, writes the sale and records the picks together. A receipt replay runs before any new allocation. Finished goods already charged to a batch use only the existing outlet allocation. Supplier payments and credits attach to a saved invoice, while a return additionally posts a lot-specific stock movement. These workflows use the existing database and permissions.

A [local background check](17-decisions/009-background-intelligence.md) runs in this same process, with one transaction for daily [forecast evidence](17-decisions/008-forecast-learning.md) and the latest report. It uses the production and inventory calculations without going through a model. The authenticated Dashboard and its prompt read the same report.

[Company setup](10-modules/01-master-data/company.md) runs inside the same application. The server restricts company operations to the Owner. Local prompts open the same reviews as manual entry. Each confirmed write records the operator and result in one transaction and checks the operator and original input on retry. The saved trading profile stays separate from legal identity. The [historical preview](../server/store/mapping.ts) reads a fresh, read-only repeatable-read snapshot per request, reconciles the full source totals and returns up to 20 rows. It never assigns historical records, calculates tax or posts entries.

The remaining architecture describes the target system. Test simultaneous terminals, database recovery and physical devices before rollout.

## Profile boundary

[Company profile](10-modules/01-master-data/profile.md) implements [Decision 011](17-decisions/011-company-profile.md) with Owner-only operations. The [history store](../server/store/profile.ts) validates one record against a shared profile revision. A competing revision requires reload and fresh review. The original operation ID, actor and normalized content govern retries. One transaction commits the revision, any [attachment bytes](../server/store/profileDocuments.ts) and a redacted activity entry. A replacement keeps the record ID. The list reads the latest metadata and a separate authorized request retrieves a specific version. The existing P01 identity, brand, sites and GST intervals remain authoritative.

Local [profile prompts](../shared/profilePrompt.ts) route to the same screen and validation as manual work. [Certificate extraction](../web/settings/profile/Certificate.tsx) uses the existing PDF and English OCR reader in the browser. No profile files are sent to model endpoints or public branding storage. Reading a certificate, saving an approved field change and retaining a file are separate actions.

## Practice books boundary

[Decision 012](17-decisions/012-practice-books.md) scopes [P02](16-tasks/foundation/P02.md) to the same process, authorization and transaction boundary. Use an additive company-scoped, append-only record stream in PGlite. Each confirmed account, period, entry, reversal or lock advances a revision and retains the normalized command, operator, timestamp and result. Derive read models from a consistent snapshot. Reject stale proposals and protect retry identity across restarts. A single practice company and manual journal volume allow replay of the stream. Reassess indexing and read volume before automatic source posting. Keep sensitive financial requests local and amounts out of the general activity feed.

The [Books contract](../shared/books/index.ts) and [posting rules](../shared/books/posting.ts) validate reviewed entries both in the workspace and in the [transaction](../server/store/books.ts). The [assistant](../shared/books/prompt.ts) supplies an editable date and optional debit and credit values. Only a confirmed ledger operation persists them. A missing period never falls back to the trading day. INR parsing converts decimal digits directly to safe integer paise. A total outside that range fails before posting.

[Trial balance](../shared/books/trial.ts) reads one authorized company snapshot. The Owner’s client derives the report using exact integer sums, including totals larger than a single accepted posting. [Reversals](../shared/books/reverse.ts) reference original entry numbers. [Period checks](../shared/books/periods.ts) prevent activity through locked dates. A read can show the original opening or a selected period with source entries. Neither a report request nor an account breakdown changes the journal.

## Planned financial boundaries

[Decision 010](17-decisions/010-native-accounting.md) defines the business requirements. The [roadmap](15-roadmap/development.md) introduces them in small increments in the current TypeScript, React, Fastify, Drizzle and PGlite application. The following boundaries are design targets.

- Company master data owns identity, sites and registration history. Staff owns role and site access. The server resolves the permitted context for every read and write, including prompts, reports and exports. Historical documents retain their issued details.
- Tax rules own dated classification and component calculations. Purchasing and billing supply facts and retain the reviewed calculation with the source lines. Use integer paise, precise quantity and rate arithmetic and an explicit rounding policy. Preserve transaction time, trading day, statutory document date and ledger period separately.
- Inventory owns physical movements. Accounting owns journals, periods and balances. A workflow calls each module through its public interface. For an event requiring financial posting, commit the authorized source change, associated movements, balanced journal, audit, retry result and any queued delivery together. Uniqueness includes the source event and posting purpose. A correction links to the original entry. Rebuilding a report cannot post anything.
- Keep provider calls outside the database transaction. Authenticate incoming events, deduplicate by provider and event, correlate to the original operation and verify amount, currency and status. Reconcile uncertain outcomes before another collection. Printing and external delivery retry independently.
- Reports and background analysis use permission-scoped reads of committed records. Show freshness and the link to source data. A model may explain a calculation or prepare a proposal. Only reviewed rules and authorized operations can determine tax, post entries, run payroll or release funds.
- Introduce storage changes additively. Rehearse a preview, backup, upgrade, comparison and recovery on a copy. Flag unmapped records. Never infer tax or opening entries from old demo data.

## How a request travels

```text
Manual editor ──────────┐
                        ├──→ Validate → Preview → Confirm → Save once
Prompt → LAN model ─────┘                                      │
                                                               ↓
                                                      Queued print job
                                                       (if requested)
                                                               ↓
                                                       Worker → Printer
```

The diagram shows a change that requires approval. Both entry points use the same permissions, rules and transaction. The application supplies the signed-in user, outlet, clock and allowed actions. Only committed results can be reported as saved.

## Technology choices

| Part | First choice | Boundary |
| --- | --- | --- |
| Interface | React, TypeScript, Vite, Tailwind and accessible Radix components | One responsive UI for keyboard, touch and scanners. Provide a contextual prompt and editable preview alongside normal controls. |
| Local application | Node.js LTS, Fastify and Zod | Serve the UI and authenticated API on the LAN. Use server-sent events for live updates and reload current records after reconnecting. |
| Modules | TypeScript packages in a pnpm workspace | A module owns its writes. Other modules use its public operations. Keep optional integrations outside the core sale. |
| Data | PostgreSQL and Drizzle | Use transactions, unique constraints, version checks and precise quantities and money. Encrypt backups on a separate device and test restores. |
| AI | [Configured local or LAN API](07-ai/02-providers/api-configuration.md) with a server-selected default model | Discover the route and authentication requirements. Keep keys on the server. Both direct module prompts and [Ask AI](07-ai/ask-aurvenik.md) reach the same operations. |
| Hardware | Local print worker, system drivers, optional Electron desktop bridge and bwip-js | Pair each printer with a route and a paper template. A tablet can request a print through the local server. |
| Tests | Vitest, disposable PostgreSQL data and Playwright | Test rules in isolation, race conditions against a real database and user flows through the browser. Verify physical output separately. |

Target Windows, Linux and macOS hosts and modern desktop and mobile browsers. The server can share a machine with the LAN model. Measure model latency under load before committing to that arrangement. Cloud hosting is optional.

## From language to an action

Each module registers a small set of business operations. Each entry describes its input schema, permission, handler, result and confirmation policy. Expose only the relevant operations to the model. Keep internal helper functions private.

1. The model proposes an operation and arguments using tool calling or structured output. Treat the result as untrusted. Reject unsupported operations and invalid arguments.
2. Resolve real records locally. If the cake size is ambiguous, ask for the size. A valid schema alone cannot identify the right cake.
3. A read uses an approved reporting function. For daily sales, the application defines the business day, refunds, tax and grouping. Show its figures directly. Never execute model-generated SQL.
4. A change produces a preview. Bind confirmation to the user, resolved record, version and exact proposed change. A changed proposal requires a new preview.

Use local inference by default. Send data to an external provider only when configured and permitted for those data fields. A local failure must never silently forward a private request. Keep manual operations available if both providers fail.

## What happens when a request repeats

The application creates an operation ID once per intended command and retains it through reconnects. Store the authorized user, outlet, action and a fingerprint of the validated input alongside the ID. An identical prompt alone cannot distinguish a retry from a second legitimate purchase.

| Situation | Required result |
| --- | --- |
| First confirmed submission | Recheck access. Claim the scoped operation ID under a unique database constraint. Check the approved version and write the change, audit record, result and any queued job in one transaction. |
| Same ID and same input after commit | After authorization, return the stored result, even if the record has since changed. Do not rerun the update. |
| Same ID arrives concurrently | Let one transaction claim it. The other waits for the outcome or reports that it is pending. |
| Same ID with different input | Reject the conflict. Never apply the new payload under the old approval. |
| New command against a stale version | Leave the record unchanged. Show the current values and request a new decision. |
| Transaction rolls back | No partial stock movement, audit of success or print job survives. Retry with the original ID. |

## Bread production and label printing

Preparing ten bread packets produces a plan. Recording completed production is a distinct command. Use the approved recipe version for consumption and ingredient declarations. Check the requested expiry against the product rules. Persist a unique label job with the completed batch. Generate barcodes from the persisted identifiers.

Use installed printer drivers for rendered documents. Test ESC/POS for compatible receipt printers and ZPL or TSPL for compatible label printers. Start scanners in keyboard mode. Test the actual paper dimensions, glyphs, scanner input and barcode readability.

If a printer disconnects after accepting a job, Aurvenik may be unable to tell whether paper came out. Mark delivery uncertain and offer an explicit reprint of the existing label. Never record a second batch to recover a print.

Return to the [development plan](PLAN.md).
