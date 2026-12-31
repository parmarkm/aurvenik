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
