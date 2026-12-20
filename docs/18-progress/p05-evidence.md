# P05 · Practice verification

[Brief](../16-tasks/foundation/P05.md) · [Decision](../17-decisions/016-purchasing-and-stock.md)

### Documentation review · 20 December 2026

Compared v0.1.85 (`6020d9d`) against F03, F04, F07, the revised trial requirements and the P05 exit demonstration. Existing immediate bills create stock and legacy ingredient quantities are whole grams. The new briefs separate receipt from invoice, record material precision, returns and future cost evidence, and preserve the P05-A and P12 boundaries. Reviewed links, scope and whitespace. No software change in this documentation step. PUR-01 through PUR-09 await implementation evidence.

### v0.1.86 · Quantity rules

| Requirement | Operation | Implementation | Observed result | Status |
| --- | --- | --- | --- | --- |
| F03, F04 → PUR-01 | Pure purchase calculations | [Quantities](../../shared/supply/quantities.ts) and validated inputs | [Six tests](../../shared/supply/quantities.test.ts) pass. 111 g prepared at 90% recovery needs 123.334 g gross, 6.167 g extra at 5%, 2 g reserve and three 50 g packs for ₹15.15 with none available. 500 mg and 1 mg round trip. Whole packs, overflow, dated versions and component totals checked. | Rules verified. Site persistence and operator workflow follow. |

Isolated checkout of the staged files over `e3024f0` on Linux with Node 24, pnpm 11 and Chromium. `pnpm lint` returned ten pre-existing test warnings and no errors. `pnpm build`, `pnpm exec vitest run shared/supply`, `AURVENIK_BASE_SHA=e3024f0 pnpm check:drift` and the five Playwright cases in checkout and company-counter passed. No runtime cycles in 715 files and 285 owners. No consuming code, UI, prompts, storage or authorization changed in this calculation step. Counter retry, restart and intentional second sale remained available. PUR-02 through PUR-09 stay open.
