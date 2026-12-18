# 003 · Keep an expired transfer separate from a saleable receipt

**16 December 2026 · Practice rule in v0.1.44**

An expired batch may still be on its way to the outlet. The [operating rules](../00-index/nuark-operational-decisions.md) require its physical location to be counted, its expiry to remain binding and an admin to approve disposal. The [practice audit](../18-progress/nuark-practice-audit.md#exceptions-that-block-live-use) found no way to account for those units.

## Decision

One confirmed [expired transfer report](../10-modules/12-batches/expired-transfers.md) records the counted destination, staff member, time, quantity, reason, photo and dispatch links. The waste store commits the photo and report together. The same operation ID protects the physical count and the request for disposal. The existing batch record holds the report. The change requires no new database or backfill.

A batch code identifies the production lot. Older outlet receipts carry quantities without identifying the specific dispatch within that lot. For these batch-level counts, apply accepted quantities to the oldest dispatch first and allocate subsequent expired quantities in the same order. Each new report saves the dispatch IDs and quantities it used. This convention supports partial movements and records inferred allocation. It cannot establish which individual packet travelled in a particular dispatch.

## Amendment in v0.1.49

[Dispatch matching](../10-modules/12-batches/dispatch-matching.md) supersedes oldest-first allocation for new forms. The operator chooses a specific dispatch and, for individually labelled transfers, identifies each physical piece. An expired arrival or return uses the same identifiers. Retain the earlier convention for unlinked historical counts and legacy bulk reports only.

## Effects on balances

- Every confirmed expired transfer reduces transit and adds the physical units to its destination. A rejected disposal leaves that location unchanged. A corrected report for the same units uses normal waste at that location.
- Only approved disposal reduces physical stock. Shortages keep the separate review process. The dashboard and closing read the same batch counts.
- Actual expiry is based on the calendar in India. A trading-day cutoff cannot extend it. A normal receipt retry after midnight recovers a committed result, while an uncommitted receipt fails. An expired report never creates a regular outlet receipt.
- A prompt may select the batch, destination and quantity. The same form, operator permissions, photo requirement and admin decision apply to screen and prompt entry. No model assigns dispatches or changes stock.
