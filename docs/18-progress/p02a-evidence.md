# P02-A · Verification log

[Brief](../16-tasks/foundation/P02-A.md) · [Decision](../17-decisions/013-module-boundaries.md)

## Starting review · v0.1.77

At `6504a92` the audit identified 576 production TypeScript files. Route contracts leak persistence factories, the company store assembles Books, and stock workflows directly update shared rows. Prompt examples and dispatch are centrally coupled. Most non-sales requests open a workspace. Multi-line journals, several supplier and calendar fields, and contextual explanations need work. An example in a help list alone does not prove equivalence.

The documentation change redirects the roadmap and current task. Reviewed the starting source, P02 evidence, local links, headings and staged whitespace. No runtime changes or new software tests in this step. All ten acceptance IDs start pending.

## v0.1.78 · Replaceable services and storage ownership

The initial file count of 576 included a Vitest cart fixture. Moved the helper under tests. The production baseline is 575 files. No permission, user interaction or schema change in this increment.

| ID | Implementation and practice observation | Result |
| --- | --- | --- |
| A03 | [Routes](../../server/app.ts) previously inferred the application from `openStore`. [Service contracts](../../server/ports/index.ts) now separate request handling and persistence. [Checkout](../../server/store/checkout.ts) delegates to sale, stock, hold and material operations. | All 36 table declarations are private. No route imports store internals. |
| A04 | [Adapter tests](../../server/ports.test.ts) read the same Books result via memory, serialized and old combined company adapters. [Compatibility checker](../../scripts/compatibility/index.mjs) checked the v0.1.77 public surface. | 1,239 values and 380 type exports passed. Only 13 private Drizzle tables plus one duplicate table export were intentionally withdrawn. Five checker fixtures passed. |
| A07 | [Ownership tests](../../server/store/ownership.test.ts) exercise private handles, duplicate tables, SQL targets and driver imports. Staff activity SQL moved into its owner, retaining the previous trigger body. | Three ownership tests and six adapter and activity tests passed. AI and browser work continues. |
| A09 | `pnpm build` and `pnpm lint` on Node 24 and pnpm 11. Browser run of `company-counter`, `practice-day` and `books-trial`, plus isolated upgrade and restore from the earlier v0.1.70 practice backup. | Five Chromium cases passed including the stock shift, signed close, 320px and 1280px trial balance. Preserved seven profile revisions and selected document versions. Books retry kept one audit event. Two sales totalled ₹360 after retry. Restore matched the original. |

`pnpm exec vitest run server/store/ server/app.test.ts server/books*.test.ts server/ports.test.ts` passed 272 of 273 initially. The dashboard setup hit its explicit 30-second hook limit with overlapping runs. All five dashboard tests passed separately. Rechecked the final ownership and staff audit changes. The compiler and linter passed with 17 existing size warnings and Vite’s large bundle warning. Run `pnpm dev:demo` against practice data. For recovery, stop the application and restore a separate verified backup with its matching build. Never overwrite later transactions. Shop equipment and the real LAN model remain untested.

## v0.1.79 · AI actions and interactive reports

**Follow-up found during A09** — The first checks proved local reports and workspace prompts with the model disabled. They missed a guard on the global prompt-to-editor handoff when the stored setting was off. The A06 and A07 requirement also covers this path. Repeat from a counter with no model configured before closing P02-A.

