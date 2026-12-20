# P03 · Practice evidence

[Decision](../17-decisions/014-practice-gst.md) · [Acceptance criteria](../16-tasks/foundation/P03.md)

## Starting review

The v0.1.81 counter has P01 dated registrations, a separate Books ledger, ordinary cash receipts and manually entered purchase tax. It lacks dated classifications and reproducible tax assessments. All eight criteria start pending. The new brief preserves the original separation of tax calculation, later posting and live approval. Reviewed roadmap, decisions, architecture, current implementation, links and staged whitespace. No application code changed in the documentation commit. No live taxes or applicability have been approved.

## v0.1.82 · Dated GST rules and exact arithmetic

| ID | Verification | Result |
| --- | --- | --- |
| GST-001 | [Rules and classification tests](../../shared/tax/rules.test.ts) | 21 passed. Full registration coverage, scope separation, required evidence, explicit nil treatment, dates, precision and immutable replacement chains. |
| GST-002 | [Calculation tests](../../modules/tax/index.test.ts) | 19 passed. Exact paise, combined GST and cess rounded once per line then apportioned by rate share, discounts, inclusive pricing, reverse liability, overflow and final adjustment. |

Tested an isolated checkout of the staged code to exclude unfinished integration work. `pnpm check:drift` passed against P02, v0.1.79 and `612caf0`. `pnpm build` and `pnpm lint` passed with the existing client bundle warning and ten test size warnings. Five checkout and company counter Chromium checks passed including retry, restart and second intentional sale. No schema, application action, prompt, UI or live setting changed in this increment. GST-003 through GST-008 remain under development. The existing demo and backup procedure remain valid.
