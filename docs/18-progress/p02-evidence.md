# P02 · Company books practice evidence

[Decision](../17-decisions/012-practice-books.md) · [Briefs](../16-tasks/foundation/P02.md) · [Owner guide](../10-modules/30-finance/books.md) · [Current handoff](current-status.md)

[Planning revision](https://github.com/parmarkm/aurvenik/commit/1b4c48a) preserved v0.1.70 and checked 923 local links and 24 heading targets across 89 Markdown files. All seven release briefs and 14 acceptance examples preceded the first code change.

Use Node 24, pnpm 11.25 and Chromium with fictional records. For each version run `pnpm build`, `pnpm lint`, `pnpm exec vitest run books server/staff-policy.test.ts modules/operations tests/assistant-routing.test.ts` and `pnpm exec playwright test tests/books*.spec.ts tests/company-counter.spec.ts`. Some runs include additional regressions. [Owner access](../../server/books.test.ts), [local routing](../../shared/books/routing.test.ts), [account switch](../../tests/books-switch.spec.ts), [transaction and restart](../../server/store/books.test.ts) and [checkout](../../tests/company-counter.spec.ts) are shared controls. The [editor](../../web/books/Books.tsx), [validation](../../shared/books/index.ts) and [history store](../../server/store/books.ts) operate on the same reviewed company revision.

**Upgrade and recovery on each candidate.** Archive [v0.1.70](https://github.com/parmarkm/aurvenik/tree/2543c4a). Prepare a stopped practice counter with three users, a ₹180 sale, a reserved cart, stock, material records, two sites, registrations and a profile including two file versions. Open a copy in the candidate. Compare records, create Bank, retry, restart, verify replay and a single redacted audit. Replay checkout then deliberately sell again for ₹360 total. Restore a second untouched copy using the original build and verify the original data. No in-place downgrade.

**Limits.** These checks cover a single practice company with manual inputs. No source automation, legal or valuation policy, external inference, live filing or bank activity. A physical printer, the shop LAN model and live operation remain unverified. The existing bundle size warning and 17 code-length warnings are tracked separately from failures.

## v0.1.71 · Chart of accounts

F02 and F07 → P02 → [ACC-001](../16-tasks/foundation/P02.md) · Owner · `books.account`

| Acceptance | Practice result |
| --- | --- |
| ACC-001-A | [Manual and prompt trials](../../tests/books.spec.ts) created Bank and Capital at 1280 and 320 px. Both survived reload. [Validation](../../shared/books/accounts.test.ts) and the API rejected missing identity, duplicates and invalid fields. |
| ACC-001-B | [Owner tests](../../server/books.test.ts) denied mismatched actors, stale drafts, changed proposals and company mismatch. The switch trial blocked a pending approval. Retry after response loss and concurrent submission produced one row. Forced audit failure rolled back the account. |

**2/2 passed.** 473 focused checks passed. Two initial browser cases timed out on the account class. An explicit select label resolved both. An overlapping rebuild interrupted a reload. With a stable build all seven Books, switch and checkout cases passed. The six existing routing cases also passed. Build, lint, upgrade and separate restore passed.

## v0.1.72 · Accounting periods

F02 and F07 → P02 → [ACC-002](../16-tasks/foundation/P02.md) · Owner · `books.period`

| Acceptance | Practice result |
| --- | --- |
| ACC-002-A | [Calendar tests](../../shared/books/periods.test.ts) rejected invalid dates and shared endpoints. [The form](../../web/books/Periods.tsx) accepted April and May, including manual repair of an overlap. |
| ACC-002-B | [Both screen paths](../../tests/books-periods.spec.ts) exercised cancellation, correction, retry, history and unchanged close and profile settings. One April period survived a lost reply. |

**2/2 passed.** 387 focused checks and seven browser cases passed. Type checking exposed an account test assuming all entries have codes. The corrected assertion passed both account tests and lint. Build, lint, upgrade and separate restore passed.

## v0.1.73 · Opening balances

F02 and F07 → P02 → [ACC-003](../16-tasks/foundation/P02.md) · Owner · `books.opening`

| Acceptance | Practice result |
| --- | --- |
| ACC-003-A | [The form](../../web/books/PostingFields.tsx) and [browser tests](../../tests/books-opening.spec.ts) posted ₹1,000 Bank against Capital from keyboard and prompt. The prompt trial recovered a lost response. Reload retained entry 5 and the operator. |
| ACC-003-B | [Posting rules](../../shared/books/posting.ts) and [server checks](../../server/booksOpening.test.ts) accepted a balanced split, preserved the first day and rejected late or repeated openings, unknown accounts, invalid amounts, missing information and unequal totals. The activity log omitted narration. |

**2/2 passed.** 394 focused checks and nine browser cases passed. Build, lint, upgrade and separate restore passed.

## v0.1.74 · Manual journals

F02 and F07 → P02 → [ACC-004](../16-tasks/foundation/P02.md) · Owner · `books.journal`

| Acceptance | Practice result |
| --- | --- |
| ACC-004-A | [Journal tests](../../server/booksJournal.test.ts) posted ₹125.50 and replayed the original after restart. A new approval received its own entry number. Sales and stock stayed intact. |
| ACC-004-B | [The two workflows](../../tests/books-journal.spec.ts) showed the recorded actor and exact amount. Lost responses were recoverable. A competing change required reload. Period gaps, one-paisa differences and late openings failed. |

**2/2 passed.** 402 focused checks passed. The first type check found the two posting kinds could not be narrowed to account fields. Checking for posting lines fixed it. All 24 Books checks passed again, along with 12 browser cases, build, lint, upgrade and separate restore.

## v0.1.75 · Linked reversals

F02 and F07 → P02 → [ACC-005](../16-tasks/foundation/P02.md) · Owner · `books.reverse`

| Acceptance | Practice result |
| --- | --- |
| ACC-005-A | [The two browser paths](../../tests/books-reversal.spec.ts) showed that reversal 7 credited Packaging and debited Bank, offsetting entry 6. The original stayed intact. A lost reply recovered one entry with the reason and date. |
| ACC-005-B | [Domain rules](../../shared/books/reverse.ts) and [transaction tests](../../server/booksReverse.test.ts) rejected supplied lines, invalid targets and dates, repeated reversals and blank reasons. Two competing approvals yielded one correction. |

**2/2 passed.** 402 focused checks and 14 browser cases passed. Build, lint, upgrade and separate restore passed. Before ACC-006, the lock brief now specifies chronological locking so an earlier insertion cannot alter a later locked balance.

## v0.1.76 · Period locks

F02 and F07 → P02 → [ACC-006](../16-tasks/foundation/P02.md) · Owner · `books.lock`

| Acceptance | Practice result |
| --- | --- |
| ACC-006-A | [Lock workflow](../../tests/books-lock.spec.ts) checked both paths, cancellation, reason, warning and retry. [Server tests](../../server/booksLock.test.ts) denied stale and new postings, opening balances, second locks, earlier insertions and out-of-order locks. |
| ACC-006-B | [Posting-date checks](../../shared/books/periods.ts) blocked an April reversal. The May correction retained the April original. Exact earlier replay returned the original result and night close remained unchanged. |

**2/2 passed.** 407 focused checks and 16 browser cases passed. Build, lint, upgrade and separate restore passed. The ACC-007 brief clarifies that the opening is part of the first starting balance, separate from period movements.