| ID | Implementation and practice observation | Result |
| --- | --- | --- |
| A05 | [Workflow tests](../../tests/workflow-coverage.test.ts) observe registered Fastify endpoints and match the [route map](../../tests/coverage/routes.ts) in both directions. [Action catalogue](../07-ai/action-guide.md) lists roles, examples, controls and service paths. | 99 method/path pairs. 86 have examples, two use specific report topics, one serves reports and ten cover authentication or supporting controls. A missing packaging removal example was detected and added. |
| A06 | [Authorized reports](../../server/assistant/insights/index.ts) and [module actions](../../shared/actions/index.ts) with [catalogue checks](../../modules/operations/catalogue.test.ts). `pnpm check:actions` checks guidance and verifies 15 feature packs, 242 local examples, 29 model-backed examples and 32 report topics. | 422 tests passed. Offline answers, follow-ups, access after sign-out, invalid input and model output, and private-data boundaries exercised. The model only ranks existing dashboard signals when requested. |
| A07 | [API facade](../../web/api.ts) preserves browser imports. [Supplier billing](../../shared/billPrompt.test.ts), [Books](../../tests/business-assistance.spec.ts), [procurement](../../shared/procurementDraft.test.ts), [production](../../tests/production-schedule.spec.ts) and [settlement](../../tests/material-settlements.spec.ts) share the manual forms and confirmation paths. | TypeScript and `pnpm check:contracts 4b37a3a` passed against both releases. No prior public signatures were lost. Dashboard and settings remain available through the original navigation. |
| A09 | `pnpm build` and a 19-spec Chromium sweep of prompt, purchasing, stock, production, shift and counter paths passed. After expanding reports, repeated the mobile follow-up, company counter, business assistance and prompt library checks. [Pagination test](../../tests/insights.spec.ts) now uses typed next and previous requests. | 31 initial cases passed. Six follow-up checks passed. Repeated checkout and typed paging on the updated build. Lint passed. Refactored the one new test size warning and reran that test and linter. |

These checks exercise the application with practice data, deterministic inputs and simulated provider responses. Prompt quality on the shop model and device operations are still open. A catalogue entry demonstrates a supported route. It does not guarantee unrestricted natural language or replace human authorization. The full Vitest run passed 2,796 tests across 226 files on the integrated working tree with three workers. The final paging and report paths were also checked separately.

## v0.1.80 · Module checks and offline commands

In the first full Vitest run the source changed while tests were running. Seven new prompt guard cases failed in that run. The fresh action run passed all seven. The full suite was repeated with the final production and test sources unchanged.

The first compatibility comparison with v0.1.79 reported a difference on the unchanged generic `definePack` signature. TypeScript built two identities for the conditional type. [Identity verification](../../scripts/compatibility/identical.mjs) now checks the source and each statically imported local dependency before accepting such a comparison. A fixture changes only a re-exported dependency and proves the incompatible signature still fails. The remaining comparisons run normally.

| ID | Verification | Observed result |
| --- | --- | --- |
| A01 | Ran `node scripts/architecture/index.mjs --json` twice and compared the reports byte for byte. See [inventory](../../scripts/architecture/inventory.mjs). | Identical results for 649 production files, 5,128 functions including callbacks, 1,878 export declarations and 271 ownership groups. These are technical units within a single application. |
| A02 | [Owner edges](../../scripts/architecture/dependencies.json), [published paths](../../scripts/architecture/public.json) and the [Books example](../13-testing/module-checks.md) trace calls across boundaries. | 3,384 import records, 342 published source paths. The prior staff/directory runtime cycle was removed. Zero file or owner runtime cycles. |
| A03 | [Route composition](../../server/app.ts), [store composition](../../server/store/index.ts), [transactional checkout](../../server/store/checkout.ts). | Rechecked the v0.1.78 changes. All six service and ownership tests passed. A registered route can use Books independently of company storage. |
| A04 | `pnpm check:drift` from full history, including [compatibility](../../scripts/compatibility/check.mjs) with the previous revision. | v0.1.77 retained 1,239 values and 380 types with only the documented storage migration. v0.1.79 retained all 1,475 values and 419 types. |
| A05 | [Catalogue](../07-ai/action-guide.md) and [workflow checks](../../tests/workflow-coverage.test.ts) compared installed routes, access, supported examples and controls. | All 99 method and path pairs accounted for. No new permission or service operation. See v0.1.79 for the distribution. |
| A06 | [Assistant tests](../../modules/operations/catalogue.test.ts) and [browser follow-ups](../../tests/insights.spec.ts). | 429 action, route and report tests passed. Incomplete recipe yields and follow-ups without a report stay local. Only an authorized report can supply follow-up records. |
| A07 | [Disabled model](../../tests/local-assistant.spec.ts) and [manual menu](../../tests/menu-management.spec.ts) verified while using the shared editors. | Resolved the v0.1.79 handoff issue. Reached order, menu, recipe and held orders. Edited and cancelled a material receipt without a write. The recipe API proposed a yield of 10 and stopped at review. |
| A08 | [Boundary tests](../../scripts/architecture/boundaries.test.mjs), [contract tests](../../scripts/compatibility/check.test.mjs) and [workflow](../../.github/workflows/architecture.yml). | All 14 checker fixtures passed, including deliberately broken dependencies, private references, cyclic imports and missing or changed exports. Builds and tests check the graph and prompt guide locally. Push and pull request checks are configured. Hosted status and branch protection are separate. |
| A09 | `pnpm build`, `pnpm lint`, full Vitest with four workers, selected Chromium tests with one worker and the isolated v0.1.70 upgrade and restore. | All 2,803 tests in 226 Vitest files and 47 Chromium cases in 23 selected specs passed. All 12 browser specs in the workflow were exercised locally. Recovery results are below. |
| A10 | [Agent instructions](../../AGENTS.md), [module procedure](../13-testing/module-checks.md) and [release checklist](../13-testing/release-checklist.md). | The release process requires unchanged consumers, a prompt and manual comparison, a drift check and evidence for each brief. Checked tracked Markdown links, anchors and staged whitespace. |

