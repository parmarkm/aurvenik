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

| ID | Implementation and practice observation | Result |
| --- | --- | --- |
| A05 | [Workflow tests](../../tests/workflow-coverage.test.ts) observe registered Fastify endpoints and match the [route map](../../tests/coverage/routes.ts) in both directions. [Action catalogue](../07-ai/action-guide.md) lists roles, examples, controls and service paths. | 99 method/path pairs. 86 have examples, two use specific report topics, one serves reports and ten cover authentication or supporting controls. A missing packaging removal example was detected and added. |
| A06 | [Authorized reports](../../server/assistant/insights/index.ts) and [module actions](../../shared/actions/index.ts) with [catalogue checks](../../modules/operations/catalogue.test.ts). `pnpm check:actions` checks guidance and verifies 15 feature packs, 242 local examples, 29 model-backed examples and 32 report topics. | 422 tests passed. Offline answers, follow-ups, access after sign-out, invalid input and model output, and private-data boundaries exercised. The model only ranks existing dashboard signals when requested. |
| A07 | [API facade](../../web/api.ts) preserves browser imports. [Supplier billing](../../shared/billPrompt.test.ts), [Books](../../tests/business-assistance.spec.ts), [procurement](../../shared/procurementDraft.test.ts), [production](../../tests/production-schedule.spec.ts) and [settlement](../../tests/material-settlements.spec.ts) share the manual forms and confirmation paths. | TypeScript and `pnpm check:contracts 4b37a3a` passed against both releases. No prior public signatures were lost. Dashboard and settings remain available through the original navigation. |
| A09 | `pnpm build` and a 19-spec Chromium sweep of prompt, purchasing, stock, production, shift and counter paths passed. After expanding reports, repeated the mobile follow-up, company counter, business assistance and prompt library checks. [Pagination test](../../tests/insights.spec.ts) now uses typed next and previous requests. | 31 initial cases passed. Six follow-up checks passed. Repeated checkout and typed paging on the updated build. Lint passed. Refactored the one new test size warning and reran that test and linter. |

These checks exercise the application with practice data, deterministic inputs and simulated provider responses. Prompt quality on the shop model and device operations are still open. A catalogue entry demonstrates a supported route. It does not guarantee unrestricted natural language or replace human authorization. The full Vitest run passed 2,796 tests across 226 files on the integrated working tree with three workers. The final paging and report paths were also checked separately.
