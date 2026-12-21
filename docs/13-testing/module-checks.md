# Changing a module without changing its consumers

Use this procedure for [Decision 013](../17-decisions/013-module-boundaries.md) and the [release checklist](release-checklist.md). A consumer is another part of Aurvenik that uses a published operation. An implementation change should leave its callers, accepted inputs, returned results, errors, permissions and retry behaviour intact. Test behaviour as well as syntax.

## Portable imports

Choose distinct module names wherever Vite probes extensions. In v0.1.96 the Trials import `./Worksheets` reached `Worksheets.tsx` on Linux. On a case-insensitive volume the earlier `.ts` lookup found `worksheets.ts` and the build failed before startup. Preserve existing typed exports when moving the view. The architecture check must reject an import that selects a different source under case-insensitive lookup, including imports inside one owner.

## 1. Find the owner and callers

Run from the project root with Node 24, pnpm 11.25.0 and a full Git checkout.

```sh
pnpm install --frozen-lockfile
node scripts/architecture/index.mjs --compare
node scripts/architecture/index.mjs --json > ../module-inventory.json
```

The JSON is a disposable local report. Leave it out of commits. Its files list shows each function and method with its source line, exported names, resolved imports and owning unit. Its owners list groups dependencies. Follow a file’s imports forward to find providers. Find its path in other files’ import targets to locate callers. The inventory includes nested callbacks, type imports, re-exports and lazy loading. It covers production TypeScript in `modules`, `shared`, `server` and `web`. Tests, assets, tools and generated bundles are separate.

The [owner rules](../../scripts/architecture/boundaries.mjs) group a feature folder or a flat service by responsibility. These units are smaller than business workspaces. The [dependency list](../../scripts/architecture/dependencies.json) states which providers each unit may use. A `type` entry permits only a compile-time dependency. The [public names](../../scripts/architecture/public.json) specify the permitted entry points. Unlisted names stay private to the owner even if another file within it needs a TypeScript export. Both files are reviewed design decisions. Do not regenerate them from failed checks.

## 2. Replace one implementation

A Books approval passes from [the editor](../../web/books/useBooks.ts) to [the route](../../server/books.ts) through `PUT /api/company/books`. The route hands the authenticated actor and proposed command to [Ledger](../../server/ports/organization.ts). [The adapter](../../server/store/books.ts) checks the revision and [accounting rules](../../shared/books/index.ts), then records the approved change in its own transaction. A retry returns the original entry only for the same actor and proposal.

```mermaid
flowchart LR
  Prompt[Ask AI] --> Access[Authorized Books request]
  Access --> Form[Books editor]
  Screen[Manual entry] --> Form
  Form --> Preview[Review draft]
  Preview -->|Owner confirms| Route[Books route]
  Route --> Ledger[Ledger service]
  Ledger --> Adapter[Books storage]
  Form --> Rules[Shared validation]
  Adapter --> Rules
  Adapter --> History[(Private history)]
  Preview -->|Cancel| End[No write]
```

1. Describe the replacement and observable invariants in the task brief. Keep existing callers as tests. Make the private change behind the published operation.
2. Bind a replacement through [application composition](../../server/app.ts). Run [the same requests against different implementations](../../server/ports.test.ts). Check permissions, failures, responses, persisted effects, audit evidence and retries. Keep table handles private. For multi-owner work, [checkout](../../server/store/checkout.ts) shows how to coordinate operations in one transaction.
3. If the change would break a caller, preserve the previous entry point with a compatible adapter. Plan the migration explicitly, including data recovery. A new dependency needs a reason and independent review of the exact edge and names. Keep the old checks.

For checkout, the receipt, batch stock and ingredient usage must agree even after a connection failure. The [checkout coordinator](../../server/store/checkout.ts) checks for a previous sale first. On a new sale it uses [holds](../../server/store/holds.ts), [stock](../../server/store/stock.ts), [material usage](../../server/store/saleMaterials.ts) and [sale records](../../server/store/saleRows.ts) in one transaction. Changing how the material owner calculates usage must keep that operation and its rollback behaviour intact. A print retry only needs the recorded sale.

## 3. Add or change an operator action

Give the owner a [feature registration](../../shared/actions/index.ts) with an operation ID, access rule, example, review policy and destination. Keep private and incomplete requests local. Add a precise [route mapping](../../tests/coverage/routes.ts) and document the human step when a credential, choice, signature, evidence, confirmation or physical act is necessary. A report needs an authorized read and a source for its figures. Check follow-ups with expired access and invalid input.

Use `pnpm docs:actions` to update the [operator guide](../07-ai/action-guide.md). Review its changes. Exercise manual entry and the prompt from matching starting data. Check that a user can correct or cancel a draft and that the same business operation handles confirmation after either path. Test an outage and a role switch. A listed example alone cannot establish those behaviours.

## 4. Verify and release

```sh
pnpm check:drift
pnpm lint
pnpm build
pnpm exec vitest run --maxWorkers=2 --testTimeout=90000 --hookTimeout=90000
pnpm exec playwright test --workers=1 --timeout=90000
```

Install Chromium once as described in the [README](../../README.md). Use isolated practice records. Run the browser cases for the affected workflows and the original practice shift before release. The last command runs the entire browser suite.

| Check | What it catches |
| --- | --- |
| `pnpm check:architecture` | Cycles across files or owners, unapproved dependencies, private imports, misplaced database access and adapter substitution failures. Includes negative examples. |
| `pnpm check:actions` | Stale guidance, missing or duplicate route mappings, missing examples, local dispatch or access mismatches and unauthorized or unsupported report behaviour. |
| `pnpm check:contracts` | Removed paths or exports and incompatible typed operations against P02 and v0.1.79. Supply additional revision IDs as arguments. Only the original raw P02 table handles and one test fixture have a documented migration. Missing Git history fails the check. |
| `pnpm check:drift` | Runs the three checks above. The [GitHub workflow](../../.github/workflows/architecture.yml) also supplies the previous push or pull request base as `AURVENIK_BASE_SHA`, checks the build, runs Vitest and exercises selected browser workflows. |

Ordinary `pnpm build` and `pnpm test` check the current dependency graph and guide without Git history. CI reports a failed run on drift. Requiring a passing check before a merge is a separate repository setting. Review changes to this workflow and the checkers themselves.

Record the actual scope and result for every acceptance ID, including anything untested. Confirm the saved data survives retry and restart. For recovery, stop writes and restore a verified backup into a separate directory with its matching build. Compare totals and audit history before choosing how to recover. Preserve any newer activity. An older binary must never be pointed at newer data without a compatibility review.

## Local enforcement when GitHub Actions is unavailable

The hosted run for v0.1.80 was blocked by GitHub billing before any tests started. [Incident and verification](../18-progress/p02a-evidence.md). Local checks remain available without a hosted runner.

For an otherwise unconfigured clone, use the [pre-push hook](../../.githooks/pre-push) on a single push by inserting `-c core.hooksPath=.githooks` immediately after `git` in the usual push command. This option applies to that invocation only. For routine use in a dedicated clone without other hooks, `git config --local core.hooksPath .githooks` enables it there. If you already use hooks, keep them and call `node scripts/push-check.mjs` with the same Git pre-push input from your existing hook. No installation or change of Git configuration happens during package installation.

Push a clean checked-out branch so tests exercise the commit about to be published. Keep the generated inventory report outside the checkout. The hook checks each distinct previous branch tip with `pnpm check:drift`. New branches use the protected versions. Fetch missing history before retrying. The hook skips tag-only pushes and deletions. Local enforcement can be bypassed and cannot enforce a remote branch rule. Continue the regular build and regression review.