The [practice shift](../../tests/practice-day.spec.ts) verified 10 produced, 7 received, 5 sold, 3 in the bakery and 2 at the outlet before disposal. One unit of approved waste left 1 in the outlet. The signed close, retry, restart, cutoff and expiry checks passed. The separate upgrade and recovery trial preserved seven profile revisions and two document versions. Retrying the ledger command produced one audited revision. The original ₹180 sale survived restart and retry, and the second intentional sale brought the total to ₹360. Restoring the backup in a separate directory with the earlier build reproduced the original records.

Run `pnpm dev:demo` for practice. The compiler and lint passed. Ten size warnings remain in test files and Vite still warns about a large client bundle. The module checks protect published contracts and known behaviours. They cannot infer an undocumented change of meaning, verify every possible phrasing or approve a live rollout. The physical shop, real LAN provider and production data were outside this trial. For recovery use a separate verified backup and matching build as described in the module procedure. P03 has no implementation in this release.

### Hosted verification after v0.1.80

GitHub accepted `3cb70b7` on main and registered the workflow. [Run 50585379517](https://github.com/parmarkm/aurvenik/actions/runs/50585379517) failed before assigning a runner. GitHub reported an account billing lock. No hosted test ran. The practice results above are local. Keep the hosted check visible as blocked until a successful run is observed.

**A08 and A10 follow-up** — Provide an optional repository hook to run the same drift checks before a branch push from a clean checkout. Compare against the actual remote tip supplied by Git. Reject a mismatched checkout or failed check. Leave existing hooks and billing settings untouched. Verify the gate without changing application behaviour.

## v0.1.81 · Local release checks

The [Git hook](../../.githooks/pre-push) runs only when explicitly selected. Installation, account settings and working application code are unchanged from v0.1.80. Its practice results carry forward. The hosted runner is unverified until GitHub permits execution.

| ID | Verification | Result |
| --- | --- | --- |
| A08 | `node --test scripts/push-check.test.mjs` and a direct invocation using a dirty checkout. | Four fixtures passed. Verified remote base selection, new branches, deletion and tag filtering, wrong revision, mid-run changes and failure propagation. The actual hook rejected the dirty checkout with exit status 1. The release push uses the hook to compare the outgoing commit against v0.1.80 before transfer. |
| A10 | [Setup and scope](../13-testing/module-checks.md#local-enforcement-when-github-actions-is-unavailable), [README](../../README.md) and staged checks. | Verified the hook executable bit, links, anchors and staged whitespace. Use a clean checkout with full history. Existing hook configuration is untouched. |

The optional check runs locally. Only a successful hosted run and configured repository rules can provide a hosted merge requirement. No shop or new application behaviour is included in this follow-up.
