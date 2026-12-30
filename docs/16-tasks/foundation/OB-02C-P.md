# OB-02C-P · Authorize one recipe revision for counter sales

30 December 2026 · P10 · **Owner approved OB-02C-P only** from `8fe592e`. Keep [OB-02C payment enforcement](OB-02C.md) paused. Website SMS-01-W01 is independent.

**Outcome.** Recipes can establish whether the Owner has cleared the exact current made-to-order recipe for sale. Finish and verify this prerequisite before a separate Owner decision on the counter change.

## Why this needs a decision

At `ef65817` the [recipe contract](../../../shared/recipes.ts) has a revision, ingredients, optional yield and optional packaging. [Editing a recipe](../../10-modules/06-recipes/counter-recipes.md) already requires review. [Trial promotion](../../../server/store/studio/commands.ts) can publish a production revision and SOP. Neither the current [recipe read](../../../server/store/recipes.ts) nor an empty packaging list establishes that this precise version was released for counter use. Requiring such proof changes the existing rule. It must not be inferred from a save, name, template, import or older approval.

**Approved policy.** The Owner clears a product revision once for the installation’s shared recipe, across its mapped selling outlets. Physical stock and sellability remain outlet-specific. If outlets require different recipes or clearance, stop and revise the scope before coding. A change to ingredients, yield or packaging makes the prior clearance historical. An unaltered serving recipe needs no repeated Owner action per sale. An item with no disposable packaging can be explicitly marked **None required**. Do not make up a cup or wrapper to pass a check.

## One state change owned by Recipes

| Public operation proposed for v1 | Contract |
| --- | --- |
| `readSaleRecipeApproval` | Accept the exact product and recipe revision under verified installation scope. Return `approved`, `pending`, `revoked` or `stale` with a decision revision and safe reason. Missing or unavailable evidence cannot approve. Return detailed composition and decision history only to permitted users. Reads have no effects. |
| `setSaleRecipeApproval` | Accept an operation ID, product ID, expected recipe and decision revisions, target `approved` or `revoked`, packaging selection and reason for withdrawal. Resolve actor, installation and time on the server. Require an explicit current Owner confirmation. Return the committed decision reference, state and revision. No publication, menu edits, stock movement or billing. |

Only Recipes owns the decision and writes a minimal audit of actor, installation, product, recipe and decision revisions, operation, packaging decision, outcome, reason and time. Use an injected public menu read for the active mode. Bind approval to the exact reviewed quantities and actual per-serving packaging list or an explicit empty choice. Require measured ingredients, valid material identities and yield of 1–999. Reject an empty choice for a nonempty list. Approval does not assert current stock availability. Revocation must remain possible if the item has become invalid.

Check role, session, same-origin protections and scope on review and commit. Serialize decisions against edits and settlement. Deny an unauthorized request without returning a recipe. Reject stale revisions and a changed payload under an existing operation ID. Replaying the same authorized command returns its saved result without reinstating an old approval. Repeating the current target creates no additional decision. A crash leaves either the whole change with its evidence or neither. No module outside Recipes may read the storage, write a clearance or duplicate the rule.

Before adding storage, review the schema, migration, restricted ownership, concurrent transaction, backup and restore plan. Existing rows start unreviewed. Rehearse on a closed practice copy. Do not clear an entire catalogue, infer approval from existing sales, modify historical movements or backfill a signature. Restoring an old approval over a later withdrawal is unsafe. Stop service for reconciliation if the latest decision cannot be established.

## Manual and AI access

- **Recipes → Select item → Sale review** or **“Show the sale review for Cappuccino.”** Resolve a unique product through the same authorized read. Show exact revision, ingredients, yield, packaging, existing status and the effect of an edit. Production staff retain their existing recipe permissions. The Owner alone can decide. The counter receives a safe readiness reason through OB-02C.
- **Review for sale** or **“Prepare Cappuccino for sale approval.”** Open the same draft. The Owner checks the displayed revision and selects the packaging decision. Only **Confirm approval** calls the setter.
- **Withdraw clearance** or **“Review withdrawing Cappuccino from sale.”** Explain the impact on new payments and open orders. Require a human reason and confirmation. Never change a settled sale. Closing either review does nothing.

Keep the existing [role policy](../../../modules/staff/index.ts). Use local intents, the same review state in either direction, current server authorization and manual controls when AI is unavailable. Never send recipe details to a remote model. Include supported examples in the catalogue and guide with the implementation. Exclude new roles, hardware, checkout enforcement, trial policy changes and other workflows.

## Implementation and storage review

The installation is one local store. Add an installation identifier generated once on first migration, an append-only decision history unique by product and decision revision, and a retry record keyed by operation ID within that store. Keep the decision reference, reviewed recipe and menu revisions, actor, timestamp, packaging choice and reason. Only Recipes initializes and writes these records. No new database account, external service, backfill or grant. A fresh installation must reject another installation’s review. Restore the complete closed store as a unit, including history and retry records. Never run two writable copies of one identity.

Expose two optional v1 operations on the Recipes port to preserve existing consumers. Use `POST /api/recipes/sale-review` for the production role and `PUT /api/recipes/sale-approval` for the Owner only. Scope and actor come from the authenticated request and local store. Require a matching installation and menu, recipe and decision revisions from the review on every new command. Reject malformed input, mismatched scope and stale decisions. Keep the current menu read and material identity checks behind injected operations. Use the serialized local transaction and recheck the session at the write. Never reuse an operation ID across actors or payloads. Allow withdrawal for an inactive product. Make the new controls explicit about the deferred checkout rule.

Extend the Recipes action pack, local parser, authenticated routes, port, recipe store, API client and workspace. Review the additive public names and allowed dependencies. Keep other workspaces and existing edit requests unchanged. Use the normal module checks, a practice upgrade from `8fe592e` and a closed-copy restoration. The four acceptance IDs below remain the release gate.

## Pending proof and stop

| ID | Acceptance example |
| --- | --- |
| OB-02C-P01 | New, seeded, imported and promoted recipes without explicit clearance remain pending. An Owner reviews revision 5 and confirms tracked cups. A different product with the same name remains pending. |
| OB-02C-P02 | A measured no-packaging drink needs an explicit choice. Fail on invalid yield, materials or mode. A revision 6 edit prevents approval from the old review and invalidates revision 5 for new payments. |
| OB-02C-P03 | Cancel, deny a chef or cashier decision, revoke an Owner session, switch installation and retry a stale view. Compare both input methods, keyboard, phone, manual-only and no external model. |
| OB-02C-P04 | Race approve, edit and withdraw. Retry after restart and lost reply. Check one ordered history, no revived decision, no sale or stock effect and unchanged recipe, trial and menu consumers after upgrade and restore. |

Extend the Recipes contract, authorization, concurrent store and browser suites. Run `pnpm exec vitest run server/store/recipes.test.ts server/store/recipeYield.test.ts` plus the new cases, [module checks](../../13-testing/module-checks.md) and [release checklist](../../13-testing/release-checklist.md). Record the decision and actual evidence, update the handoff and verify the GitHub commit. Stop before OB-02C enforcement. If the policy is declined, record the alternative evidence required by OB-02C before proceeding.
