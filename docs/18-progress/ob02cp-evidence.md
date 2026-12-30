# v0.1.107 · Recipe clearance practice evidence

30 December 2026 · P10 [OB-02C-P](../16-tasks/foundation/OB-02C-P.md) · [Operator steps](../10-modules/06-recipes/sale-clearance.md) · [Current handoff](current-status.md)

**All four acceptance IDs passed in practice.** The Owner approved the prerequisite from `8fe592e`. The [implementation brief](https://github.com/parmarkm/aurvenik/commit/246a207ac11dc9c2fa2103e7efa1300a6098dbba) was committed and verified on main before application edits. The v0.1.106 checkout remains in effect. A saved sale decision does not collect payment, release a recipe into production, move stock or issue a bill. Stop before [OB-02C](../16-tasks/foundation/OB-02C.md).

## Acceptance evidence

| ID and operation | Implementation and test | Observed in isolated practice |
| --- | --- | --- |
| OB-02C-P01 · Production review and Owner clearance | [Contract](../../shared/recipes/approval.ts), [decision logic](../../server/store/recipes/approval.ts), [store cases](../../server/store/recipes/approval.test.ts), [name and identity cases](../../server/store/recipes/approvalScope.test.ts) | A seed and a new recipe started pending. After three yield changes and a cup edit, approving revision 5 recorded one tracked decision. An identically named second product remained pending. [Reference import](../../server/store/studio/references.test.ts) and [trial promotion](../../server/store/studio/release.test.ts) created no counter clearance. A Studio reference cannot serve as the menu item. |
| OB-02C-P02 · Review a changed version | [Store cases](../../server/store/recipes/approval.test.ts), [scope checks](../../server/store/recipes/approvalScope.test.ts), [screen cases](../../tests/sale-review.spec.ts) | Refused unknown or unsuitable products, missing or invalid yields, unmapped ingredients, a mismatched packaging choice and stale menu, decision or recipe input. Version 6 needed a fresh explicit choice of no packaging. An archived approved item remained withdrawable. |
| OB-02C-P03 · Owner, staff and AI | [HTTP and role checks](../../tests/sale-review-api.test.ts), [local actions](../../shared/actions/recipes.ts), [shared dialog](../../web/recipes/SaleReview.tsx), [browser cases](../../tests/sale-review.spec.ts) | Production staff could inspect, only the Owner could decide. Unauthorized, forged, wrong-origin, signed-out and wrong-installation requests could not write. Cancelling a manual review left no decision. Both prompt entry and manual completion worked offline with keyboard at 375 and 1280 px. No request to the recipe model endpoint. |
| OB-02C-P04 · Repetition and recovery | [Retry and history records](../../server/store/recipes/approvalRows.ts), [race, rollback and restart](../../server/store/recipes/approval.test.ts), [lost reply](../../tests/sale-review.spec.ts) | Concurrent duplicates and repeated target state left one decision. Changed actor or payload failed. A late access loss rolled back both inserts. Approval, edit and withdrawal serialized. The browser reused the same ID after a lost reply. Restart and closed-copy restore kept the withdrawal effective. Receipt, stock and inventory comparisons passed. |

## Contract and ownership checks

- The [production port](../../server/ports/production.ts) adds two optional methods. Existing callers can still supply list and save alone. The [route](../../server/recipes/sale.ts) takes the actor from staff authentication, checks origin and uses a request-bound session check. The [staff policy](../../server/staff-policy.ts) enforces production read and Owner write. The local parser uses the same roles, confirmation and form. The website has no access to these operations.
- Only Recipes owns the three additive tables. The decision key is product and sequence within this store. The replay record binds an operation to the authenticated actor and canonical command. Recipes checks the current menu and recipe in one transaction. It uses the inventory catalogue’s named material identities, including existing balances, without claiming stock availability.
- Reviewed the new [dependency edges](../../scripts/architecture/dependencies.json) for staff identity and permission checks, typed port, material reads and local action parsing. [Public additions](../../scripts/architecture/public.json) cover the two schemas, request and result types, reviewer, session validation, parser and client operations. No new package, access role or cross-owner table write. The existing recipe details and prompt components continue to accept their old callers.
- The first compatibility pass found required screen callbacks and the first workflow run found missing route mappings. Kept the callbacks optional and added both [workflow entries](../../tests/coverage/production.ts). A later type check caught a widened confirmation type after extraction. The final build and drift run use the corrected type.

## Reproduction

Linux, Node 24.22.3, pnpm 11.25.0, isolated PGlite stores and Chromium. The frozen install used the cached dependency store with `--offline`. The local sandbox disallowed the tsx command’s IPC socket. The temporary Playwright configuration changed only the test server launcher to `node --import tsx tests/fixture-server.ts`. The checked-in launcher and application were unchanged. The commands below use the normal checkout launcher.

```sh
pnpm install --frozen-lockfile
pnpm docs:actions
AURVENIK_BASE_SHA=246a207ac11dc9c2fa2103e7efa1300a6098dbba pnpm check:drift
pnpm lint
pnpm build
pnpm exec vitest run --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000 tests/sale-review-api.test.ts server/store/recipes/ server/store/recipes.test.ts server/store/recipeYield.test.ts server/store/studio/ server/store/{products,menuRules,stock,saleMaterials,saleMaterialsStock,billingCheckout,holdCancellationStock}.test.ts tests/{menu-api,hold-cancellation-api}.test.ts tests/recipe tests/assistant tests/checkout tests/holds-api web/recipes tests/staff server/store/staff server/store/hold server/store/menu server/store/checkout server/store/products server/store/materialCatalog server/store/saleMaterials server/store/billingCheckout tests/stock web/products modules/recipes
pnpm exec vitest run --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000 tests/sale-review-api.test.ts server/staff.test.ts server/staff-policy.test.ts web/staff/access.test.ts server/store/recipes/ web/recipes/
pnpm exec playwright test --workers=1 --timeout=90000 tests/{sale-review,recipe-import,recipe-access,recipe-run,recipe-release,recipe-inventory,recipes,recipe-worksheet,recipe-comparisons,recipe-catalog,recipe-packaging,recipe-to-batch,batch-yield,cafe-materials,counter-shift,practice-day,checkout,checkout-tender,hold-cancellation,hold-amendment,stock-pos,local-assistant,prompt-library,browse-prompts}.spec.ts
```

| Checks | Evidence |
| --- | --- |
| Architecture and compatibility | 23 checker cases, 8 ownership and service checks, zero active dependency cycles. Public type comparisons passed against `6504a925f6`, `7a492fdd9a` and `246a207ac1`. |
| AI and workflow catalogue | 1,039 cases passed. The generated [guide](../07-ai/action-guide.md) includes all three local prompts. |
| Relevant module, API and staff tests | 339 passed in 39 files. A separate overlapping access and recipe run passed 149 in eight files, including the additional origin rejection. Do not sum these totals. |
| Browser | 46 Chromium cases passed, including four clearance cases, recipe and trial regression, local prompts, kitchen orders, checkout, a signed practice close and the 10 produced → 7 transferred → 5 sold shift. |
| Build and lint | Type check and production build passed. The bundle size warning remains. Lint reported zero errors and 27 length warnings. |

## Upgrade rehearsal

1. Used an isolated copy of `8fe592e` with a mapped practice outlet and an existing Iced Latte recipe. Paid the ₹180 practice order. Recorded the menu, recipes, inventory, stock and receipt. Closed the old store and copied the directory.
2. Opened the working copy with the candidate. The four snapshots and original receipt matched. Replaying the original operation left one sale. The old recipe was pending. Approved it with explicit no packaging and compared both inventory snapshots again.
3. Closed and reopened the candidate. Retried the same clearance request and received the same decision. There was one history entry. Replaying the receipt still left one sale. A separate intentional order brought the total to ₹360.
4. Restored the untouched backup separately with v0.1.106. It retained the original ₹180 receipt, menu, recipes and counts. Never apply this test backup over later business activity. For a real upgrade retain all later withdrawals and reconcile before reopening.

## Stop

Practice evidence only. No real ingredients, staff, hardware, field LAN, external model, hosted connection, payment enforcement or SMS transaction was tested. The separate Nu’Ark W01 checks at `314d772` leave delivery disabled. The next decision is whether to wire the OB-02C checkout rule after Owner review.
