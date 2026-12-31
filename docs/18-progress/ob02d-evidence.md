# OB-02D · Practice implementation log

31 December 2026 · [Approved brief](../16-tasks/foundation/OB-02D.md) at `ff9f3d9` · [Implementation boundary](https://github.com/parmarkm/aurvenik/commit/9e473e8d135b5027f2f1ded9d26c0a19f89057fd) · [Operator workflow](../10-modules/18-pos/preorder-permissions.md)

## Owner policy prerequisite

The Owner can prepare a role matrix and field selections for the mapped outlet. The directory and Workforce supply accounts, active status and site. Staff owns the private policy history. The new optional settings port, route, local prompt parser and Settings panel share the same typed policy. The server verifies the current Owner, canonical target, actor, revision and directory before publication. The version chain retains the old target for review. A new revision restores earlier choices. First installation derives the editable starting point from existing permissions. Delegation stays inactive in this checkpoint.

- [Policy tests](../../server/store/preorders/policy.test.ts) cover seven independent actions across all roles, four combinations of buyer fields, unassigned access, forged Owner identity, wrong outlet, invalid input, altered proof, competing and repeated saves, no-op, restoration, disk restart and a replacement service.
- [Browser check](../../tests/preorder-policy.spec.ts) exercised a manual change, local prompt preparation of a second change, keyboard confirmation, role switch, Settings denial and the 375 px layout. The local tsx CLI socket was unavailable. A disposable Playwright configuration started the unchanged fixture with `node --import tsx` and Chromium headless shell.
- Checked the added dependency names and exported types in the architecture inventory. The new storage owner imports only the transaction and existing company, site, directory and duty operations. No raw table crosses the boundary. The guide was generated from the action catalogue. The first combined focused run passed 1,040 checks including workflow coverage and ownership. A malformed-input test initially used a TypeScript excess property literal. The test now passes that same malformed object through a variable to exercise runtime validation.

This checkpoint does not establish end-to-end enforcement. Keep OB-02D-01 through OB-02D-08 open until all callers and recovery have been exercised. No approval for shop use.

## Billing identity prerequisite

[Settings checkpoint](https://github.com/parmarkm/aurvenik/commit/01790f0c75cbfb695d93e3eea66044a6a52dd11f) passed the build and drift check against the approved implementation boundary. The [identity cases](../../shared/billing/pickup.test.ts) use the existing Billing fixture. The partial booking identity stays in private event metadata. Unaddressed retail estimates use the existing assessment. A named invoice needs a validated completion, with no replacement of the original buyer or previously supplied fields. The Owner bill input and Customer schema are unchanged.

All 36 shared Billing tests passed, including the four optional-field combinations, malformed facts, conflict and unmodified legacy booking cases. The architecture check and TypeScript build passed. The next checkpoint connects the scoped port and authorized counter review.

## Scoped Billing port

[Identity checkpoint](https://github.com/parmarkm/aurvenik/commit/0a05241c4224bc2cb51918dab9b433968be6e693). The [counter tests](../../server/store/billing/pickups.test.ts) passed all three initial cases. The scoped operation requires a current grant before opening, reviewing, posting or recovering. It binds the reviewed terms, allocation, operator, request and policy. A tagged event distinguishes a counter operation from a general Owner command. Retrying one booking returned the same reference. Two competing full-stock reservations yielded one winner. Cancelling released the stock once. The private completion test issued once and allowed a separate handover check only after payment. The architecture check found no owner cycle.

### Next step · compatibility

Apply the same live decision to the existing Owner booking calls, PAY-03 and PAY-04. Keep the old guards before the first publication. Restrict the new route exception to the existing payment methods and their authenticated policy check. Keep the nonce, actor and policy revision in confirmation checks. Scope receipt queries by the original booking site. Compare the behaviour of an unconfigured copy and an activated copy. Count affected open bookings through a read supplied by Billing. Guard an active history against truncation with a separate append-only activation record per revision. Exercise rollback and recovery on a closed copy.

## Existing payment and Owner callers

[Scoped port checkpoint](https://github.com/parmarkm/aurvenik/commit/d71947870c8b1577cea12545d335a43df6458bbe). Owner commands now check the mapped order before review or replay. Activated PAY-03 and PAY-04 operations read the current decision again inside their transactions. PAY-04 also compares directory and outlet policy revisions. Listing receipts uses Billing’s existing source with an optional outlet filter. Staff owns a publication marker per policy revision. A missing marker or mismatched history stops access. Billing supplies an open booking count for the settings review without sharing tables.

All 154 tests in 15 files passed for Billing, Refunds, staff route policy and the pre-order policy. [Payment cases](../../server/store/billing/pickupPayments.test.ts) observed ₹200 on day one, ₹300 on day two and one ₹500 sale, a separate handover operator, stale reviews, withdrawn Owner access, one terminal winner and one confirmed payout. Type checking flagged a 403 created with the Billing input error type. The scoped denial now uses the directory error contract. Type checking and architecture passed on repeat. The remaining step is the Sales and assistant connection, followed by full release checks.

### Verification corrections

The first baseline comparison caught a return-type change in the existing refund authorization function. Preserve its public string result and add an internal decision for the payment adapter. Do not waive the compatibility check. Recheck the current POS mapping on scoped final billing, return only outlet and booked timing with the masked booking result, and validate loss of access and exact stock counts with additional practice cases. Use a fresh closed v0.1.108 store to compare stock, an earlier receipt and the next intentional sale. On the first restore the test compared the JavaScript prototype of a dictionary with a JSON object. Compare their serialized data in the repeat.

### Session projection correction

The first full browser run caught an extra access request on established barcode, kitchen and receipt screens. Preserve those callers and their strict request checks. Include the optional effective grant in the existing authenticated session response instead. Omit it before activation. Return an unavailable state if the decision cannot be read. Keep every business request independently authorized. Use the existing session refresh on focus and after a settings change. The role exercise must rotate test accounts within the unchanged three-active-account limit.

### Prompt discovery

The server and editor check the activated grants. The prompt browser also needs the same filter so someone without a Sales report can find an assigned action and a revoked operator stops seeing that example. Keep its existing signature compatible with offline callers. Check Owner-only Billing variants before routing. The session watcher used for private work should also guard the activated booking form.

## Results by acceptance ID

**v0.1.109 · Independent local practice.** The [compatibility checkpoint](https://github.com/parmarkm/aurvenik/commit/68f74a6cb5e72bc90ee6f1eef6107e687baf1bdb) precedes the Sales integration. The [screen and prompt walkthrough](../10-modules/18-pos/preorder-permissions.md) lists each entry point. Results combine module tests with exercised workflows. Tests used fictional accounts and sample rates.

| ID | Action and implementation | Observed practice result |
| --- | --- | --- |
| OB-02D-01 | [Book pickup](../../server/store/billing/pickups.ts) by button or “Start a pickup booking for two loaves” | [Stock and audit](../../server/store/billing/pickupIntegrity.test.ts) started with three after a prior sale. Two reserved, one free, three physically present. The Owner register showed the same B reference. One booking activity used the operator’s name. The sale total, order count and ledger stayed unchanged. The reservation path makes no kitchen request. |
| OB-02D-02 | [Current staff decision](../../server/store/preorders/access.ts) on each route | [Seven roles](../../tests/pickup-access.spec.ts) exercised seven prompt decisions, authenticated reads, screen controls, assignment and revocation. The test rotated accounts to respect the three-active-account limit. [Policy cases](../../server/store/preorders/policy.test.ts) isolated each grant, wrong outlet, unassigned identities and forged Owner access. Staff without report rights reached the limited panel. |
| OB-02D-03 | [Identity and invoice completion](../../shared/billing/pickup.ts) on the private form | [Four field pairs](../../shared/billing/pickup.test.ts) produced valid estimates and complete invoice buyers while keeping original details unchanged. [Input cases](../../server/store/billing/pickupIntegrity.test.ts) rejected old consent, invalid quantities, unauthorized fields, changed buyer and inactive mapping. IST rolled over at 18:30 UTC. [Browser exercise](../../tests/pickup-counter.spec.ts) completed missing fields before issue. [Existing document checks](../../tests/billing-orders.spec.ts) cover browser issue and retrieval. Physical printing remains unverified. |
| OB-02D-04 | [Review and allocation](../../server/store/billing/pickupReview.ts) before confirmation | [Contention](../../server/store/billing/pickups.test.ts) produced one winner for the last eligible allocation. A late pickup, duplicate or mixed unsupported order stopped. [Ordinary sale race](../../server/store/billing/pickupIntegrity.test.ts) admitted one of two requests. [Stock](../../server/store/stockRule.test.ts), [holds](../../server/store/heldStock.test.ts) and [billing](../../server/store/billingCheckout.test.ts) check receipt, transit, expiry and competing reservations in their owning modules. |
| OB-02D-05 | [Save and recovery](../../server/store/billing/pickupStatus.ts) using the original operation ID | [Browser interruption](../../tests/pickup-counter.spec.ts) dropped a committed reply, reloaded and found B2 without another write. [Integrity exercise](../../server/store/billing/pickupIntegrity.test.ts) rolled back a reservation and activity on final session loss, then completed a deliberate retry. A separate restored store recovered the same reference. An altered proof, changed day, another actor and withdrawn grants failed. The booking activity omitted the fictional buyer. |
| OB-02D-06 | [Final billing and pickup](../../server/store/billing/pickupPayments.test.ts) via the same Billing transaction | Day one had ₹200 cash, no orders. Day two had ₹300 cash and one ₹500 bill, even on retry. A different authorized account could check collection. The [mobile exercise](../../tests/pickup-counter.spec.ts) stopped handover before issue. [Repricing](../../server/store/billing/pickupIntegrity.test.ts) blocked issue below the advance. [PAY-03](../../server/store/billing/advances.test.ts) retained the original no-advance rule. |
| OB-02D-07 | [Cancellation and separate payout](../../server/store/refunds/index.ts) by screen and local request | [Payment tests](../../server/store/billing/pickupPayments.test.ts) left ₹200 refundable after cancellation. Approval alone moved no cash. A revoked approver and stale payout were refused. An exact payout retry returned one result. Concurrent issue and cancellation had one winner. [Unfunded cancellation](../../server/store/billing/pickups.test.ts) released once. [Refund screen](../../tests/preorder-refund.spec.ts) exercised human confirmation and recovery. |
| OB-02D-08 | [Owner policy](../../server/store/preorders/index.ts), [Settings](../../tests/preorder-policy.spec.ts) and [local assistant](../../tests/pickup-access.spec.ts) | Settings saved two revisions by keyboard and local prompt at 375 px. The policy tests exercised a replacement service, competing updates, no-op, exact repeat, restart, audit and rollback by new revision. The counter remained usable without model credentials. The local session and restore checks below used isolated data. |

## Upgrade and rollback

1. Stop the practice server after reconciling outstanding actions. Preserve a closed copy of the data directory. Start the upgraded version on a different copy. Never start two versions against one store.
2. The store creates the Staff policy log and publication markers. No entries means previous permissions. After activation an inconsistent log stops pre-order access. The Owner can still administer the policy when business grants have been removed. A site mismatch or damaged history requires recovery. Do not erase or reseed the tables.
3. Compare the Owner register, sales and available stock. In Settings check the outlet, named accounts, roles and uncovered actions. Publish after review. Roll back a policy through **History → Prepare revision** and confirm a new revision. This does not cancel an order or reverse payment.
4. For an installation rollback stop writes and reconcile new orders, money and stock. Restore the old closed copy in isolation and compare again before use. Keep the later copy for reconciliation. Never overwrite unreconciled data.

A store created from `9e473e8` contained one ₹180 sale and eleven free loaves. Its closed copy reopened with identical stock and original receipt. An exact replay kept ₹180. After restart the next independent payment took the total to ₹360 and left ten loaves. Separately, three disposable copies with a missing policy entry, missing publication marker or malformed policy each refused policy, advance and refund reads. An unrelated sales read still worked. The [practice shift](../../tests/practice-day.spec.ts) covers the 10 → 7 → 5 stock sequence, signed close and restart.

## Verification

The [first run](https://github.com/parmarkm/aurvenik/actions/runs/52878791389) passed the three unit groups. Browser tests exposed the extra request described above and a separate account-switch timeout. The old barcode, hold, kitchen, invoice, receipt and routing fixtures retained their strict expectations. The new role test originally tried to create a fourth active account. It now retires each extra test account first. The prompt browser assertion now uses the accessible name including “Review”. A malformed test input used a widened consent literal. The fixture now sends the malformed object at runtime without changing the accepted schema.

The account-switch test intermittently reached its 90-second limit during cleanup. A traced repeat reached the last signed-out assertion in both tabs and closed the second tab. The test still held the main page open while shutting down its private Fastify server. Close both test pages and release their remaining test connections before waiting for server shutdown. Keep the original assertions, account limit and timeout. This affects only the isolated two-tab fixture.

The [second run](https://github.com/parmarkm/aurvenik/actions/runs/52879548485) passed **4,019 Vitest cases in 351 files** across three groups (1,338 + 1,254 + 1,427). Chromium passed 328 of 329 cases (58 + 54 + 53 + 55 + 59 + 49). The remaining account-switch test hit the fixture timeout above. After the cleanup correction both account-switch cases passed three consecutive times locally. The original failed runs are retained. A separate live-policy exercise in a temporary practice database reversed the field rules after each of four B references. Each issued document contained the completed buyer, a second document read returned the identical result, and only four sales existed. When an Owner revocation reached the transaction first, the competing confirmation returned 403.

Local checks used Linux, Node 24.22.3, pnpm 11.25.0, the frozen lockfile, a cached installation and Chromium headless shell. The disposable browser launcher used the unchanged fixture through `node --import tsx`. The browser suite ran against local test stores without a configured model. The practice runs used temporary GitHub test branches with read-only checkout and no deployment step. The runner split the existing tests by file. It is excluded from the application commits.

- `pnpm docs:actions` regenerated the action guide. `pnpm check:drift` passed the architecture checks, eight ownership and port tests, 1,060 action and workflow checks and compatibility against `6504a925f6`, `7a492fdd9a` and `9e473e8d13`. The earlier action count was one higher because the separate access endpoint was removed. The current runtime graph has no cycles.
- `pnpm lint` reported 0 errors and 64 length warnings. `pnpm build` passed. Vite flagged a bundle over 500 kB. Review the scoped editor, staff routing and payment adapters before extending them. Checks above overlap the full suite.
- [Website W03](https://github.com/parmarkm/nuark/blob/274b73a5068ff2424b403172bf226bf3373aefe8/horizons/SMS-01-W03-evidence.md) has separate evidence. The four shared documents match byte for byte. No connected case or external delivery was attempted.

The [final GitHub repeat](https://github.com/parmarkm/aurvenik/actions/runs/52880350204) passed all three jobs with the release application and test sources. Results included 198 focused Vitest checks, six prompt and permission browser cases and four account-switch checks across two runs. Lint and build passed. The original failed full browser run was not relabelled. Across runs, all **329 distinct browser cases** and all **4,019 Vitest cases** passed. The last focused run includes the prompt discovery correction and fixture cleanup. All eight acceptance IDs have practice results. Review the limitations below before a shop trial.

### Reproduce on isolated practice data

```sh
pnpm install --frozen-lockfile
pnpm docs:actions
AURVENIK_BASE_SHA=9e473e8d135b5027f2f1ded9d26c0a19f89057fd pnpm check:drift
pnpm lint
pnpm build
pnpm exec vitest run --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000
pnpm exec playwright install chromium
pnpm exec playwright test --workers=1 --timeout=90000
```

**Stop for Owner review.** No live model, LAN trial, shop hardware, thermal output or physical collection was verified. A paid status permits a collection check. It does not establish who took the goods or prevent repeat physical collection. Use the Owner’s control for unresolved operations. Production promises, custom cakes, real tender, connected AUR and the next brief require separate decisions.
